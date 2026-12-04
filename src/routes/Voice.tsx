import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, ChevronRight, Lock } from 'lucide-react';
import { audioEngine } from '../audioEngine';
import BottomTabs from '../components/BottomTabs';
import DesktopSidebar, { type SidebarTab } from '../components/DesktopSidebar';
import Mascot from '../components/Mascot';
import { Bean } from '../components/primitives';
import { phCapture } from '../lib/posthog';
import { useBreakpoint } from '../lib/useBreakpoint';
import { advanceSong, drill, planTuneUp, songRounds, todayCopy } from '../voice/coach';
import {
  comfort,
  finishTuneUp,
  laneCents,
  loadProfile,
  recordSong,
  saveProfile,
  setRange,
  singingStreak,
  skillViews,
  tendency,
  tunedUpToday,
  type SkillView,
  type VoiceProfile,
} from '../voice/profile';
import { drillIsFree, songIsFree } from '../voice/plan';
import RangeFinder, { RangeStrip } from '../voice/RangeFinder';
import { ROUND_TITLES, type RoundKind, type RoundSpec } from '../voice/rounds';
import Session, { type SessionMode, type SessionOutcome } from '../voice/Session';
import { SONGS, fitsVoice, getSong, phraseLine } from '../voice/songs';
import { midiName } from '../voice/trace';

// The voice studio: where a learner's own voice is the instrument. Not a path of lessons,
// and not a tab: it opens from its card on the path screen (voice/VoiceCard.tsx).
// It measures the voice (range, how close, how steady), shows that back as the learner's
// progress, and builds each day's practice from it. See docs/voice-studio.md.

interface Props {
  onNavigate: (tab: SidebarTab) => void;
  /** Pro, or everything unlocked in local dev. Free learners get what voice/plan.ts lists. */
  unlocked: boolean;
  onOpenPaywall: () => void;
}

type View =
  | { name: 'home' }
  | { name: 'range' }
  | { name: 'session'; mode: SessionMode; title: string; rounds: RoundSpec[]; songId?: string; kind?: RoundKind }
  | { name: 'summary'; mode: SessionMode; title: string; outcome: SessionOutcome; songId?: string };

const ROOM: Array<{ kind: RoundKind; what: string }> = [
  { kind: 'echo', what: 'Hear a note, sing it back, watch your line meet it.' },
  { kind: 'blind', what: 'Sing with the line hidden, then say where you were.' },
  { kind: 'landing', what: 'Come in right on the note. No sliding up to it.' },
  { kind: 'steady', what: 'Hold one note still for six seconds.' },
  { kind: 'slide', what: 'Follow a moving line with one long sound.' },
  { kind: 'steps', what: 'Jump from your home note to another, and land it.' },
];

const card = {
  background: 'var(--card)',
  border: '1px solid var(--hairline)',
  borderRadius: 'var(--r-lg)',
  boxShadow: 'var(--sh-sm)',
} as const;

const proTag = {
  display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: 'var(--butter-ink)',
  background: 'var(--butter)', borderRadius: 999, padding: '2px 8px', whiteSpace: 'nowrap', flexShrink: 0,
} as const;

const eyebrow = { fontSize: 10, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: 1.5, fontWeight: 600 } as const;

export default function Voice({ onNavigate, unlocked, onOpenPaywall }: Props) {
  const mobile = useBreakpoint() !== 'desktop';
  const [profile, setProfileState] = useState<VoiceProfile>(() => loadProfile());
  const [view, setView] = useState<View>({ name: 'home' });

  const setProfile = (p: VoiceProfile) => {
    setProfileState(p);
    saveProfile(p);
  };

  useEffect(() => {
    phCapture('voice_opened', { has_range: profile.range !== null, days: profile.days.length });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Starts a session from a tap, so the browser lets the sound and the microphone start. */
  const start = (next: Extract<View, { name: 'session' }>) => {
    if (next.rounds.length === 0) return;
    void audioEngine.initialize().catch(() => {});
    setView(next);
  };

  /** A free learner tapped something Pro: say what, and show the plans. */
  const askPro = (what: 'drill' | 'song', id: string) => {
    phCapture('voice_pro_tapped', { what, id });
    onOpenPaywall();
  };

  if (view.name === 'range') {
    return (
      <RangeFinder
        onExit={() => setView({ name: 'home' })}
        onDone={(range) => {
          setProfile(setRange(profile, range));
          setView({ name: 'home' });
        }}
      />
    );
  }

  if (view.name === 'session') {
    return (
      <Session
        key={`${view.mode}:${view.title}`}
        mode={view.mode}
        title={view.title}
        rounds={view.rounds}
        profile={profile}
        onProfile={setProfile}
        onExit={() => setView({ name: 'home' })}
        onDone={(outcome) => {
          let p = profile;
          if (view.mode === 'tuneup') {
            p = finishTuneUp(p, Date.now());
            // A new line tomorrow, unless today's barely came out: then it's worth another day.
            const line = outcome.results.filter((r) => r.spec.kind === 'phrase').pop();
            if (line && line.result.score >= 0.5) p = advanceSong(p);
          }
          if (view.mode === 'song' && view.songId) {
            // A song's score is its lines as first sung, not the second goes after help.
            const lines = outcome.results.filter((r) => r.spec.kind === 'phrase' && !r.spec.again);
            if (lines.length) p = recordSong(p, view.songId, lines.reduce((n, r) => n + r.result.score, 0) / lines.length);
          }
          setProfile(p);
          setView({ name: 'summary', mode: view.mode, title: view.title, outcome, songId: view.songId });
        }}
      />
    );
  }

  if (view.name === 'summary') {
    return <Summary view={view} profile={profile} mobile={mobile} onDone={() => setView({ name: 'home' })} />;
  }

  return (
    <div
      style={{
        height: mobile ? undefined : '100vh',
        minHeight: mobile ? '100vh' : undefined,
        display: 'flex',
        flexDirection: mobile ? 'column' : 'row',
        background: 'var(--page)',
      }}
    >
      {!mobile && <DesktopSidebar active="path" inside onNavigate={onNavigate} />}
      <div style={{ flex: 1, overflowY: mobile ? undefined : 'auto', minWidth: 0 }}>
        <div
          style={{
            maxWidth: 760,
            margin: '0 auto',
            padding: mobile ? '18px 18px 110px' : '36px 40px 60px',
            display: 'flex',
            flexDirection: 'column',
            gap: mobile ? 16 : 22,
          }}
        >
          <div style={{ marginBottom: mobile ? -8 : -12 }}>
            <Bean tone="ghost" size="sm" onClick={() => onNavigate('path')} style={{ paddingLeft: 4 }}>
              <ArrowLeft size={16} strokeWidth={2.4} /> your path
            </Bean>
          </div>
          <header style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <Mascot name="fable" view="bust" act="sing" actDelayMs={400} size={mobile ? 64 : 84} label="Fable the fox, singing" playOnTap style={{ flexShrink: 0 }} />
            <div>
              <div style={eyebrow}>voice studio · preview</div>
              <h1 style={{ fontFamily: 'var(--disp)', fontStyle: 'italic', fontWeight: 600, fontSize: mobile ? 30 : 40, margin: 0, color: 'var(--ink-1)', lineHeight: 1.1 }}>
                Your voice
              </h1>
            </div>
          </header>

          {profile.range === null ? (
            <Welcome mobile={mobile} onStart={() => { void audioEngine.initialize().catch(() => {}); setView({ name: 'range' }); }} />
          ) : (
            <Home
              profile={profile}
              mobile={mobile}
              unlocked={unlocked}
              onTuneUp={() => start({ name: 'session', mode: 'tuneup', title: 'Today’s tune-up', rounds: planTuneUp(profile) })}
              onDrill={(kind) => (!unlocked && !drillIsFree(kind) ? askPro('drill', kind) : start({ name: 'session', mode: 'drill', title: ROUND_TITLES[kind], rounds: drill(kind, profile), kind }))}
              onSong={(songId) => (!unlocked && !songIsFree(songId) ? askPro('song', songId) : start({ name: 'session', mode: 'song', title: getSong(songId)?.title ?? 'Song', rounds: songRounds(songId, profile), songId }))}
              onRange={() => { void audioEngine.initialize().catch(() => {}); setView({ name: 'range' }); }}
            />
          )}
        </div>
      </div>
      {mobile && <BottomTabs active="path" onChange={onNavigate} />}
    </div>
  );
}

function Welcome({ mobile, onStart }: { mobile: boolean; onStart: () => void }) {
  const points = [
    ['See your voice', 'Your pitch is drawn as a line as you sing, so “higher” and “lower” stop being guesses.'],
    ['In your notes', 'We find the notes that sit comfortably in your voice and pitch everything to them, songs included.'],
    ['Taught, not tested', 'When a note goes wrong, the next round helps you find it. Then the help fades, so you can do it with no screen.'],
  ];
  return (
    <section style={{ ...card, padding: mobile ? 20 : 28, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <h2 style={{ fontFamily: 'var(--disp)', fontStyle: 'italic', fontWeight: 600, fontSize: mobile ? 24 : 28, margin: 0, color: 'var(--ink-1)' }}>
          First, let’s find your voice.
        </h2>
        <p style={{ fontSize: 15, color: 'var(--ink-2)', margin: '8px 0 0', lineHeight: 1.5 }}>
          Thirty seconds: hum a note, slide down, slide up. You’ll need your microphone, and somewhere you don’t mind making a sound.
        </p>
      </div>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: mobile ? '1fr' : 'repeat(3, 1fr)' }}>
        {points.map(([title, body]) => (
          <div key={title} style={{ background: 'var(--page-2)', borderRadius: 'var(--r-md)', padding: 14 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-1)' }}>{title}</div>
            <div style={{ fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.45, marginTop: 4 }}>{body}</div>
          </div>
        ))}
      </div>
      <div>
        <Bean tone="ink" size="lg" onClick={onStart}>find my voice</Bean>
      </div>
    </section>
  );
}

function SkillRow({ skill }: { skill: SkillView }) {
  const known = skill.level !== 'unknown';
  return (
    <div data-skill={skill.key} style={{ display: 'grid', gridTemplateColumns: '112px 1fr', gap: 12, alignItems: 'center' }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-1)' }}>{skill.label}</div>
      <div>
        <div style={{ height: 8, borderRadius: 8, background: 'var(--ink-5)', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${skill.fill * 100}%`, background: 'var(--lav-ink)', borderRadius: 8, transition: 'width 400ms' }} />
        </div>
        <div style={{ fontSize: 12, color: known ? 'var(--ink-2)' : 'var(--ink-3)', marginTop: 4 }}>
          {skill.text}
          {skill.was && <span style={{ color: 'var(--ink-3)' }}> · {skill.was}</span>}
        </div>
      </div>
    </div>
  );
}

function Home({
  profile, mobile, unlocked, onTuneUp, onDrill, onSong, onRange,
}: {
  profile: VoiceProfile;
  mobile: boolean;
  unlocked: boolean;
  onTuneUp: () => void;
  onDrill: (kind: RoundKind) => void;
  onSong: (songId: string) => void;
  onRange: () => void;
}) {
  const range = profile.range as NonNullable<VoiceProfile['range']>;
  const now = Date.now();
  const today = todayCopy(profile);
  const done = tunedUpToday(profile, now);
  const streak = singingStreak(profile, now);
  const skills = useMemo(() => skillViews(profile), [profile]);
  const lean = tendency(profile);
  const song = getSong(profile.song.id) ?? SONGS[0];
  const grown = profile.firstRange ? range.high - range.low - (profile.firstRange.high - profile.firstRange.low) : 0;
  const voice = comfort(range);

  return (
    <>
      <section data-voice-card="tuneup" style={{ ...card, padding: mobile ? 20 : 26, background: 'var(--lav-soft)', border: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ ...eyebrow, color: 'var(--lav-ink)' }}>today’s tune-up · about 4 minutes</div>
        <h2 style={{ fontFamily: 'var(--disp)', fontStyle: 'italic', fontWeight: 600, fontSize: mobile ? 26 : 32, margin: 0, color: 'var(--ink-1)', lineHeight: 1.1 }}>
          {today.title}
        </h2>
        <p style={{ fontSize: 15, color: 'var(--ink-2)', margin: 0, lineHeight: 1.5 }}>
          {today.why} Then a line of <em>{song.title}</em>: “{phraseLine(song, Math.min(profile.song.phrase, song.phrases.length - 1))}”.
        </p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 4 }}>
          <Bean tone="ink" size="lg" onClick={onTuneUp}>{done ? 'sing it again' : 'start'}</Bean>
          {done && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13, fontWeight: 600, color: 'var(--mint-ink)' }}>
              <Check size={15} strokeWidth={3} /> done today
            </span>
          )}
          {streak >= 2 && <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>{streak} days in a row</span>}
        </div>
      </section>

      <section data-voice-card="print" style={{ ...card, padding: mobile ? 20 : 26, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <div style={eyebrow}>your voice, measured</div>
          <p style={{ fontSize: 14, color: 'var(--ink-2)', margin: '6px 0 0', lineHeight: 1.5 }}>
            {midiName(range.low)} to {midiName(range.high)}: {range.high - range.low + 1} notes
            {grown >= 2 ? `, ${grown} more than when you started` : ''}. In tune means within {laneCents(profile)}¢ for you right now
            {lean ? `, and your voice leans ${lean}` : ''}.
          </p>
        </div>
        <RangeStrip range={range} first={profile.firstRange} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {skills.map((s) => <SkillRow key={s.key} skill={s} />)}
        </div>
        <div>
          <button onClick={onRange} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--ink-3)', fontSize: 12, textDecoration: 'underline', cursor: 'pointer' }}>
            measure my range again
          </button>
        </div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={eyebrow}>practice room</div>
        <div style={{ display: 'grid', gap: 10, gridTemplateColumns: mobile ? '1fr 1fr' : 'repeat(3, 1fr)' }}>
          {ROOM.map(({ kind, what }) => (
            <button
              key={kind}
              data-voice-drill={kind}
              onClick={() => onDrill(kind)}
              style={{ ...card, padding: 14, textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 4 }}
            >
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-1)' }}>{ROUND_TITLES[kind]}</span>
                {!unlocked && !drillIsFree(kind) && <span data-voice-pro style={proTag}><Lock size={11} strokeWidth={2.6} aria-hidden /> Pro</span>}
              </span>
              <span style={{ fontSize: 12, color: 'var(--ink-2)', lineHeight: 1.4 }}>{what}</span>
            </button>
          ))}
        </div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={eyebrow}>songbook · in your key</div>
        <div style={{ ...card, overflow: 'hidden' }}>
          {SONGS.map((s, i) => {
            const best = profile.songs[s.id]?.best;
            const fits = fitsVoice(s, voice);
            return (
              <button
                key={s.id}
                data-voice-song={s.id}
                onClick={() => onSong(s.id)}
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', textAlign: 'left',
                  background: 'none', border: 'none', borderTop: i ? '1px solid var(--hairline)' : 'none', cursor: 'pointer',
                }}
              >
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: 'var(--ink-1)' }}>{s.title}</span>
                  <span style={{ display: 'block', fontSize: 12, color: 'var(--ink-2)', lineHeight: 1.4, marginTop: 2 }}>
                    {s.about}{fits ? '' : ' A stretch for your range today.'}
                  </span>
                </span>
                {best !== undefined && (
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-2)', fontFamily: 'var(--mono)', whiteSpace: 'nowrap' }}>
                    best {Math.round(best * 100)}%
                  </span>
                )}
                {!unlocked && !songIsFree(s.id) && <span data-voice-pro style={proTag}><Lock size={11} strokeWidth={2.6} aria-hidden /> Pro</span>}
                <ChevronRight size={18} color="var(--ink-3)" aria-hidden />
              </button>
            );
          })}
        </div>
      </section>
    </>
  );
}

function Summary({
  view, profile, mobile, onDone,
}: {
  view: Extract<View, { name: 'summary' }>;
  profile: VoiceProfile;
  mobile: boolean;
  onDone: () => void;
}) {
  const { outcome, mode } = view;
  const passed = outcome.results.filter((r) => r.result.passed).length;
  const heard = outcome.results.some((r) => r.result.heard);
  const skills = skillViews(profile).filter((s) => s.level !== 'unknown');
  const song = getSong(profile.song.id) ?? SONGS[0];
  const streak = singingStreak(profile, Date.now());
  const sungSong = mode === 'song' && view.songId ? profile.songs[view.songId] : undefined;
  const lines = outcome.results.filter((r) => r.spec.kind === 'phrase' && !r.spec.again);
  const songScore = lines.length ? lines.reduce((n, r) => n + r.result.score, 0) / lines.length : null;

  const title = mode === 'tuneup' ? 'Tune-up done.' : mode === 'song' ? view.title : `${view.title}: done.`;
  const line =
    !heard ? 'We couldn’t hear you this time. Check the microphone and try again.'
    : mode === 'song' && songScore !== null
    ? `${Math.round(songScore * 100)}% of the notes in tune${sungSong && sungSong.plays > 1 ? ` (your best: ${Math.round(sungSong.best * 100)}%)` : ''}.`
    : `${passed} of ${outcome.results.length} rounds landed.`;

  return (
    <div data-voice-summary={mode} style={{ minHeight: '100vh', background: 'var(--page)', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div
        style={{
          flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 16,
          padding: mobile ? '40px 20px 32px' : '64px 40px 48px', maxWidth: 560, width: '100%',
        }}
      >
        <Mascot name="fable" view="bust" act={heard ? 'correct' : 'listen'} actDelayMs={300} size={mobile ? 96 : 120} />
        <h1 style={{ fontFamily: 'var(--disp)', fontStyle: 'italic', fontWeight: 600, fontSize: mobile ? 30 : 38, margin: 0, color: 'var(--ink-1)' }}>
          {title}
        </h1>
        <p style={{ fontSize: 16, color: 'var(--ink-2)', margin: 0, lineHeight: 1.5 }}>{line}</p>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }} aria-label="Rounds">
          {outcome.results.map((r, i) => (
            <span
              key={i}
              title={`${ROUND_TITLES[r.spec.kind]}: ${r.result.headline}`}
              style={{
                fontSize: 11, fontWeight: 600, padding: '4px 10px', borderRadius: 999,
                background: r.result.passed ? 'var(--mint-soft)' : 'var(--page-2)',
                color: r.result.passed ? 'var(--mint-ink)' : 'var(--ink-3)',
              }}
            >
              {ROUND_TITLES[r.spec.kind]}
            </span>
          ))}
        </div>

        {skills.length > 0 && (
          <div style={{ ...card, padding: 18, width: '100%', display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'left' }}>
            <div style={eyebrow}>your voice now</div>
            {skills.map((s) => <SkillRow key={s.key} skill={s} />)}
          </div>
        )}

        {mode === 'tuneup' && (
          <p style={{ fontSize: 14, color: 'var(--ink-2)', margin: 0, lineHeight: 1.5 }}>
            {streak >= 2 ? `${streak} days in a row. ` : ''}Tomorrow: “{phraseLine(song, Math.min(profile.song.phrase, song.phrases.length - 1))}” from <em>{song.title}</em>.
          </p>
        )}

        <Bean tone="ink" size="lg" onClick={onDone}>done</Bean>
      </div>
    </div>
  );
}
