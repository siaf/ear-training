import { DETECT_WINDOW, createPitchDetector, type PitchSample } from '../../lib/pitchDetect';
import { createSmoother, hzToMidi, type TracePoint } from '../trace';
import type { Performance } from './synth';

// Hears a recording the way the app does: once per animation frame it takes the newest
// window of samples and asks the detector what pitch they hold. Tests and the bench use
// this to run made-up and recorded singing through the app's own detector and smoother.

export type Detector = (buffer: Float32Array) => PitchSample;

export interface Heard {
  /** When the frame was taken (ms from the start of the recording). */
  t: number;
  sample: PitchSample;
  /** The detector's pitch as a MIDI number, null for no pitch. */
  midi: number | null;
}

export interface ListenOptions {
  /** Frames per second. A phone under load can drop to 30. */
  fps?: number;
  detector?: Detector;
  window?: number;
}

export function listen(audio: Float32Array, sampleRate: number, opts: ListenOptions = {}): Heard[] {
  const fps = opts.fps ?? 60;
  const size = opts.window ?? DETECT_WINDOW;
  const detect = opts.detector ?? createPitchDetector(sampleRate);
  const out: Heard[] = [];
  const buffer = new Float32Array(size);
  const step = 1000 / fps;
  for (let t = (size / sampleRate) * 1000; t <= (audio.length / sampleRate) * 1000; t += step) {
    const end = Math.min(audio.length, Math.round((t / 1000) * sampleRate));
    buffer.set(audio.subarray(end - size, end));
    const sample = detect(buffer);
    out.push({ t, sample, midi: sample.hz === null ? null : hzToMidi(sample.hz) });
  }
  return out;
}

/** The detector's frames as the studio sees them: through its smoother, as a pitch line. */
export function toTrace(heard: Heard[]): TracePoint[] {
  const smoother = createSmoother();
  return heard.map((h) => ({ t: h.t, midi: smoother.push(h.sample.hz, h.t) }));
}

export interface Score {
  /** Frames where the singer was truly singing. */
  voiced: number;
  /** Of those, the share the detector gave a pitch for. */
  recall: number;
  /** Of the frames given a pitch, the share more than 50 cents from the truth. */
  gross: number;
  /** Of the frames given a pitch, the share an octave (or a twelfth) away from the truth. */
  octave: number;
  /** Median distance from the truth, in cents, over frames that weren't gross errors. */
  fineCents: number;
  /** Frames where nobody was singing. */
  unvoiced: number;
  /** Of those, the share the detector gave a pitch for anyway. */
  falseAlarm: number;
}

/**
 * Compares a pitch line with what was truly sung. The detector looks back over a window,
 * so each frame is judged against the truth half a window earlier, and frames within
 * `edgeMs` of a note's start or end are left out: nobody can call those.
 */
export function score(
  points: Array<{ t: number; midi: number | null }>,
  perf: Pick<Performance, 'truth' | 'sampleRate'>,
  opts: { window?: number; edgeMs?: number } = {},
): Score {
  const lag = (((opts.window ?? DETECT_WINDOW) / perf.sampleRate) * 1000) / 2;
  const edge = opts.edgeMs ?? 60;
  let voiced = 0, found = 0, gross = 0, octave = 0, unvoiced = 0, alarms = 0;
  const fine: number[] = [];
  for (const p of points) {
    const at = p.t - lag;
    const truth = perf.truth(at);
    const before = perf.truth(at - edge);
    const after = perf.truth(at + edge);
    if (truth === null) {
      if (before === null && after === null) {
        unvoiced += 1;
        if (p.midi !== null) alarms += 1;
      }
      continue;
    }
    if (before === null || after === null) continue;
    voiced += 1;
    if (p.midi === null) continue;
    found += 1;
    const cents = Math.abs(p.midi - truth) * 100;
    if (cents > 50) {
      gross += 1;
      const semis = Math.abs(p.midi - truth);
      if (Math.abs(semis - 12) < 0.6 || Math.abs(semis - 19) < 0.6 || Math.abs(semis - 24) < 0.6) octave += 1;
    } else {
      fine.push(cents);
    }
  }
  fine.sort((x, y) => x - y);
  return {
    voiced,
    recall: voiced ? found / voiced : 0,
    gross: found ? gross / found : 0,
    octave: found ? octave / found : 0,
    fineCents: fine.length ? fine[Math.floor(fine.length / 2)] : 0,
    unvoiced,
    falseAlarm: unvoiced ? alarms / unvoiced : 0,
  };
}

/** Adds up scores from several recordings, weighting each by its frames. */
export function pool(scores: Score[]): Score {
  const voiced = scores.reduce((n, s) => n + s.voiced, 0);
  const unvoiced = scores.reduce((n, s) => n + s.unvoiced, 0);
  const found = scores.reduce((n, s) => n + s.voiced * s.recall, 0);
  const w = (pick: (s: Score) => number, weight: (s: Score) => number) => {
    const total = scores.reduce((n, s) => n + weight(s), 0);
    return total ? scores.reduce((n, s) => n + pick(s) * weight(s), 0) / total : 0;
  };
  return {
    voiced,
    recall: voiced ? found / voiced : 0,
    gross: w((s) => s.gross, (s) => s.voiced * s.recall),
    octave: w((s) => s.octave, (s) => s.voiced * s.recall),
    fineCents: w((s) => s.fineCents, (s) => s.voiced * s.recall),
    unvoiced,
    falseAlarm: w((s) => s.falseAlarm, (s) => s.unvoiced),
  };
}
