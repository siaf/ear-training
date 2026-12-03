import { useEffect, useRef, useState } from 'react';
import MicTrouble from '../components/MicTrouble';
import { Bean } from '../components/primitives';
import { phCapture } from '../lib/posthog';
import { useBreakpoint } from '../lib/useBreakpoint';
import { createHumTracker } from '../lib/voiceCheck';
import PitchStage from './PitchStage';
import { makeRange, type VoiceRange } from './profile';
import { createSmoother, hzToMidi, midiName, sustainedRange, voicedMs, type TracePoint } from './trace';
import { useMic, type MicFrame } from './useMic';

// Thirty seconds, once: hum a note, slide down, slide up. From that the studio knows which
// notes sit in this voice, and pitches every exercise and every song to them. Nobody is
// asked for a note they can't reach, which is where most beginners' "I can't sing" starts.

interface Props {
  onDone: (range: VoiceRange) => void;
  onExit: () => void;
}

type Step = 'hum' | 'down' | 'up' | 'done';

const COPY: Record<Step, { title: string; body: string }> = {
  hum: { title: 'Hum any comfortable note.', body: 'Hold it for a couple of seconds. This is your home note: everything starts from here.' },
  down: { title: 'Now slide down.', body: 'From your note, slide slowly down as low as stays easy. Stop when it turns to a croak.' },
  up: { title: 'And slide up.', body: 'From your note, slide slowly up as high as stays easy. Keep it light. No reaching.' },
  done: { title: 'That’s your voice.', body: '' },
};

/** A slide is over when the voice stops after at least this much singing. */
const MIN_SLIDE_MS = 1200;
const SILENCE_ENDS_MS = 800;
const SLIDE_LIMIT_MS = 14_000;

export default function RangeFinder({ onDone, onExit }: Props) {
  const mobile = useBreakpoint() !== 'desktop';
  const [step, setStepState] = useState<Step>('hum');
  const stepRef = useRef<Step>('hum');
  const [progress, setProgress] = useState(0);
  const [range, setRange] = useState<VoiceRange | null>(null);
  const trace = useRef<TracePoint[]>([]);
  const smoother = useRef(createSmoother());
  const hum = useRef(createHumTracker());
  const startedAt = useRef(performance.now());
  const lastVoiced = useRef<number | null>(null);
  const home = useRef<number | null>(null);
  const low = useRef<number | null>(null);
  const lastUi = useRef(0);

  const setStep = (s: Step) => {
    stepRef.current = s;
    setStepState(s);
    trace.current = [];
    smoother.current = createSmoother();
    startedAt.current = performance.now();
    lastVoiced.current = null;
    setProgress(0);
  };

  const endSlide = () => {
    const found = sustainedRange(trace.current);
    if (stepRef.current === 'down') {
      low.current = found?.low ?? null;
      setStep('up');
      return;
    }
    const r = makeRange(home.current ?? 55, low.current, found?.high ?? null, Date.now());
    phCapture('voice_range_found', { low: r.low, high: r.high, home: r.home, span: r.high - r.low, measured: found !== null && low.current !== null });
    setRange(r);
    setStep('done');
  };

  const onFrame = (f: MicFrame) => {
    const s = stepRef.current;
    if (s === 'done') return;
    const t = f.t - startedAt.current;
    const midi = smoother.current.push(f.hz, t);
    trace.current.push({ t, midi });
    if (midi !== null) lastVoiced.current = t;
    let p = 0;
    if (s === 'hum') {
      const h = hum.current.push(f.hz, f.t);
      p = h.progress;
      if (h.doneHz !== null) {
        home.current = hzToMidi(h.doneHz);
        setStep('down');
        return;
      }
    } else {
      const sung = voicedMs(trace.current);
      p = Math.min(1, sung / MIN_SLIDE_MS);
      // A pause only ends the slide once the voice has gone somewhere: people often finish
      // their hum, stop to read, and only then start to slide.
      const reached = sustainedRange(trace.current);
      const moved = reached !== null && home.current !== null
        && (s === 'down' ? reached.low <= home.current - 1.5 : reached.high >= home.current + 1.5);
      const paused = lastVoiced.current !== null && t - lastVoiced.current > SILENCE_ENDS_MS;
      const stopped = paused && sung >= MIN_SLIDE_MS && (moved || sung >= 3500);
      if (stopped || t > SLIDE_LIMIT_MS) {
        endSlide();
        return;
      }
    }
    if (f.t - lastUi.current > 110) { lastUi.current = f.t; setProgress(p); }
  };

  const mic = useMic(step !== 'done', onFrame, 'voice_range');

  useEffect(() => { phCapture('voice_range_started'); }, []);

  const centre = home.current ?? 55;
  const copy = COPY[step];

  return (
    <div data-voice-range={step} style={{ minHeight: '100vh', background: 'var(--page)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: mobile ? '12px 18px' : '20px 40px', display: 'flex', justifyContent: 'flex-end' }}>
        <button
          onClick={onExit}
          aria-label="Close"
          style={{ width: 34, height: 34, borderRadius: '50%', background: 'var(--page-2)', border: 'none', fontSize: 16, color: 'var(--ink-2)', cursor: 'pointer' }}
        >
          ✕
        </button>
      </div>
      <div
        style={{
          flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center',
          gap: mobile ? 12 : 16, padding: mobile ? '0 18px 28px' : '0 40px 40px', maxWidth: 680, width: '100%', margin: '0 auto',
        }}
      >
        <div style={{ fontSize: 10, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: 1.5, fontWeight: 600 }}>
          find your voice{step !== 'done' ? ` · ${step === 'hum' ? 1 : step === 'down' ? 2 : 3} of 3` : ''}
        </div>
        <h1 style={{ fontFamily: 'var(--disp)', fontStyle: 'italic', fontWeight: 600, fontSize: mobile ? 28 : 36, margin: 0, color: 'var(--ink-1)' }}>
          {copy.title}
        </h1>
        <p style={{ fontSize: 15, color: 'var(--ink-2)', margin: 0, lineHeight: 1.5, maxWidth: 440, minHeight: 46 }}>
          {step === 'done' && range
            ? `Your comfortable notes today run from ${midiName(range.low)} up to ${midiName(range.high)}: ${range.high - range.low + 1} notes. Everything here will be pitched inside them, and songs will be moved into your key.`
            : copy.body}
        </p>

        {step === 'done' && range ? (
          <RangeStrip range={range} />
        ) : (
          <div style={{ width: '100%' }}>
            <PitchStage
              height={mobile ? 220 : 280}
              low={centre - 9}
              high={centre + 12}
              clock={() => performance.now() - startedAt.current}
              trace={trace}
              view={() => ({ targets: [], showTrace: true })}
              frame="wait"
            />
            <div
              role="progressbar"
              aria-label={step === 'hum' ? 'Hold the note' : 'Slide'}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
              style={{ height: 5, borderRadius: 5, background: 'var(--ink-5)', overflow: 'hidden', marginTop: 8 }}
            >
              <div style={{ height: '100%', width: `${progress * 100}%`, background: 'var(--ink-2)', transition: 'width 120ms linear' }} />
            </div>
          </div>
        )}

        {mic.status === 'trouble' && <MicTrouble problem={mic.problem} error={mic.error} onRetry={mic.retry} />}
        {mic.status === 'permission' && <div style={{ fontSize: 13, color: 'var(--ink-3)' }}>waiting for the mic…</div>}

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', minHeight: 48 }}>
          {(step === 'down' || step === 'up') && progress >= 1 && (
            <Bean tone="soft" size="sm" onClick={endSlide}>that’s as far as I go</Bean>
          )}
          {step === 'done' && range && (
            <>
              <Bean tone="soft" size="md" onClick={() => { home.current = null; low.current = null; hum.current = createHumTracker(); setRange(null); setStep('hum'); }}>measure again</Bean>
              <Bean tone="ink" size="md" onClick={() => onDone(range)}>sounds right</Bean>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const BLACK = new Set([1, 3, 6, 8, 10]);

/** The voice's notes on a strip of piano keys, with the home note marked. */
export function RangeStrip({ range, first }: { range: VoiceRange; first?: { low: number; high: number } | null }) {
  const from = Math.min(range.low, first?.low ?? range.low) - 3;
  const to = Math.max(range.high, first?.high ?? range.high) + 3;
  const keys: number[] = [];
  for (let m = from; m <= to; m++) keys.push(m);
  return (
    <div style={{ width: '100%', maxWidth: 520 }} role="img" aria-label={`Your range: ${midiName(range.low)} to ${midiName(range.high)}, home note ${midiName(range.home)}`}>
      <div style={{ display: 'flex', gap: 2, height: 46 }}>
        {keys.map((m) => {
          const inside = m >= range.low && m <= range.high;
          const black = BLACK.has(((m % 12) + 12) % 12);
          return (
            <div
              key={m}
              style={{
                flex: 1,
                borderRadius: 5,
                height: black ? '68%' : '100%',
                background: inside ? (m === range.home ? 'var(--lav-ink)' : 'var(--lav)') : 'var(--ink-5)',
                opacity: inside ? 1 : 0.6,
              }}
            />
          );
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 12, color: 'var(--ink-3)', fontFamily: 'var(--mono)' }}>
        <span>{midiName(range.low)}</span>
        <span style={{ color: 'var(--lav-ink)' }}>home {midiName(range.home)}</span>
        <span>{midiName(range.high)}</span>
      </div>
    </div>
  );
}
