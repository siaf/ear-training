import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { audioEngine } from '../audioEngine';
import MicTrouble from './MicTrouble';
import { classifyMicError, reportMicProblem, type MicProblem } from '../lib/micDiagnostics';
import { Blob } from './primitives';
import { phCapture } from '../lib/posthog';
import { SingAttemptRecorder } from '../lib/singTelemetry';
import { holdCarriesOn, liveHint, median, type SingResult } from '../lib/singCoach';
import {
  centsFromTarget,
  centsFromTargetAnyOctave,
  hzToMidi,
  type ListenHandle,
  type PitchSample,
} from '../lib/pitchDetect';

interface Props {
  targetNote: string;           // e.g. "A4"
  anyOctave?: boolean;          // default true — accept any octave of the target
  toleranceCents?: number;      // default 50 — ±this many cents counts as "in tune"
  holdMs?: number;              // default 900 — how long they must stay in tune
  label?: string;               // heading; default "sing <note>". "sing home" when naming the note would give it away
  levelId?: string;             // for the sing_attempt event
  mobile: boolean;
  onMatch: (result: SingResult) => void;  // called once when the user holds the note in tune
  onCancel: (result: SingResult) => void; // user bailed
  /**
   * Plays the note again (muting the mic while it sounds). Given only when hearing the
   * note again is fine: never for Find Home, whose answer must not be played.
   */
  onReplayNote?: () => void;
  /** Keep the note sounding under the singer's voice (headphones). Needs onReplayNote. */
  headphones?: boolean;
  /** The learner flipped headphones mode, or we heard the held note through a speaker. */
  onHeadphones?: (on: boolean, why: 'tapped' | 'speaker') => void;
}

/** Singing but not matching for this long: play the note again. */
const REPLAY_AFTER_MS = 4000;
const MAX_REPLAYS = 4;
/** How long the held note plays alone, to hear whether it reaches the mic. */
const HEADPHONE_CHECK_MS = 1000;
/** Frames of the held note the mic may pick up before we call it a speaker. */
const BLEED_FRAMES = 5;
/** Once a held note has passed the check on this page, don't check before every question. */
let headphonesHeardOk = false;

const sleep = (ms: number) => new Promise((res) => window.setTimeout(res, ms));

type Status = 'idle' | 'permission' | 'listening' | 'trouble';
type Zone = 'idle' | 'far' | 'close' | 'onTarget';

function zoneFor(centsOff: number | null, tol: number): Zone {
  if (centsOff === null) return 'idle';
  const abs = Math.abs(centsOff);
  if (abs <= tol) return 'onTarget';
  if (abs <= tol * 2.5) return 'close';
  return 'far';
}

function zoneColor(zone: Zone): string {
  switch (zone) {
    case 'onTarget': return 'var(--mint)';
    case 'close': return 'var(--butter)';
    case 'far': return 'var(--coral)';
    case 'idle': return 'var(--ink-5)';
  }
}

export default function SingPrompt({
  targetNote,
  anyOctave = true,
  toleranceCents = 50,
  holdMs = 900,
  label,
  levelId,
  mobile,
  onMatch,
  onCancel,
  onReplayNote,
  headphones = false,
  onHeadphones,
}: Props) {
  const [status, setStatus] = useState<Status>('idle');
  const [sample, setSample] = useState<PitchSample>({ hz: null, rms: 0, clarity: 0, rawHz: null });
  const [holdPct, setHoldPct] = useState(0);
  const [problem, setProblem] = useState<MicProblem>('unknown');
  const [micError, setMicError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const holdStartRef = useRef<number | null>(null);
  // Cents from the note while they hold it in tune, and while they sing at all: the result
  // line says how far off they were.
  const holdCentsRef = useRef<number[]>([]);
  const sungCentsRef = useRef<number[]>([]);
  const lastFrameRef = useRef<number | null>(null);
  const lastInTuneAtRef = useRef<number | null>(null);
  const offSinceReplayRef = useRef(0);
  const replaysRef = useRef(0);
  const [notice, setNotice] = useState<string | null>(null);
  // Headphones mode: the held note is playing and passed the speaker check.
  const holdActiveRef = useRef(false);
  const holdStopRef = useRef<(() => void) | null>(null);
  const checkingRef = useRef(false);
  const bleedFramesRef = useRef(0);
  const [checking, setChecking] = useState(false);
  const matchedRef = useRef(false);
  const handleRef = useRef<ListenHandle | null>(null);
  // What the mic and detector heard on this question, sent once as `sing_attempt` when it
  // ends: matched, skipped, or left (the learner quit the lesson). See singTelemetry.ts.
  const recorderRef = useRef<SingAttemptRecorder | null>(null);

  useEffect(() => {
    const recorder = new SingAttemptRecorder(
      { kind: 'prompt', target: targetNote, anyOctave, toleranceCents, holdMs },
      (summary) => phCapture('sing_attempt', { ...summary, level_id: levelId ?? null }),
    );
    recorderRef.current = recorder;
    return () => recorder.finish('left');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetNote]);

  useEffect(() => {
    let cancelled = false;
    setStatus('permission');

    const centsFn = anyOctave ? centsFromTargetAnyOctave : centsFromTarget;

    audioEngine
      .startListening((s) => {
        if (cancelled) return;
        setSample(s);

        if (matchedRef.current) return;
        const now = performance.now();
        const cents = s.hz !== null ? centsFn(s.hz, targetNote) : null;
        const inTune = cents !== null && Math.abs(cents) <= toleranceCents;
        // A held note survives the detector losing the voice for a moment (DROPOUT_GRACE_MS).
        const holding = holdCarriesOn(cents, toleranceCents, holdStartRef.current !== null, lastInTuneAtRef.current, now);
        if (inTune) lastInTuneAtRef.current = now;
        recorderRef.current?.frame(s, cents, holding);
        const dt = lastFrameRef.current === null ? 0 : Math.min(200, now - lastFrameRef.current);
        lastFrameRef.current = now;

        // The held note is playing alone: anything near it is the speaker, not the singer.
        if (checkingRef.current) {
          if (cents !== null && Math.abs(cents) <= 60) bleedFramesRef.current += 1;
          return;
        }
        if (cents !== null) {
          sungCentsRef.current.push(cents);
          if (sungCentsRef.current.length > 400) sungCentsRef.current.shift();
        }

        if (holding && cents === null) {
          // Lost for a moment while holding: the hold goes on, and only an in-tune frame ends it.
          setHoldPct(Math.min(1, (now - (holdStartRef.current ?? now)) / holdMs));
        } else if (inTune) {
          if (holdStartRef.current === null) holdStartRef.current = now;
          holdCentsRef.current.push(cents);
          const elapsed = now - holdStartRef.current;
          setHoldPct(Math.min(1, elapsed / holdMs));
          if (elapsed >= holdMs && !matchedRef.current) {
            matchedRef.current = true;
            holdStopRef.current?.();
            recorderRef.current?.finish('matched');
            onMatch({ matched: true, cents: median(holdCentsRef.current) });
          }
        } else {
          holdStartRef.current = null;
          holdCentsRef.current = [];
          setHoldPct(0);
          // Singing but not finding it: the note has probably faded from memory, so play it
          // again. The engine mutes the mic while it sounds.
          if (cents !== null && onReplayNote && !holdActiveRef.current) {
            offSinceReplayRef.current += dt;
            if (offSinceReplayRef.current >= REPLAY_AFTER_MS && replaysRef.current < MAX_REPLAYS) {
              offSinceReplayRef.current = 0;
              replaysRef.current += 1;
              onReplayNote();
              setNotice('here’s the note again — listen, then slide to it');
            }
          }
        }
      }, () => {
        if (cancelled) return;
        setProblem('silent');
        setStatus('trouble');
        recorderRef.current?.micTrouble('silent');
        reportMicProblem('silent', undefined, 'sing_prompt');
      })
      .then((handle) => {
        if (cancelled) {
          handle.stop();
          return;
        }
        handleRef.current = handle;
        recorderRef.current?.micReady();
        setStatus('listening');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const kind = classifyMicError(err);
        setProblem(kind);
        setMicError(err);
        setStatus('trouble');
        recorderRef.current?.micTrouble(kind);
        reportMicProblem(kind, err, 'sing_prompt');
      });

    return () => {
      cancelled = true;
      handleRef.current?.stop();
      handleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetNote, attempt]);

  // Headphones mode: once the question's note has finished, keep it sounding quietly. The
  // first time on this page it plays alone for a second while the mic listens: if the mic
  // hears it, it's coming out of a speaker and would count as the learner singing, so the
  // mode switches off and the note replays between tries instead.
  const listening = status === 'listening';
  useEffect(() => {
    if (!headphones || !onReplayNote || !listening) return;
    let cancelled = false;
    let stop: (() => void) | null = null;
    void (async () => {
      while (audioEngine.isMicBlocked()) {
        await sleep(80);
        if (cancelled) return;
      }
      stop = await audioEngine.holdTone(targetNote);
      if (cancelled || matchedRef.current) { stop(); return; }
      holdStopRef.current = stop;
      if (!headphonesHeardOk) {
        bleedFramesRef.current = 0;
        checkingRef.current = true;
        setChecking(true);
        await sleep(HEADPHONE_CHECK_MS);
        checkingRef.current = false;
        setChecking(false);
        // Whatever was heard during the check doesn't count towards holding the note.
        holdStartRef.current = null;
        holdCentsRef.current = [];
        if (cancelled) return;
        if (bleedFramesRef.current >= BLEED_FRAMES) {
          stop();
          holdStopRef.current = null;
          setNotice('We could hear the note through your speaker, so it’ll play again between tries instead.');
          onHeadphones?.(false, 'speaker');
          return;
        }
        headphonesHeardOk = true;
      }
      holdActiveRef.current = true;
    })();
    return () => {
      cancelled = true;
      checkingRef.current = false;
      holdActiveRef.current = false;
      stop?.();
      holdStopRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetNote, attempt, headphones, listening]);

  const skip = () => {
    holdStopRef.current?.();
    recorderRef.current?.finish('skipped');
    onCancel({ matched: false, cents: median(sungCentsRef.current.slice(-200)) });
  };

  // Derived readouts
  const heardMidi = sample.hz ? hzToMidi(sample.hz) : null;
  const centsOff =
    sample.hz !== null ? (anyOctave ? centsFromTargetAnyOctave : centsFromTarget)(sample.hz, targetNote) : null;
  const zone = zoneFor(centsOff, toleranceCents);
  const blobColor = zoneColor(zone);

  // Scale the blob with volume + closeness (flat-ish when silent, swells when close)
  const proximity = centsOff === null
    ? 0
    : Math.max(0, 1 - Math.min(1, Math.abs(centsOff) / (toleranceCents * 3)));
  const blobScale = 1 + 0.05 * sample.rms * 20 + 0.08 * proximity;
  const blobSize = mobile ? 180 : 240;

  // Direction hint: ↑ = sing higher, ↓ = sing lower
  const directionHint =
    centsOff === null || zone === 'onTarget'
      ? null
      : centsOff > 0
      ? 'down'
      : 'up';

  const meterCenter = 50;
  const meterX = centsOff === null ? meterCenter : meterCenter + (Math.max(-100, Math.min(100, centsOff)) / 100) * 50;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: mobile ? 12 : 18, width: '100%' }}>
      <div style={{ fontSize: 10, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: 1.5, fontWeight: 600 }}>
        {status === 'permission' && 'waiting for mic…'}
        {status === 'listening' && (checking ? 'checking your headphones — stay quiet a moment' : ' ')}
        {status === 'trouble' && (problem === 'denied' ? 'microphone blocked' : 'mic problem')}
      </div>

      <div
        style={{
          fontFamily: 'var(--disp)',
          fontStyle: 'italic',
          fontWeight: 600,
          fontSize: mobile ? 28 : 40,
          color: 'var(--ink-1)',
        }}
      >
        {label ?? `sing ${targetNote.replace(/\d+$/, '')}`}
      </div>

      {/* Blob — primary feedback */}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', height: blobSize }}>
        <div
          style={{
            transform: `scale(${blobScale})`,
            transition: 'transform 160ms ease-out',
          }}
        >
          <Blob size={blobSize} color={blobColor} />
        </div>
        {/* Direction overlay */}
        {directionHint && (
          <div
            aria-hidden
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: mobile ? 56 : 76,
              lineHeight: 1,
              color: 'var(--ink-1)',
              opacity: 0.9,
              pointerEvents: 'none',
              fontWeight: 700,
            }}
          >
            {directionHint === 'up' ? '↑' : '↓'}
          </div>
        )}
        {zone === 'onTarget' && (
          <div
            aria-hidden
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--mint-ink)',
              pointerEvents: 'none',
            }}
          >
            <Check size={mobile ? 56 : 76} strokeWidth={3} />
          </div>
        )}
      </div>

      {/* Live zone hint — color-coded, sized to read at a glance */}
      <div
        aria-live="polite"
        style={{
          fontSize: mobile ? 14 : 16,
          fontWeight: 700,
          letterSpacing: 0.4,
          textTransform: 'uppercase',
          color:
            zone === 'onTarget' ? 'var(--mint-ink)'
            : zone === 'close' ? 'var(--coral-ink)'
            : zone === 'far' ? 'var(--coral-ink)'
            : 'var(--ink-3)',
          minHeight: mobile ? 18 : 20,
          textAlign: 'center',
        }}
      >
        {status === 'listening' && !checking && centsOff !== null ? liveHint(centsOff, toleranceCents) : ' '}
      </div>

      {/* Fine-tune meter (secondary) */}
      <div style={{ width: '100%', maxWidth: 360, padding: '0 16px' }}>
        <div
          style={{
            position: 'relative',
            height: 8,
            borderRadius: 999,
            background: 'var(--ink-5)',
          }}
        >
          <div
            aria-hidden
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: `${meterCenter - (toleranceCents / 100) * 50}%`,
              right: `${100 - (meterCenter + (toleranceCents / 100) * 50)}%`,
              background: 'var(--mint)',
              borderRadius: 999,
              opacity: 0.35,
            }}
          />
          <div
            aria-hidden
            style={{
              position: 'absolute',
              top: -3,
              left: '50%',
              width: 2,
              height: 14,
              background: 'var(--ink-1)',
              transform: 'translateX(-50%)',
              borderRadius: 2,
            }}
          />
          {sample.hz !== null && (
            <div
              aria-hidden
              style={{
                position: 'absolute',
                top: -4,
                left: `${meterX}%`,
                width: 12,
                height: 18,
                background: 'var(--ink-1)',
                borderRadius: 6,
                transform: 'translateX(-50%)',
                boxShadow: '0 2px 6px rgba(42,29,58,0.25)',
                transition: 'left 120ms',
              }}
            />
          )}
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginTop: 6,
            fontSize: 11,
            color: 'var(--ink-3)',
            fontFamily: 'var(--mono)',
          }}
        >
          <span>−100¢</span>
          <span>
            {heardMidi ? `${heardMidi.noteName} ${centsOff! >= 0 ? '+' : ''}${Math.round(centsOff!)}¢` : '—'}
          </span>
          <span>+100¢</span>
        </div>
      </div>

      {/* Hold progress */}
      <div style={{ width: '100%', maxWidth: 360, padding: '0 16px' }}>
        <div style={{ height: 5, borderRadius: 5, background: 'var(--ink-5)', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${holdPct * 100}%`,
              background: 'var(--coral)',
              transition: 'width 100ms',
            }}
          />
        </div>
      </div>

      {status === 'trouble' && (
        <MicTrouble problem={problem} error={micError} levelId={levelId} onRetry={() => { recorderRef.current?.retry(); setAttempt((n) => n + 1); }} />
      )}

      {notice && (
        <div role="status" style={{ fontSize: 13, color: 'var(--ink-2)', textAlign: 'center', maxWidth: 340, lineHeight: 1.45 }}>
          {notice}
        </div>
      )}

      <button
        onClick={skip}
        style={{
          padding: '8px 16px',
          borderRadius: 999,
          background: 'transparent',
          border: '1px solid var(--ink-5)',
          color: 'var(--ink-2)',
          fontSize: 12,
          cursor: 'pointer',
        }}
      >
        skip question
      </button>

      {onReplayNote && onHeadphones && (
        <button
          onClick={() => {
            headphonesHeardOk = false;
            setNotice(null);
            onHeadphones(!headphones, 'tapped');
          }}
          aria-pressed={headphones}
          style={{
            padding: '6px 12px',
            borderRadius: 999,
            background: headphones ? 'var(--page-2)' : 'transparent',
            border: 'none',
            color: 'var(--ink-3)',
            fontSize: 12,
            cursor: 'pointer',
          }}
        >
          {headphones ? '🎧 headphones on: the note keeps playing' : '🎧 wearing headphones? keep the note playing'}
        </button>
      )}
    </div>
  );
}
