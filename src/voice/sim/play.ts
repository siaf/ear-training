import { createVoiceDetector } from '../../lib/voicePitch';
import { createRun, type Guess, type RoundResult, type RoundSpec } from '../rounds';
import { createSmoother, type TracePoint } from '../trace';
import { listen } from './listen';
import { perform, type Mic, type Singer, type SungNote } from './synth';

// Plays a whole round with a made-up singer: sings `notes`, hears them through the app's
// detector and smoother, feeds the round frame by frame as the session does, and returns
// what the round said. Round time starts at 0, the moment the learner may sing.

export interface Played {
  result: RoundResult;
  /** When the round ended (ms). */
  endedAt: number;
  trace: TracePoint[];
}

export function playRound(
  spec: RoundSpec,
  notes: SungNote[],
  singer: Singer,
  mic: Mic,
  opts: { guess?: Guess; fps?: number; seed?: number; totalMs?: number } = {},
): Played {
  const lastNote = notes.reduce((m, n) => Math.max(m, n.endMs), 0);
  const run = createRun(spec);
  const totalMs = opts.totalMs ?? Math.max(lastNote + 1500, (run.totalMs ?? 0) + 600);
  const perf = perform(notes, singer, mic, totalMs, opts.seed ?? 21);
  const heard = listen(perf.audio, perf.sampleRate, { fps: opts.fps, detector: createVoiceDetector(perf.sampleRate) });
  const smoother = createSmoother();
  const trace: TracePoint[] = [];
  for (const h of heard) {
    const p = { t: h.t, midi: smoother.push(h.sample.hz, h.t) };
    trace.push(p);
    run.push(p);
    if (run.view(h.t).done) return { result: run.finish(h.t, opts.guess), endedAt: h.t, trace };
  }
  const end = heard.length ? heard[heard.length - 1].t : 0;
  return { result: run.finish(end, opts.guess), endedAt: end, trace };
}

/** The notes this kind of voice sings, lowest to highest (MIDI). */
export function rangeOf(singer: Singer): [number, number] {
  if (singer.tract >= 1.25) return [57, 79]; // child: A3–G5
  if (singer.tract >= 1.1) return [53, 81]; // woman: F3–A5
  return [40, 67]; // man: E2–G4
}

/** One held note on each step of a range, with a breath between, a few cents off each time. */
export function ladder(low: number, high: number, noteMs = 1100, gapMs = 350, step = 1): { notes: SungNote[]; totalMs: number } {
  const notes: SungNote[] = [];
  let t = 300;
  for (let m = low; m <= high; m += step) {
    notes.push({ startMs: t, endMs: t + noteMs, midi: m + ((m * 37) % 21 - 10) / 100 });
    t += noteMs + gapMs;
  }
  return { notes, totalMs: t + 200 };
}

/** A note in the middle of this singer's voice. */
export function homeOf(singer: Singer): number {
  if (singer.tract >= 1.25) return 67;
  if (singer.tract >= 1.1) return 64;
  return 52;
}
