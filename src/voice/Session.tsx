import { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../audioEngine';
import MicTrouble from '../components/MicTrouble';
import { Bean } from '../components/primitives';
import { phCapture } from '../lib/posthog';
import { useBreakpoint } from '../lib/useBreakpoint';
import { followUp } from './coach';
import PitchStage, { type StageView } from './PitchStage';
import { record, stepLane, type VoiceProfile } from './profile';
import {
  ROUND_TITLES,
  createRun,
  referenceNotes,
  roundAsk,
  roundExtent,
  type Guess,
  type RoundResult,
  type RoundSpec,
  type Run,
  type StageTarget,
} from './rounds';
import { getSong, phraseLine, phraseNotes } from './songs';
import { createCentre, createSmoother, nearTo, voicedMs, type TracePoint } from './trace';
import { useMic, type MicFrame } from './useMic';

// A run of rounds: the tune-up, a practice set, or a song. It plays each round's note,
// opens the stage for the learner's voice, says how it went, and (the part that makes it
// a teacher rather than a quiz) slips in a round of help when one goes wrong.

// 'lesson' is one round inside a lesson on the ear-training path (see `embedded`).
export type SessionMode = 'tuneup' | 'drill' | 'song' | 'lesson';

export interface SessionOutcome {
  results: Array<{ spec: RoundSpec; result: RoundResult }>;
}

interface Props {
  mode: SessionMode;
  title: string;
  rounds: RoundSpec[];
  profile: VoiceProfile;
  /** After every round, with the profile as it now stands. */
  onProfile: (p: VoiceProfile) => void;
  onDone: (outcome: SessionOutcome) => void;
  onExit: () => void;
  /**
   * For a lesson on the path: just the round (its words, the stage and its buttons), with
   * no page around it. It starts by itself, tells `onDone` as soon as the round is judged
   * and then keeps the finished picture on show; the lesson screen says what happens next.
   * No rounds of help are added: a lesson counts its own questions.
   */
  embedded?: boolean;
}

type Phase = 'ready' | 'listen' | 'think' | 'count' | 'sing' | 'judge' | 'result';
type Frame = 'wait' | 'timed' | { from: number; to: number };

const sleep = (ms: number) => new Promise<void>((res) => window.setTimeout(res, ms));

/** Singing but not finding the note for this long: play it again. */
const REPLAY_AFTER_MS = 4000;
const MAX_REPLAYS = 3;

function singHeading(spec: RoundSpec, step: number): string {
  switch (spec.kind) {
    case 'echo': return 'Sing it back';
    case 'blind': return 'Sing it back, eyes closed';
    case 'landing': return 'Now: straight onto it';
    case 'steady': return 'Hold it steady';
    case 'slide': return 'Follow the line';
    case 'steps': return `Sing note ${Math.min(step + 1, spec.notes.length)} of ${spec.notes.length}`;
    case 'phrase': {
      const song = getSong(spec.songId);
      if (!song) return 'Sing the line';
      // A tune with no words is sung on "la": say so, not "line 1".
      return song.lines ? phraseLine(song, spec.phrase) : `Line ${spec.phrase + 1}, on “la”`;
    }
  }
}

export default function Session({ mode, title, rounds, profile, onProfile, onDone, onExit, embedded = false }: Props) {
  const mobile = useBreakpoint() !== 'desktop';
  const queue = useRef<RoundSpec[]>(rounds.map((r) => ({ ...r })));
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const [phase, setPhaseState] = useState<Phase>('ready');
  const phaseRef = useRef<Phase>('ready');
  const setPhase = (p: Phase) => { phaseRef.current = p; setPhaseState(p); };
  const [result, setResult] = useState<RoundResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [live, setLive] = useState<{ hint: string | null; progress: number; step: number }>({ hint: null, progress: 0, step: 0 });
  const [frame, setFrame] = useState<Frame>('wait');
  const outcomes = useRef<SessionOutcome['results']>([]);
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const run = useRef<Run | null>(null);
  const smoother = useRef(createSmoother());
  const centre = useRef(createCentre());
  const trace = useRef<TracePoint[]>([]);
  const stage = useRef<StageView>({ targets: [], showTrace: true });
  /** performance.now() at the moment the learner may sing; the stage's clock counts from it. */
  const singStart = useRef<number | null>(null);
  const frozen = useRef<number | null>(null);
  /** Goes up whenever a round starts or the screen goes, so a round's waiting steps can tell they're stale. */
  const token = useRef(0);
  const lastUi = useRef(0);
  const lastFrameAt = useRef<number | null>(null);
  const offMs = useRef(0);
  const replays = useRef(0);
  /** Rounds of help queued after the round just finished. */
  const inserted = useRef(0);

  const spec = queue.current[index] ?? queue.current[queue.current.length - 1];

  const finish = (t: number, guess?: Guess) => {
    const r = run.current;
    if (!r || phaseRef.current === 'result') return;
    const s = r.spec;
    const res = r.finish(t, guess);
    frozen.current = t;

    // The picture to look back at: every target marked right or wrong, the line revealed.
    let targets: StageTarget[] = r.view(t).targets;
    if (s.kind === 'phrase' && res.notes) {
      const notes = res.notes;
      targets = targets.map((tg, i) => ({ ...tg, state: !notes[i].graded ? 'todo' : notes[i].hit ? 'hit' : 'miss' }));
    } else if (s.kind === 'blind') {
      targets = [{ midi: s.target, startMs: -Infinity, endMs: Infinity, lane: s.lane, state: res.truth === 'on' ? 'hit' : res.heard ? 'miss' : 'now' }];
    } else if (s.kind === 'echo' || s.kind === 'landing' || s.kind === 'steady') {
      targets = targets.map((tg) => ({ ...tg, state: res.passed ? 'hit' : res.heard ? 'miss' : 'now' }));
    }
    stage.current = { targets, showTrace: true };
    if (r.totalMs !== null) setFrame({ from: -250, to: r.totalMs });

    let laneNote: string | null = null;
    if (res.heard) {
      let p = record(profileRef.current, res.measures, Date.now());
      if (s.kind === 'echo' && !s.assist) {
        const stepped = stepLane(p, res.passed, res.cents);
        p = stepped.profile;
        if (stepped.changedTo !== null) {
          const to = stepped.changedTo;
          laneNote = to < s.lane
            ? `You’re matching closely, so the band narrows: in tune now means within ${to}¢.`
            : `We’ve widened the band to ${to}¢ for now.`;
          // The rounds still to come use the new band.
          queue.current.forEach((q, i) => {
            if (i > indexRef.current && (q.kind === 'echo' || q.kind === 'blind' || q.kind === 'landing' || q.kind === 'steady')) q.lane = to;
          });
        }
      }
      profileRef.current = p;
      onProfile(p);
    }
    outcomes.current.push({ spec: s, result: res });

    const extra = embedded ? [] : followUp(s, res);
    if (extra.length) queue.current.splice(indexRef.current + 1, 0, ...extra);
    inserted.current = extra.length;

    phCapture('voice_round', {
      mode,
      kind: s.kind,
      heard: res.heard,
      passed: res.passed,
      score: Math.round(res.score * 100) / 100,
      cents: res.cents === null ? null : Math.round(res.cents),
      lane: 'lane' in s ? s.lane : null,
      assist: s.kind === 'echo' ? Boolean(s.assist) : false,
      taught_next: extra[0]?.kind ?? null,
    });
    setResult(res);
    setNotice(laneNote);
    setPhase('result');
    if (embedded) onDone({ results: outcomes.current });
  };

  const replayReference = (s: RoundSpec) => {
    const notes = referenceNotes(s);
    if (!notes.length) return;
    const dur = s.kind === 'steps' ? 0.75 : 1.2;
    void audioEngine.playGuide(notes.map((midi, i) => ({ midi, at: i * (dur + 0.08), dur })));
  };

  const onFrame = (f: MicFrame) => {
    const r = run.current;
    if (phaseRef.current !== 'sing' || singStart.current === null || !r) return;
    const t = f.t - singStart.current;
    if (t < 0) return;
    const dt = lastFrameAt.current === null ? 0 : Math.min(200, f.t - lastFrameAt.current);
    lastFrameAt.current = f.t;

    const midi = smoother.current.push(f.hz, t);
    r.push({ t, midi });
    const v = r.view(t);
    stage.current = { targets: v.targets, showTrace: v.showTrace };
    const drawn = midi === null || v.foldTo === null ? midi : nearTo(midi, v.foldTo);
    trace.current.push({ t, midi: drawn, mid: centre.current.push(drawn, t) });
    if (f.t - lastUi.current > 110) {
      lastUi.current = f.t;
      setLive({ hint: v.hint, progress: v.progress, step: v.targets.filter((tg) => tg.state === 'hit' || tg.state === 'miss').length });
    }
    if (v.done) {
      if (r.spec.kind === 'blind' && voicedMs(r.points()) > 300) {
        frozen.current = t;
        setPhase('judge');
      } else {
        finish(t);
      }
      return;
    }
    // Singing an echo but not finding it: the note has probably faded, so play it again.
    if (r.spec.kind === 'echo' && midi !== null && v.hint !== null && !v.hint.startsWith('in tune')) {
      offMs.current += dt;
      if (offMs.current >= REPLAY_AFTER_MS && replays.current < MAX_REPLAYS) {
        offMs.current = 0;
        replays.current += 1;
        replayReference(r.spec);
        setNotice('Here’s the note again. Listen, then slide to it.');
      }
    }
  };

  const mic = useMic(true, onFrame, 'voice_studio');
  const micStatus = useRef(mic.status);
  micStatus.current = mic.status;

  const begin = async (s: RoundSpec, retry: boolean) => {
    const mine = token.current;
    const stale = () => token.current !== mine;
    setPhase('listen');
    while (micStatus.current !== 'listening') {
      await sleep(80);
      if (stale()) return;
    }
    try {
      if (s.kind === 'phrase') {
        const song = getSong(s.songId);
        if (!song) return;
        const notes = phraseNotes(song, s.phrase, s.key);
        if (!retry && !s.again) {
          // Hear the line first, with the bar moving across the notes as they sound.
          const heard = await audioEngine.playGuide(
            notes.map((n) => ({ midi: n.midi, at: n.startMs / 1000, dur: ((n.endMs - n.startMs) / 1000) * 0.92 })),
          );
          if (stale()) return;
          singStart.current = heard.startsAtMs;
          await sleep(Math.max(0, heard.endsAtMs - performance.now()) + 350);
          if (stale()) return;
        }
        // The starting note, and four clicks for the tempo: sing after the fourth.
        const beat = 60 / song.bpm;
        const pips = await audioEngine.playGuide(
          [{ midi: notes[0].midi, at: 0, dur: beat * 0.9 }],
          { clicks: [0, 1, 2, 3].map((i) => i * beat), openBy: 4 * beat - 0.04 },
        );
        if (stale()) return;
        singStart.current = pips.startsAtMs + 4 * beat * 1000;
        setPhase('count');
        await sleep(Math.max(0, singStart.current - performance.now() - 30));
        if (stale()) return;
      } else {
        const notes = referenceNotes(s);
        if (notes.length) {
          const dur = s.kind === 'steps' ? 0.75 : 1.2;
          const played = await audioEngine.playGuide(notes.map((midi, i) => ({ midi, at: i * (dur + 0.08), dur })));
          if (stale()) return;
          await sleep(Math.max(0, played.endsAtMs - performance.now()));
        }
        while (audioEngine.isMicBlocked()) {
          await sleep(40);
          if (stale()) return;
        }
        if (s.kind === 'landing') {
          setPhase('think');
          await sleep(1100);
        }
        if (stale()) return;
        singStart.current = performance.now();
      }
      lastFrameAt.current = null;
      setPhase('sing');
    } catch (err) {
      // Sound failed to start: let them sing anyway rather than hang on "listen".
      console.warn('[voice] could not play the note', err);
      if (stale()) return;
      singStart.current = performance.now();
      setPhase('sing');
    }
  };

  const startRound = (i: number, retry = false) => {
    token.current += 1;
    audioEngine.stopGuide();
    // Doing a round again takes back the help it queued; the new attempt decides afresh.
    if (retry && inserted.current) queue.current.splice(i + 1, inserted.current);
    inserted.current = 0;
    const s = queue.current[i];
    const r = createRun(s);
    run.current = r;
    smoother.current = createSmoother();
    centre.current = createCentre();
    trace.current = [];
    frozen.current = null;
    singStart.current = null;
    offMs.current = 0;
    replays.current = 0;
    const v = r.view(0);
    stage.current = { targets: v.targets, showTrace: v.showTrace };
    setFrame(r.totalMs === null ? 'wait' : 'timed');
    setResult(null);
    setNotice(null);
    setLive({ hint: null, progress: 0, step: 0 });
    indexRef.current = i;
    setIndex(i);
    const before = i > 0 ? queue.current[i - 1] : null;
    // A new kind of round gets a moment to read what it asks, and so does a round of help;
    // more of the same just carries on.
    const help = s.kind === 'echo' && s.assist;
    if (!embedded && !retry && (!before || before.kind !== s.kind || help)) setPhase('ready');
    else void begin(s, retry);
  };

  useEffect(() => {
    if (!embedded) phCapture('voice_session_started', { mode, rounds: rounds.length });
    startRound(0);
    return () => {
      token.current += 1;
      audioEngine.stopGuide();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const next = () => {
    if (indexRef.current + 1 >= queue.current.length) {
      token.current += 1;
      const passed = outcomes.current.filter((o) => o.result.passed).length;
      phCapture('voice_session_completed', { mode, rounds: outcomes.current.length, passed });
      onDone({ results: outcomes.current });
      return;
    }
    startRound(indexRef.current + 1);
  };

  const clock = () => {
    if (frozen.current !== null) return frozen.current;
    if (singStart.current === null) return run.current?.totalMs != null ? -700 : 0;
    return performance.now() - singStart.current;
  };

  const [low, high] = roundExtent(spec);
  // The stage takes what the screen can give it: it is the lesson.
  const screenH = typeof window === 'undefined' ? 700 : window.innerHeight;
  const stageHeight = embedded
    ? Math.round(Math.min(mobile ? 310 : 300, Math.max(190, screenH * (mobile ? 0.36 : 0.34))))
    : Math.round(Math.min(mobile ? 400 : 380, Math.max(260, screenH * (mobile ? 0.42 : 0.4))));
  const last = index + 1 >= queue.current.length;
  const upNext = queue.current[index + 1];
  const taught = phase === 'result' && result && !result.passed && upNext
    ? upNext.kind === 'echo' && upNext.assist
      ? 'try it with help'
      : upNext.kind === 'steps' && upNext.from !== undefined
      ? 'practise that jump'
      : null
    : null;

  const heading =
    phase === 'ready' ? ROUND_TITLES[spec.kind]
    : phase === 'listen' ? (mic.status === 'listening' ? (referenceNotes(spec).length || spec.kind === 'phrase' ? 'Listen…' : 'Get ready…') : 'Getting the microphone…')
    : phase === 'think' ? 'Hear it in your head…'
    : phase === 'count' ? 'Ready…'
    : phase === 'sing' ? singHeading(spec, live.step)
    : phase === 'judge' ? 'Where were you?'
    // In a lesson the result is said once, by the lesson's own result bar.
    : embedded ? ROUND_TITLES[spec.kind]
    : result?.headline ?? '';

  const sub =
    phase === 'ready' ? roundAsk(spec)
    : embedded && phase === 'listen' && spec.kind !== 'phrase' ? roundAsk(spec)
    : phase === 'sing' ? (notice ?? live.hint ?? ' ')
    : phase === 'judge' ? 'Below the note, on it, or above it? Say what you heard before we show you.'
    : phase === 'result' ? (embedded ? ' ' : result?.detail ?? ' ')
    : phase === 'count' ? 'Your first note, and four clicks. Sing after the fourth.'
    : spec.kind === 'phrase' && phase === 'listen' ? 'Listen to the line first.'
    : ' ';

  const notesAttr = spec.kind === 'steps' ? spec.notes.join(',') : 'target' in spec ? String(spec.target) : '';

  return (
    <div
      data-voice-session={mode}
      data-phase={phase}
      data-kind={spec.kind}
      data-notes={notesAttr}
      data-step={live.step}
      style={embedded
        ? { width: '100%', display: 'flex', flexDirection: 'column' }
        : { minHeight: '100vh', background: 'var(--page)', display: 'flex', flexDirection: 'column' }}
    >
      <div style={{ padding: mobile ? '12px 18px' : '20px 40px', display: embedded ? 'none' : 'flex', alignItems: 'center', gap: 12 }}>
        <button
          onClick={onExit}
          aria-label="Close"
          style={{ width: 34, height: 34, borderRadius: '50%', background: 'var(--page-2)', border: 'none', fontSize: 16, color: 'var(--ink-2)', cursor: 'pointer', flexShrink: 0 }}
        >
          ✕
        </button>
        <div style={{ flex: 1, display: 'flex', gap: 4 }} aria-label={`Round ${index + 1} of ${queue.current.length}`}>
          {queue.current.map((_, i) => (
            <div
              key={i}
              style={{
                flex: 1,
                height: 6,
                borderRadius: 6,
                maxWidth: 64,
                background: i < index || (i === index && phase === 'result') ? 'var(--ink-1)' : i === index ? 'var(--ink-4)' : 'var(--ink-5)',
              }}
            />
          ))}
        </div>
        <div style={{ fontSize: 12, color: 'var(--ink-3)', fontWeight: 600, whiteSpace: 'nowrap' }}>{title}</div>
      </div>

      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: embedded ? (mobile ? 6 : 10) : mobile ? 10 : 14,
          padding: embedded ? 0 : mobile ? '4px 18px 28px' : '8px 40px 40px',
          maxWidth: 760,
          width: '100%',
          margin: '0 auto',
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: 10, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: 1.5, fontWeight: 600, display: embedded ? 'none' : undefined }}>
          {ROUND_TITLES[spec.kind]}
          {spec.kind === 'phrase' && getSong(spec.songId) ? ` · ${getSong(spec.songId)?.title}` : ''}
        </div>
        <h1
          aria-live="polite"
          style={{ fontFamily: 'var(--disp)', fontStyle: 'italic', fontWeight: 600, fontSize: embedded ? (mobile ? 22 : 30) : mobile ? 26 : 34, margin: 0, color: 'var(--ink-1)', lineHeight: 1.15, minHeight: mobile ? 30 : 40 }}
        >
          {heading}
        </h1>
        <p
          aria-live="polite"
          style={{ fontSize: mobile ? 14 : 15, color: 'var(--ink-2)', margin: 0, lineHeight: 1.4, maxWidth: 480, minHeight: embedded ? 38 : mobile ? 40 : 44 }}
        >
          {sub}
        </p>

        <div style={{ width: '100%' }}>
          <PitchStage
            height={stageHeight}
            low={low}
            high={high}
            clock={clock}
            trace={trace}
            view={() => stage.current}
            frame={frame}
            curtain="no line this round — listen to yourself"
          />
          <div
            role="progressbar"
            aria-label="Round progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round((phase === 'result' ? 1 : live.progress) * 100)}
            style={{ height: 5, borderRadius: 5, background: 'var(--ink-5)', overflow: 'hidden', marginTop: 8 }}
          >
            <div style={{ height: '100%', width: `${(phase === 'sing' ? live.progress : phase === 'result' || phase === 'judge' ? 1 : 0) * 100}%`, background: 'var(--ink-2)', transition: 'width 120ms linear' }} />
          </div>
        </div>

        {mic.status === 'trouble' && <MicTrouble problem={mic.problem} error={mic.error} onRetry={mic.retry} />}

        {phase === 'result' && notice && !embedded && (
          <div role="status" style={{ fontSize: 13, color: 'var(--ink-2)', maxWidth: 420, lineHeight: 1.45 }}>{notice}</div>
        )}

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 4, minHeight: embedded ? 36 : 48 }}>
          {phase === 'ready' && <Bean tone="ink" size="md" onClick={() => void begin(spec, false)}>start</Bean>}
          {phase === 'sing' && referenceNotes(spec).length > 0 && spec.kind !== 'slide' && (
            <Bean tone="soft" size="sm" onClick={() => replayReference(spec)}>hear it again</Bean>
          )}
          {phase === 'sing' && run.current?.totalMs === null && (
            <Bean tone="ghost" size="sm" onClick={() => finish(clock())}>skip</Bean>
          )}
          {embedded && mic.status === 'trouble' && phase !== 'result' && (
            // In a lesson, a microphone that won't open mustn't trap the learner on a question.
            <Bean tone="ghost" size="sm" onClick={() => finish(clock())}>skip question</Bean>
          )}
          {phase === 'judge' && (
            <>
              <Bean tone="soft" size="md" onClick={() => finish(frozen.current ?? 0, 'below')}>below</Bean>
              <Bean tone="soft" size="md" onClick={() => finish(frozen.current ?? 0, 'on')}>on it</Bean>
              <Bean tone="soft" size="md" onClick={() => finish(frozen.current ?? 0, 'above')}>above</Bean>
            </>
          )}
          {phase === 'result' && !embedded && (
            <>
              <Bean tone="soft" size="md" onClick={() => startRound(index, true)}>again</Bean>
              <Bean tone="ink" size="md" onClick={next}>{taught ?? (last ? 'finish' : 'next')}</Bean>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
