// A learner's voice, as the studio has measured it: the notes they can sing comfortably,
// and how each singing skill is going, day by day. Everything the studio teaches is chosen
// from this, and it is what the learner is shown as progress ("within 60¢ in week one,
// within 25¢ now").
//
// Kept on this device (localStorage). Numbers only: no audio is ever stored or sent.

export type Measure =
  | 'accuracy' // cents from the note once settled (absolute); lower is better
  | 'bias' // the same with its sign: + sharp, − flat
  | 'onset' // cents from the note at first sound (absolute)
  | 'lock' // ms from first sound to being in tune
  | 'wobble' // shake during a held note, cents
  | 'drift' // slow slide during a held note, cents per second (absolute)
  | 'follow' // share of a moving line followed, 0–1
  | 'self' // said correctly whether they were below, on or above the note, 0–1
  | 'phrase'; // share of a song line's notes sung in tune, 0–1

export interface DayLog {
  /** Local date, YYYY-MM-DD. */
  day: string;
  rounds: number;
  /** For each measure, [sum, count] of the day's readings. */
  m: Partial<Record<Measure, [number, number]>>;
}

export interface VoiceRange {
  /** Lowest and highest notes sung comfortably (MIDI). */
  low: number;
  high: number;
  /** The note they hum without thinking: exercises start here. */
  home: number;
  at: number;
}

export interface VoiceProfile {
  v: 1;
  range: VoiceRange | null;
  /** The first range measured, to show how it has grown. */
  firstRange: { low: number; high: number } | null;
  days: DayLog[];
  /** Index into LANES: how close counts as in tune for this learner right now. */
  lane: number;
  /** Matches already inside the next lane, and misses in a row: what moves the lane. */
  close: number;
  misses: number;
  /** Days a tune-up was finished (latest last). */
  tuneUps: string[];
  /** Where the tune-up has got to in the songbook: it adds a line a day. */
  song: { id: string; phrase: number };
  /** Best share of notes in tune for each song sung right through. */
  songs: Record<string, { best: number; plays: number }>;
}

/** Cents either side of a note that count as in tune, from a new singer's to a good one's. */
export const LANES = [100, 80, 65, 50, 40, 30] as const;
const CLOSE_TO_NARROW = 3;
const MISSES_TO_WIDEN = 3;
const MAX_DAYS = 400;

export const STORAGE_KEY = 'fifths.voice.v1';

export function newProfile(): VoiceProfile {
  return {
    v: 1,
    range: null,
    firstRange: null,
    days: [],
    lane: 0,
    close: 0,
    misses: 0,
    tuneUps: [],
    song: { id: 'ode_to_joy', phrase: 0 },
    songs: {},
  };
}

export function loadProfile(): VoiceProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return newProfile();
    const p = JSON.parse(raw) as Partial<VoiceProfile>;
    if (p.v !== 1 || !Array.isArray(p.days)) return newProfile();
    return { ...newProfile(), ...p } as VoiceProfile;
  } catch {
    return newProfile();
  }
}

export function saveProfile(p: VoiceProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* private mode */
  }
}

export function clearProfile(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* private mode */
  }
}

export function dayKey(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function laneCents(p: VoiceProfile): number {
  return LANES[Math.min(Math.max(p.lane, 0), LANES.length - 1)];
}

/**
 * The notes exercises use: the measured range with its very ends left off, since the last
 * note a voice can reach is not one to practise tuning on.
 */
export function comfort(range: VoiceRange): { low: number; high: number } {
  if (range.high - range.low < 9) return { low: range.low, high: range.high };
  return { low: range.low + 1, high: range.high - 1 };
}

/** A fresh range from the range finder. Too narrow a reading falls back to notes around the hum. */
export function makeRange(home: number, low: number | null, high: number | null, now: number): VoiceRange {
  const h = Math.round(home);
  let lo = Math.round(Math.min(low ?? h, h));
  let hi = Math.round(Math.max(high ?? h, h));
  if (hi - lo < 5) {
    // People hum near the bottom of their voice, so there is more room above than below.
    lo = Math.min(lo, h - 2);
    hi = Math.max(hi, h + 5);
  }
  return { low: lo, high: hi, home: Math.min(hi, Math.max(lo, h)), at: now };
}

export function setRange(p: VoiceProfile, range: VoiceRange): VoiceProfile {
  return { ...p, range, firstRange: p.firstRange ?? { low: range.low, high: range.high } };
}

/** Adds one round's readings to today. */
export function record(p: VoiceProfile, measures: Partial<Record<Measure, number>>, now: number): VoiceProfile {
  const day = dayKey(now);
  const days = [...p.days];
  let today = days[days.length - 1];
  if (!today || today.day !== day) {
    today = { day, rounds: 0, m: {} };
    days.push(today);
  } else {
    today = { ...today, m: { ...today.m } };
    days[days.length - 1] = today;
  }
  today.rounds += 1;
  for (const [key, value] of Object.entries(measures) as Array<[Measure, number]>) {
    if (!Number.isFinite(value)) continue;
    const [sum, n] = today.m[key] ?? [0, 0];
    today.m[key] = [sum + value, n + 1];
  }
  return { ...p, days: days.slice(-MAX_DAYS) };
}

/**
 * Moves the lane after a note-matching round: three matches already inside the next lane
 * narrow it, three misses in a row widen it one step. Returns the new lane in cents when
 * it changed.
 */
export function stepLane(p: VoiceProfile, matched: boolean, cents: number | null): { profile: VoiceProfile; changedTo: number | null } {
  let { lane, close, misses } = p;
  let changedTo: number | null = null;
  if (matched) {
    misses = 0;
    const next = LANES[lane + 1];
    if (next !== undefined && cents !== null && Math.abs(cents) <= next) close += 1;
    if (next !== undefined && close >= CLOSE_TO_NARROW) {
      lane += 1;
      close = 0;
      changedTo = LANES[lane];
    }
  } else {
    misses += 1;
    if (misses >= MISSES_TO_WIDEN && lane > 0) {
      lane -= 1;
      close = 0;
      misses = 0;
      changedTo = LANES[lane];
    }
  }
  return { profile: { ...p, lane, close, misses }, changedTo };
}

export function recordSong(p: VoiceProfile, songId: string, share: number): VoiceProfile {
  const was = p.songs[songId] ?? { best: 0, plays: 0 };
  return { ...p, songs: { ...p.songs, [songId]: { best: Math.max(was.best, share), plays: was.plays + 1 } } };
}

export function finishTuneUp(p: VoiceProfile, now: number): VoiceProfile {
  const day = dayKey(now);
  if (p.tuneUps[p.tuneUps.length - 1] === day) return p;
  return { ...p, tuneUps: [...p.tuneUps, day].slice(-MAX_DAYS) };
}

export function tunedUpToday(p: VoiceProfile, now: number): boolean {
  return p.tuneUps[p.tuneUps.length - 1] === dayKey(now);
}

/** Days in a row with any singing, counting back from today (or yesterday, if not yet today). */
export function singingStreak(p: VoiceProfile, now: number): number {
  const days = new Set(p.days.map((d) => d.day));
  const cursor = new Date(now);
  if (!days.has(dayKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(dayKey(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Readings needed before a number is shown or trusted. */
const MIN_READINGS = 4;

/**
 * A measure's average over the latest days (or the earliest, for "where you started"),
 * taking whole days until there are enough readings. Returns the days used too, so "then"
 * and "now" can be kept from overlapping.
 */
function average(days: DayLog[], measure: Measure, from: 'latest' | 'earliest'): { value: number; used: Set<string> } | null {
  const order = from === 'latest' ? [...days].reverse() : days;
  let sum = 0;
  let n = 0;
  const used = new Set<string>();
  for (const d of order) {
    const m = d.m[measure];
    if (!m || m[1] === 0) continue;
    sum += m[0];
    n += m[1];
    used.add(d.day);
    if (n >= MIN_READINGS) break;
  }
  return n >= MIN_READINGS ? { value: sum / n, used } : null;
}

export function measureNow(p: VoiceProfile, measure: Measure): number | null {
  return average(p.days, measure, 'latest')?.value ?? null;
}

/** Where a measure stood on the learner's first days, if those days aren't also the latest. */
export function measureThen(p: VoiceProfile, measure: Measure): number | null {
  const now = average(p.days, measure, 'latest');
  const then = average(p.days, measure, 'earliest');
  if (!now || !then) return null;
  for (const day of then.used) if (now.used.has(day)) return null;
  return then.value;
}

export type SkillKey = 'pitch' | 'start' | 'steady' | 'ear' | 'glide' | 'songs';
export type SkillLevel = 'unknown' | 'building' | 'solid' | 'strong';

interface SkillDef {
  key: SkillKey;
  label: string;
  measure: Measure;
  /** 'lower' when a smaller number is better (cents), 'higher' for shares. */
  better: 'lower' | 'higher';
  strong: number;
  solid: number;
  /** Where a beginner typically starts: the far end of the scale. */
  poor: number;
}

export const SKILLS: SkillDef[] = [
  { key: 'pitch', label: 'In tune', measure: 'accuracy', better: 'lower', strong: 25, solid: 45, poor: 110 },
  { key: 'start', label: 'Clean starts', measure: 'onset', better: 'lower', strong: 35, solid: 60, poor: 130 },
  { key: 'steady', label: 'Steady holds', measure: 'wobble', better: 'lower', strong: 12, solid: 22, poor: 45 },
  { key: 'ear', label: 'Hearing yourself', measure: 'self', better: 'higher', strong: 0.85, solid: 0.65, poor: 0.35 },
  { key: 'glide', label: 'Control', measure: 'follow', better: 'higher', strong: 0.8, solid: 0.6, poor: 0.3 },
  { key: 'songs', label: 'Songs', measure: 'phrase', better: 'higher', strong: 0.85, solid: 0.65, poor: 0.35 },
];

export interface SkillView {
  key: SkillKey;
  label: string;
  level: SkillLevel;
  now: number | null;
  then: number | null;
  /** 0 (where beginners start) to 1 (strong), for a bar. */
  fill: number;
  /** The reading in words: "within 28¢", "8 in 10". */
  text: string;
  /** "was within 61¢", when there are earlier days to compare with. */
  was: string | null;
}

function fillOf(def: SkillDef, value: number): number {
  const f = (def.poor - value) / (def.poor - def.strong);
  return Math.min(1, Math.max(0.04, f));
}

function levelOf(def: SkillDef, value: number): SkillLevel {
  const beats = (mark: number) => (def.better === 'lower' ? value <= mark : value >= mark);
  return beats(def.strong) ? 'strong' : beats(def.solid) ? 'solid' : 'building';
}

function reading(def: SkillDef, value: number): string {
  switch (def.key) {
    case 'pitch': return `within ${Math.round(value)}¢`;
    case 'start': return `${Math.round(value)}¢ off at first sound`;
    case 'steady': return `±${Math.round(value)}¢ of shake`;
    case 'ear': return `right ${Math.round(value * 10)} times in 10`;
    case 'glide': return `${Math.round(value * 100)}% of the line`;
    case 'songs': return `${Math.round(value * 100)}% of notes in tune`;
  }
}

export function skillViews(p: VoiceProfile): SkillView[] {
  return SKILLS.map((def) => {
    const now = measureNow(p, def.measure);
    const then = measureThen(p, def.measure);
    return {
      key: def.key,
      label: def.label,
      level: now === null ? 'unknown' : levelOf(def, now),
      now,
      then,
      fill: now === null ? 0 : fillOf(def, now),
      text: now === null ? 'not measured yet' : reading(def, now),
      was: then === null ? null : `was ${reading(def, then)}`,
    };
  });
}

/** How much a skill needs work, 0 (strong) to 1 (a beginner's reading). Unmeasured skills sit in between. */
export function need(p: VoiceProfile, key: SkillKey): number {
  const def = SKILLS.find((s) => s.key === key) as SkillDef;
  const now = measureNow(p, def.measure);
  return now === null ? 0.55 : 1 - fillOf(def, now);
}

/** Whether the voice leans flat or sharp, in words, once there are enough readings. */
export function tendency(p: VoiceProfile): string | null {
  const bias = measureNow(p, 'bias');
  if (bias === null) return null;
  if (Math.abs(bias) < 8) return 'no lean either way';
  const amount = Math.abs(bias) < 20 ? 'a touch' : 'a little';
  return `${amount} ${bias < 0 ? 'flat' : 'sharp'} (${Math.round(Math.abs(bias))}¢)`;
}
