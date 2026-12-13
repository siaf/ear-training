import type { Session, User } from '@supabase/supabase-js';
import { supabase, supabaseEnabled } from './supabase';
import {
  getAllSessions,
  PersistedSession,
  replaceAllSessions,
  subscribeSessions,
} from './sessionStore';
import { subscribeMastery } from './itemMastery';
import { startBilling, stopBilling } from './billing';
import { isEstablishedAccount } from './establishedAccount';
import { tellLoopsConfirmed } from './loopsConfirm';
import { trackAccountSignup } from './attribution';
import { phCapture } from './posthog';
import { reportError } from './reportError';
import { dropTraces, pendingTraces, subscribeTraces } from './traceStore';

const FLUSH_DEBOUNCE_MS = 2000;
// Coming back to a tab pulls again, so work from another device shows up. Limited so
// quick tab switches don't each hit the network.
const REFRESH_MIN_INTERVAL_MS = 60_000;

export type ProfileSnapshot = {
  email: string | null;
  synth: string;
  playbackSpeed: number;
  drone: boolean;
  autoPlay: boolean;
  voiceRange: unknown | null;
  singDifficulty: string | null;
  completedLevels: string[];
  hasEverPracticed: boolean;
  /** Per-item mastery map keyed `${levelId}::${item}` → ItemMastery. See src/lib/itemMastery.ts. */
  mastery: Record<string, unknown>;
};

type GetProfile = () => ProfileSnapshot;
type ApplyProfile = (p: ProfileSnapshot) => void;

let getProfile: GetProfile | null = null;
let applyProfile: ApplyProfile | null = null;
let currentUser: User | null = null;
let pendingFlushId: ReturnType<typeof setTimeout> | null = null;
let unsubscribeSessions: (() => void) | null = null;
let unsubscribeMastery: (() => void) | null = null;
let unsubscribeTraces: (() => void) | null = null;
let unsubscribeAuth: (() => void) | null = null;
let unsubscribeVisibility: (() => void) | null = null;
let lastSyncAt = 0;
/** The account billing was started for, once Supabase's server confirmed it. */
let billingAccountId: string | null = null;
// Sessions never change once recorded, so each one only needs uploading once.
const syncedSessionIds = new Set<string>();
let started = false;
// Set while an account is being deleted, so a debounced push can't write its rows back.
let deleting = false;

export type SyncState = 'disabled' | 'signed_out' | 'syncing' | 'idle' | 'error';

let state: SyncState = 'disabled';
const stateListeners = new Set<(s: SyncState) => void>();
function setState(next: SyncState) {
  state = next;
  stateListeners.forEach((fn) => fn(next));
}
export function subscribeSyncState(fn: (s: SyncState) => void): () => void {
  stateListeners.add(fn);
  fn(state);
  return () => { stateListeners.delete(fn); };
}
export function getSyncState(): SyncState { return state; }
export function getCurrentUser(): User | null { return currentUser; }

export function startSyncEngine(opts: { getProfile: GetProfile; applyProfile: ApplyProfile }) {
  if (started) return;
  started = true;
  getProfile = opts.getProfile;
  applyProfile = opts.applyProfile;

  if (!supabase || !supabaseEnabled()) {
    setState('disabled');
    return;
  }

  // React to auth changes (incl. magic link landing redirect).
  const sub = supabase.auth.onAuthStateChange((_event, session) => {
    handleSession(session);
  });
  unsubscribeAuth = () => sub.data.subscription.unsubscribe();

  reportAuthRedirectError();

  // Initial session check (page reload after magic link, etc.). Don't report signed_out
  // before this finishes, or signed-in people see a sign-in button flash up on load.
  void supabase.auth.getSession()
    .then(({ data }) => handleSession(data.session))
    .catch(() => setState('signed_out'));

  // Push on local writes (debounced). Both session writes AND mastery updates trigger.
  unsubscribeSessions = subscribeSessions(() => flushSoon());
  unsubscribeMastery = subscribeMastery(() => flushSoon());
  unsubscribeTraces = subscribeTraces(() => flushSoon());

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      // Don't wait out the debounce: the page may never come back.
      if (pendingFlushId) {
        clearTimeout(pendingFlushId);
        pendingFlushId = null;
        void flushNow();
      }
    } else if (currentUser && Date.now() - lastSyncAt > REFRESH_MIN_INTERVAL_MS) {
      void initialSync();
      if (billingAccountId !== currentUser.id) void startBillingForConfirmedAccount(currentUser);
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  unsubscribeVisibility = () => document.removeEventListener('visibilitychange', onVisibilityChange);
}

export function stopSyncEngine() {
  unsubscribeSessions?.();
  unsubscribeMastery?.();
  unsubscribeTraces?.();
  unsubscribeAuth?.();
  unsubscribeVisibility?.();
  unsubscribeSessions = null;
  unsubscribeMastery = null;
  unsubscribeTraces = null;
  unsubscribeAuth = null;
  unsubscribeVisibility = null;
  if (pendingFlushId) { clearTimeout(pendingFlushId); pendingFlushId = null; }
  started = false;
}

function handleSession(session: Session | null) {
  const user = session?.user ?? null;
  const wasSignedIn = currentUser !== null;
  const isSignedIn = user !== null;
  currentUser = user;

  if (!isSignedIn) {
    syncedSessionIds.clear();
    setState('signed_out');
    billingAccountId = null;
    void stopBilling();
    return;
  }
  if (!wasSignedIn) {
    void startBillingForConfirmedAccount(user);
    trackAccountSignup(user);
    void initialSync();
  }
}

const BILLING_CONFIRM_RETRY_MS = [3_000, 10_000];

/**
 * RevenueCat only ever hears about accounts Supabase's server vouches for. The session in
 * storage can be expired or revoked, so ask the server for the user, and start billing
 * only for that same, established account. A network failure gets a couple more tries;
 * a session the server rejects doesn't.
 */
async function startBillingForConfirmedAccount(user: User, attempt = 0): Promise<void> {
  if (!supabase || currentUser?.id !== user.id || billingAccountId === user.id) return;
  let confirmed: User | null = null;
  let networkFailure = false;
  try {
    const { data, error } = await supabase.auth.getUser();
    confirmed = error ? null : data.user;
    const status = (error as { status?: number } | null)?.status;
    networkFailure = Boolean(error) && (status === undefined || status === 0 || status >= 500);
  } catch {
    networkFailure = true;
  }
  if (currentUser?.id !== user.id || billingAccountId === user.id) return; // signed out or switched meanwhile
  if (confirmed && confirmed.id === user.id && isEstablishedAccount(confirmed)) {
    billingAccountId = user.id;
    void startBilling(user.id, confirmed.email);
    // The same server check says the email is confirmed, which Loops can't see on its own.
    void tellLoopsConfirmed(user.id);
    return;
  }
  if (networkFailure && attempt < BILLING_CONFIRM_RETRY_MS.length) {
    setTimeout(() => { void startBillingForConfirmedAccount(user, attempt + 1); }, BILLING_CONFIRM_RETRY_MS[attempt]);
  }
}

async function initialSync() {
  if (!supabase || !currentUser) return;
  lastSyncAt = Date.now();
  setState('syncing');
  try {
    await pullProfile();
    await pullSessions();
    await pushProfile();   // ensure server has the local profile if we just signed up
    await pushSessions();  // and the local session backlog
    await pushTraces();
    setState('idle');
  } catch (e) {
    reportError('sync', e, { step: 'initial' });
    setState('error');
  }
}

async function pullProfile() {
  if (!supabase || !currentUser || !applyProfile) return;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', currentUser.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return;
  applyProfile({
    email: data.email ?? currentUser.email ?? null,
    synth: data.synth,
    playbackSpeed: data.playback_speed,
    drone: data.drone,
    autoPlay: data.auto_play,
    voiceRange: data.voice_range,
    singDifficulty: data.sing_difficulty,
    completedLevels: data.completed_levels ?? [],
    hasEverPracticed: data.has_ever_practiced,
    mastery: data.mastery ?? {},
  });
}

async function pullSessions() {
  if (!supabase || !currentUser) return;
  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .eq('user_id', currentUser.id);
  if (error) throw error;
  if (!data || data.length === 0) return;

  const local = getAllSessions();
  const merged = new Map<string, PersistedSession>();
  for (const s of local) merged.set(s.id, s);
  for (const row of data) {
    const cloud: PersistedSession = {
      id: row.id,
      endedAt: new Date(row.ended_at).getTime(),
      startedAt: new Date(row.started_at).getTime(),
      levelId: row.level_id,
      segmentId: row.segment_id,
      totalQuestions: row.total_questions,
      correct: row.correct,
      accuracy: row.accuracy,
      avgResponseMs: row.avg_response_ms,
      fastestMs: row.fastest_ms,
      items: row.items ?? {},
      confusions: row.confusions ?? [],
      unlocked: row.unlocked,
    };
    syncedSessionIds.add(cloud.id);
    if (!merged.has(cloud.id)) merged.set(cloud.id, cloud);
  }
  const ordered = Array.from(merged.values()).sort((a, b) => a.endedAt - b.endedAt);
  replaceAllSessions(ordered);
}

async function pushProfile() {
  if (!supabase || !currentUser || !getProfile) return;

  const p = getProfile();
  const { error } = await supabase.from('profiles').upsert({
    user_id: currentUser.id,
    email: p.email ?? currentUser.email ?? null,
    synth: p.synth,
    playback_speed: p.playbackSpeed,
    drone: p.drone,
    auto_play: p.autoPlay,
    voice_range: p.voiceRange,
    sing_difficulty: p.singDifficulty,
    completed_levels: p.completedLevels,
    has_ever_practiced: p.hasEverPracticed,
    mastery: p.mastery,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id' });
  if (error) throw error;
}

async function pushSessions() {
  if (!supabase || !currentUser) return;
  const local = getAllSessions().filter((s) => !syncedSessionIds.has(s.id));
  if (local.length === 0) return;
  const rows = local.map((s) => ({
    user_id: currentUser!.id,
    id: s.id,
    level_id: s.levelId,
    segment_id: s.segmentId,
    started_at: new Date(s.startedAt).toISOString(),
    ended_at: new Date(s.endedAt).toISOString(),
    total_questions: s.totalQuestions,
    correct: s.correct,
    accuracy: s.accuracy,
    avg_response_ms: s.avgResponseMs,
    fastest_ms: s.fastestMs,
    items: s.items,
    confusions: s.confusions,
    unlocked: s.unlocked,
  }));
  // Chunked upsert keeps individual requests modest if a user has hundreds of sessions.
  const CHUNK = 200;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const slice = rows.slice(i, i + CHUNK);
    const { error } = await supabase.from('sessions').upsert(slice, { onConflict: 'user_id,id' });
    if (error) throw error;
    slice.forEach((row) => syncedSessionIds.add(row.id));
  }
}

/** "Reset progress" has to clear the cloud copy too, or the next pull brings it all back. */
/**
 * Question traces (src/lib/questionTrace.ts) waiting on this device go to `question_traces`.
 * A failure here is reported but never fails the sync: progress matters more than traces.
 */
async function pushTraces() {
  if (!supabase || !currentUser) return;
  const queue = pendingTraces();
  if (!queue.length) return;
  const userId = currentUser.id;
  const CHUNK = 50;
  try {
    for (let i = 0; i < queue.length; i += CHUNK) {
      const slice = queue.slice(i, i + CHUNK);
      const { error } = await supabase.from('question_traces').upsert(
        slice.map((t) => ({ user_id: userId, id: t.id, session_id: t.session_id, level_id: t.level_id, correct: t.correct, asked_at: t.at, trace: t.trace, text: t.text })),
        { onConflict: 'user_id,id', ignoreDuplicates: true },
      );
      if (error) throw error;
      dropTraces(slice.map((t) => t.id));
    }
  } catch (e) {
    reportError('sync', e, { step: 'traces' });
  }
}

export async function resetCloudProgress(): Promise<void> {
  syncedSessionIds.clear();
  if (!supabase || !currentUser) return;
  const userId = currentUser.id;
  try {
    const { error: sessionsError } = await supabase.from('sessions').delete().eq('user_id', userId);
    if (sessionsError) throw sessionsError;
    const { error: tracesError } = await supabase.from('question_traces').delete().eq('user_id', userId);
    if (tracesError) throw tracesError;
    const { error } = await supabase
      .from('profiles')
      .update({ completed_levels: [], mastery: {} })
      .eq('user_id', userId);
    if (error) throw error;
  } catch (e) {
    reportError('sync', e, { step: 'reset' });
    setState('error');
  }
}

export function flushSoon() {
  if (!currentUser || deleting) return;
  if (pendingFlushId) clearTimeout(pendingFlushId);
  pendingFlushId = setTimeout(() => {
    pendingFlushId = null;
    void flushNow();
  }, FLUSH_DEBOUNCE_MS);
}

export async function flushNow() {
  if (!supabase || !currentUser || deleting) return;
  setState('syncing');
  try {
    await pushProfile();
    await pushSessions();
    await pushTraces();
    setState('idle');
  } catch (e) {
    reportError('sync', e, { step: 'flush' });
    setState('error');
  }
}

async function assertAuthReachable(): Promise<void> {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  if (!url || !key) return;
  let status = 0;
  // Not AbortSignal.timeout: Safari before 16 (iOS 15) doesn't have it, so the check threw
  // there and Google sign-in always said it was unavailable (FIFTHS-WEB-22).
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key }, signal: controller.signal });
    status = res.status;
  } catch {
    status = 0;
  } finally {
    clearTimeout(timer);
  }
  // No answer at all is usually this browser or network blocking the request (an ad
  // blocker, Brave's shields, some ISPs), not Supabase being down. A page visit often
  // still gets through where a fetch doesn't, so carry on to Google rather than stop
  // people who could sign in (2026-11-29: India, South Africa). Supabase answering with
  // an error does mean it's down or paused, so that still stops here.
  if (status === 0) {
    phCapture('auth_health_unreachable', { provider: 'google' });
    return;
  }
  if (status !== 200) {
    throw new Error(`Sign-in is temporarily unavailable (auth health ${status}). Please try again in a few minutes.`);
  }
}

// Supabase sends failed OAuth / magic-link logins back with ?error= or #error=.
// Read the URL at module load: App rewrites it to a clean route on mount,
// before initSync runs, which would drop these params.
const landingUrlParams =
  typeof window === 'undefined'
    ? null
    : new URLSearchParams(window.location.search + '&' + window.location.hash.replace(/^#/, ''));

/**
 * What went wrong when Supabase sent someone back from a sign-in link, if anything.
 * 'link_used': an email link that was already used or has expired (Supabase says otp_expired).
 * Each one works once, and email scanners, link previews and a second tap or browser all use it up.
 * 'cancelled': access_denied with no code, which is Google's answer when the learner backs out of
 * its sign-in page. Telling them their email link was used confused them (13 times by 5 people, to Dec 2026).
 */
export type LandingAuthError = 'link_used' | 'cancelled' | 'other';
export function getLandingAuthError(): LandingAuthError | null {
  const params = landingUrlParams;
  if (!params) return null;
  const error = params.get('error') || params.get('error_code');
  if (!error) return null;
  const code = params.get('error_code') ?? '';
  if (code === 'otp_expired') return 'link_used';
  if (error === 'access_denied' && !code) return 'cancelled';
  return 'other';
}

function reportAuthRedirectError(): void {
  const params = landingUrlParams;
  const kind = getLandingAuthError();
  if (!params || !kind) return;
  const error = params.get('error') || params.get('error_code') || '';
  const description = params.get('error_description') ?? '';
  phCapture('auth_failed', { step: 'redirect', reason: error, error_code: params.get('error_code') ?? undefined });
  // A used or expired link (the app says so and offers a code) and a cancelled Google sign-in are
  // expected, so they aren't bug reports.
  if (kind === 'link_used' || kind === 'cancelled') return;
  reportError('auth', new Error(`Auth redirect error: ${error} ${description}`.trim()), { step: 'redirect' });
}

/**
 * Signs in with the code from the sign-in email, in this tab. Unlike the link, it can't be
 * used up by a mail scanner, and it works when the link would open another browser or a
 * separate private tab. onAuthStateChange then picks up the session as it does for the link.
 */
export async function verifyEmailCode(email: string, code: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
  if (error) throw error;
}

export async function signInWithMagicLink(email: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');
  const redirectTo =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : undefined;
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: redirectTo },
  });
  if (error) throw error;
}

export async function signInWithGoogle(): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');
  const redirectTo =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : undefined;
  // OAuth leaves the page for Supabase, so a down or paused project shows the
  // user a dead page and we never hear about it. Check first and fail here.
  await assertAuthReachable();
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo },
  });
  if (error) throw error;
}

/** functions/api/delete-account.js, on the marketing site, which holds the server keys. */
export const DELETE_ACCOUNT_URL = 'https://fifths.io/api/delete-account';

export type DeleteAccountResult = 'deleted' | 'subscription_active' | 'failed';

/**
 * Deletes the signed-in account and everything stored with it (see the server function),
 * then signs this device out. Pushes are held off meanwhile, so nothing gets written back.
 * The caller clears the progress kept on this device.
 */
export async function deleteAccount(): Promise<DeleteAccountResult> {
  if (!supabase || !currentUser) return 'failed';
  deleting = true;
  if (pendingFlushId) { clearTimeout(pendingFlushId); pendingFlushId = null; }
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('No session to delete');
    const res = await fetch(DELETE_ACCOUNT_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,
      },
    });
    if (res.status === 409) return 'subscription_active';
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { step?: string };
      throw new Error(`delete-account returned ${res.status}${body.step ? ` at ${body.step}` : ''}`);
    }
    phCapture('account_deleted');
    syncedSessionIds.clear();
    // The account is gone on the server, so only this device's copy needs clearing.
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    currentUser = null;
    billingAccountId = null;
    setState('signed_out');
    void stopBilling();
    return 'deleted';
  } catch (e) {
    reportError('sync', e, { step: 'delete_account' });
    return 'failed';
  } finally {
    deleting = false;
  }
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
  currentUser = null;
  setState('signed_out');
}
