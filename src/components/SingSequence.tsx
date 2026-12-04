import { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../audioEngine';
import MicTrouble from './MicTrouble';
import { phCapture } from '../lib/posthog';
import { SingAttemptRecorder } from '../lib/singTelemetry';
import { classifyMicError, reportMicProblem, type MicProblem } from '../lib/micDiagnostics';
import { liveHint } from '../lib/singCoach';
import {
  centsFromTarget,
  centsFromTargetAnyOctave,
  noteNameToMidi,
  type ListenHandle,
} from '../lib/pitchDetect';
import PitchStage, { type StageView } from '../voice/PitchStage';
import type { StageTarget } from '../voice/rounds';
import { createCentre, foldToward, hzToMidi, type TracePoint } from '../voice/trace';

interface Props {
  targetNotes: string[];          // Full sequence to sing, in order.
  anyOctave?: boolean;            // default true
  toleranceCents?: number;        // default 50
  perNoteHoldMs?: number;         // default 250
  perNoteTimeoutMs?: number;      // default 6000 — auto-skip this note after this long
  levelId?: string;               // for the sing_attempt event
  mobile: boolean;
  onReplay?: () => void;          // Re-play the sequence so the user can hear it again.
  onHits?: (hits: boolean[]) => void; // Per-note pass/miss, in target order. Fired once at end.
  onMatch: () => void;            // Called once when every note has been hit in order.
  onCancel: () => void;            // Called when skipped or any note timed out.
}

type Status = 'idle' | 'permission' | 'listening' | 'trouble';

export default function SingSequence({
  targetNotes,
  anyOctave = true,
  toleranceCents = 50,
  perNoteHoldMs = 250,
  perNoteTimeoutMs = 6000,
  levelId,
  mobile,
  onReplay,
  onHits,
  onMatch,
  onCancel,
}: Props) {
  const [status, setStatus] = useState<Status>('idle');
  const [smoothedHz, setSmoothedHz] = useState<number | null>(null);
  const [idx, setIdx] = useState(0);
  const [targetStartedAt, setTargetStartedAt] = useState<number>(performance.now());
  const [problem, setProblem] = useState<MicProblem>('unknown');
  const [micError, setMicError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const holdStartRef = useRef<number | null>(null);
  const idxRef = useRef(0);
  const matchedRef = useRef(false);
  const handleRef = useRef<ListenHandle | null>(null);
  const smoothHzRef = useRef<number | null>(null);
  const lastGoodHzRef = useRef<number | null>(null);
  const lastGoodAtRef = useRef<number>(0);
  const targetStartRef = useRef<number>(performance.now());
  const missesRef = useRef(0);
  const hitsRef = useRef<boolean[]>([]);
  // What the mic and detector heard on this question, sent once as `sing_attempt`. See
  // singTelemetry.ts. Cents are against whichever note is being asked for at the time.
  const recorderRef = useRef<SingAttemptRecorder | null>(null);
  // The picture: the voice as a line across the pattern's notes (voice/PitchStage). Each
  // note waits as a band until it is sung or its time runs out, then stays behind as a bar.
  const midis = targetNotes.map(noteNameToMidi);
  const t0Ref = useRef(performance.now());
  const traceRef = useRef<TracePoint[]>([]);
  const centreRef = useRef(createCentre());
  const barsRef = useRef<Array<{ from: number; to: number; hit: boolean }>>([]);
  const noteFromRef = useRef(0);

  useEffect(() => {
    const recorder = new SingAttemptRecorder(
      { kind: 'sequence', target: targetNotes[0] ?? '', notes: targetNotes.length, anyOctave, toleranceCents, holdMs: perNoteHoldMs },
      (summary) => phCapture('sing_attempt', { ...summary, level_id: levelId ?? null }),
    );
    recorderRef.current = recorder;
    return () => recorder.finish('left');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetNotes.join('|')]);

  // Keep idxRef in sync so the mic callback sees current value without stale closure.
  useEffect(() => {
    idxRef.current = idx;
    targetStartRef.current = performance.now();
    setTargetStartedAt(targetStartRef.current);
    holdStartRef.current = null;
  }, [idx]);

  // Advance to the next note (or finish the sequence).
  const advance = (missed: boolean) => {
    const i = idxRef.current;
    hitsRef.current[i] = !missed;
    const at = performance.now() - t0Ref.current;
    barsRef.current[i] = { from: noteFromRef.current, to: at, hit: !missed };
    noteFromRef.current = at;
    if (missed) missesRef.current += 1;
    const next = i + 1;
    idxRef.current = next;
    holdStartRef.current = null;
    setIdx(next);
    if (next >= targetNotes.length && !matchedRef.current) {
      matchedRef.current = true;
      if (onHits) onHits([...hitsRef.current]);
      recorderRef.current?.setHits(hitsRef.current.filter(Boolean).length);
      recorderRef.current?.finish(missesRef.current > 0 ? 'missed' : 'matched');
      if (missesRef.current > 0) onCancel();
      else onMatch();
    }
  };

  useEffect(() => {
    let cancelled = false;
    setStatus('permission');

    const centsFn = anyOctave ? centsFromTargetAnyOctave : centsFromTarget;

    audioEngine
      .startListening((s) => {
        if (cancelled) return;

        // Exponential moving average on detected hz — smooths out jittery single-frame readings.
        // Also sticky: if the detector briefly drops (common in voice — breath/consonants),
        // we hold the last good value for 200ms so the UI doesn't flicker to grey.
        const nowMs = performance.now();
        if (s.hz !== null) {
          const prev = smoothHzRef.current;
          const alpha = 0.35;
          const next = prev === null ? s.hz : alpha * s.hz + (1 - alpha) * prev;
          smoothHzRef.current = next;
          lastGoodHzRef.current = next;
          lastGoodAtRef.current = nowMs;
          setSmoothedHz(next);
        } else if (lastGoodHzRef.current !== null && nowMs - lastGoodAtRef.current < 200) {
          // Hold last value briefly — user is between notes or paused momentarily.
          setSmoothedHz(lastGoodHzRef.current);
        } else {
          smoothHzRef.current = null;
          lastGoodHzRef.current = null;
          setSmoothedHz(null);
        }

        // The line: drawn in the octave nearest the note being asked for, when any octave counts.
        {
          const tNow = nowMs - t0Ref.current;
          const at = midis[Math.min(idxRef.current, midis.length - 1)];
          const sung = smoothHzRef.current === null ? null : hzToMidi(smoothHzRef.current);
          const drawn = sung === null ? null : anyOctave ? foldToward(sung, at) : sung;
          traceRef.current.push({ t: tNow, midi: drawn, mid: centreRef.current.push(drawn, tNow) });
          if (traceRef.current.length > 2400) traceRef.current.splice(0, 800);
        }

        if (matchedRef.current) return;

        const i = idxRef.current;
        if (i >= targetNotes.length) return;
        const target = targetNotes[i];
        const now = performance.now();

        // Per-note timeout → count as miss and auto-advance.
        if (now - targetStartRef.current >= perNoteTimeoutMs) {
          advance(true);
          return;
        }

        const heardHz = smoothHzRef.current;
        const cents = heardHz !== null ? centsFn(heardHz, target) : null;
        const inTune = cents !== null && Math.abs(cents) <= toleranceCents;
        recorderRef.current?.frame(s, cents, inTune);
        if (inTune) {
          if (holdStartRef.current === null) holdStartRef.current = now;
          if (now - holdStartRef.current >= perNoteHoldMs) {
            advance(false);
          }
        } else {
          holdStartRef.current = null;
        }
      }, () => {
        if (cancelled) return;
        setProblem('silent');
        setStatus('trouble');
        recorderRef.current?.micTrouble('silent');
        reportMicProblem('silent', undefined, 'sing_sequence');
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
        reportMicProblem(kind, err, 'sing_sequence');
      });

    return () => {
      cancelled = true;
      handleRef.current?.stop();
      handleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetNotes.join('|'), attempt]);

  const currentTarget = targetNotes[Math.min(idx, targetNotes.length - 1)];
  const centsFn = anyOctave ? centsFromTargetAnyOctave : centsFromTarget;
  const centsOff = smoothedHz !== null ? centsFn(smoothedHz, currentTarget) : null;
  const onTarget = centsOff !== null && Math.abs(centsOff) <= toleranceCents;

  // Timeout progress (0..1) — how much of the per-note window has elapsed.
  const timeoutPct = idx < targetNotes.length
    ? Math.min(1, (performance.now() - targetStartedAt) / perNoteTimeoutMs)
    : 0;

  const stageView = (): StageView => {
    const targets: StageTarget[] = barsRef.current.map((b, n) => ({
      midi: midis[n], startMs: b.from, endMs: b.to, lane: toleranceCents, state: b.hit ? 'hit' : 'miss',
    }));
    const i = idxRef.current;
    if (i < midis.length) targets.push({ midi: midis[i], startMs: noteFromRef.current, endMs: Infinity, lane: toleranceCents, state: 'now' });
    return { targets, showTrace: true };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: mobile ? 10 : 14, width: '100%' }}>
      <div style={{ fontSize: 10, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: 1.5, fontWeight: 600 }}>
        {status === 'permission' && 'waiting for mic…'}
        {status === 'listening' && `sing the phrase · note ${Math.min(idx + 1, targetNotes.length)}/${targetNotes.length}`}
        {status === 'trouble' && (problem === 'denied' ? 'microphone blocked' : 'mic problem')}
      </div>

      {/* Sequence dots */}
      <div style={{ display: 'flex', gap: mobile ? 8 : 12, alignItems: 'flex-end' }}>
        {targetNotes.map((n, i) => {
          const isDone = i < idx;
          const isCurrent = i === idx;
          const dotSize = isCurrent ? (mobile ? 38 : 48) : mobile ? 28 : 34;
          return (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <div
                style={{
                  width: dotSize,
                  height: dotSize,
                  borderRadius: '50%',
                  background: isDone ? 'var(--mint)' : isCurrent ? 'var(--ink-1)' : 'var(--page-2)',
                  border: `2px solid ${isDone ? 'var(--mint-ink)' : isCurrent ? 'var(--ink-1)' : 'var(--ink-5)'}`,
                  color: isDone ? 'var(--mint-ink)' : isCurrent ? 'var(--page)' : 'var(--ink-3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: 'var(--disp)',
                  fontStyle: 'italic',
                  fontWeight: 700,
                  fontSize: isCurrent ? (mobile ? 15 : 18) : mobile ? 12 : 14,
                  transition: 'all 160ms',
                }}
              >
                {n.replace(/\d+$/, '')}
              </div>
            </div>
          );
        })}
      </div>

      {/* The voice as a line across the pattern's notes */}
      <div style={{ width: '100%' }}>
        <PitchStage
          height={mobile ? 200 : 250}
          low={Math.min(...midis)}
          high={Math.max(...midis)}
          clock={() => performance.now() - t0Ref.current}
          trace={traceRef}
          view={stageView}
          frame="wait"
        />
      </div>

      <div
        aria-live="polite"
        style={{
          fontSize: mobile ? 13 : 15,
          fontWeight: 700,
          letterSpacing: 0.4,
          textTransform: 'uppercase',
          color: onTarget ? 'var(--mint-ink)' : 'var(--ink-2)',
          minHeight: mobile ? 17 : 19,
          textAlign: 'center',
        }}
      >
        {status === 'listening' && centsOff !== null ? liveHint(centsOff, toleranceCents) : ' '}
      </div>

      {/* Per-note timeout */}
      <div style={{ width: '100%', maxWidth: 360, padding: '0 16px' }}>
        <div style={{ height: 3, borderRadius: 3, background: 'var(--ink-5)', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${timeoutPct * 100}%`,
              background: timeoutPct > 0.75 ? 'var(--coral)' : 'var(--ink-3)',
              transition: 'width 200ms linear, background 200ms',
            }}
          />
        </div>
      </div>

      {status === 'trouble' && (
        <MicTrouble problem={problem} error={micError} levelId={levelId} onRetry={() => { recorderRef.current?.retry(); setAttempt((n) => n + 1); }} />
      )}

      <div style={{ display: 'flex', gap: 8 }}>
        {onReplay && (
          <button
            onClick={onReplay}
            style={{
              padding: '8px 16px',
              borderRadius: 999,
              background: 'var(--ink-1)',
              color: 'var(--page)',
              border: 'none',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            ▶ replay phrase
          </button>
        )}
        <button
          onClick={() => { recorderRef.current?.finish('skipped'); onCancel(); }}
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
          skip
        </button>
      </div>
    </div>
  );
}
