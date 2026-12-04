import type { PitchSample } from './pitchDetect';

// A pitch detector made for a singing voice heard through a phone or laptop microphone.
//
// The app's first detector (pitchfinder's YIN with an AMDF fallback) used half of each
// window, could not hear below about 94 Hz at 48 kHz (a low man's voice), and took ten
// times longer on frames where it found nothing. This one:
//
//   - hears from C2 (65 Hz) to C6 (1050 Hz) in the same 2048-sample window;
//   - picks the shortest period that repeats nearly as well as the best one, which is
//     what stops it jumping an octave down on a creaky start or up on an "oo";
//   - stays near the pitch it just heard when two answers are equally good;
//   - costs the same on every frame.
//
// It can't tell a voice from a steady hum loud enough to pass for one (a fridge, a fan's
// motor): both repeat. The browser's own noise suppression, which the app asks for, is
// what removes those.
//
// scripts/voice-bench.ts measures it against made-up singers (src/voice/sim) and
// recordings; src/voice/sim/detector.test.ts holds the numbers.

export interface VoicePitchOptions {
  minHz?: number;
  maxHz?: number;
  /** A frame counts as sung when its best period leaves less than this much unexplained (0 to 1). */
  voicedBelow?: number;
  /** How much worse than the best a shorter period may be and still be chosen. */
  shortFavor?: number;
  /** Quieter than this is silence. */
  minRms?: number;
}

const DEFAULTS: Required<VoicePitchOptions> = {
  minHz: 65,
  maxHz: 1050,
  voicedBelow: 0.4,
  shortFavor: 0.08,
  minRms: 0.0025,
};

export function createVoiceDetector(sampleRate: number, options: VoicePitchOptions = {}): (buffer: Float32Array) => PitchSample {
  const o = { ...DEFAULTS, ...options };
  // Half the sample rate is plenty for finding the period, and four times cheaper. The
  // answer is then sharpened on the full-rate samples.
  const decim = sampleRate >= 32000 ? 2 : 1;
  const sr = sampleRate / decim;
  const tauMin = Math.max(2, Math.floor(sr / o.maxHz));
  const tauMax = Math.ceil(sr / o.minHz);
  let small = new Float32Array(0);
  let q = new Float32Array(0);
  let energy = new Float64Array(0);
  let lastTau = 0; // in full-rate samples; 0 when the last frame had no pitch
  let framesSince = 99;

  /** How badly the buffer fails to repeat after `lag` samples: 0 perfectly, 1 not at all. */
  const misfit = (x: Float32Array, w: number, lag: number): number => {
    let cross = 0, e0 = 0, e1 = 0;
    for (let j = 0; j < w; j++) {
      const a = x[j];
      const b = x[j + lag];
      cross += a * b;
      e0 += a * a;
      e1 += b * b;
    }
    const total = e0 + e1;
    return total > 0 ? 1 - (2 * cross) / total : 1;
  };

  return (buffer) => {
    const N = buffer.length;
    let mean = 0;
    for (let i = 0; i < N; i++) mean += buffer[i];
    mean /= N;
    let sumSq = 0;
    for (let i = 0; i < N; i++) {
      const v = buffer[i] - mean;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / N);
    const none: PitchSample = { hz: null, rms, clarity: 0, rawHz: null };

    framesSince += 1;
    if (rms < o.minRms) { lastTau = 0; return none; }

    const n = Math.floor(N / decim);
    if (small.length !== n) {
      small = new Float32Array(n);
      q = new Float32Array(tauMax + 2);
      energy = new Float64Array(n + 1);
    }
    if (decim === 2) for (let i = 0; i < n; i++) small[i] = (buffer[2 * i] + buffer[2 * i + 1]) / 2 - mean;
    else for (let i = 0; i < n; i++) small[i] = buffer[i] - mean;

    const w = n - tauMax - 1;
    if (w < tauMax / 2) return none; // window too short for this sample rate
    energy[0] = 0;
    for (let i = 0; i < n; i++) energy[i + 1] = energy[i] + small[i] * small[i];
    const e0 = energy[w];
    for (let tau = tauMin - 1; tau <= tauMax + 1; tau++) {
      let cross = 0;
      for (let j = 0; j < w; j++) cross += small[j] * small[j + tau];
      const total = e0 + (energy[tau + w] - energy[tau]);
      q[tau] = total > 0 ? 1 - (2 * cross) / total : 1;
    }

    // Every dip is a period the sound might have. The deepest is the best fit; a pitch an
    // octave too low fits just as well, so take the shortest that is nearly as deep.
    let best = 1;
    for (let tau = tauMin; tau <= tauMax; tau++) {
      if (q[tau] < q[tau - 1] && q[tau] <= q[tau + 1] && q[tau] < best) best = q[tau];
    }
    if (best >= o.voicedBelow) { lastTau = 0; return { ...none, clarity: Math.max(0, 1 - best) }; }

    let chosen = 0;
    const near = lastTau > 0 && framesSince <= 6 ? lastTau / decim : 0;
    let nearest = 0;
    for (let tau = tauMin; tau <= tauMax; tau++) {
      if (!(q[tau] < q[tau - 1] && q[tau] <= q[tau + 1])) continue;
      if (q[tau] <= best + o.shortFavor && chosen === 0) chosen = tau;
      // A dip close to the pitch just heard (within about three semitones) and not much
      // worse than the best: the voice most likely carried on from where it was.
      if (near > 0 && q[tau] <= best + o.shortFavor * 2 && Math.abs(Math.log2(tau / near)) < 0.25) {
        if (nearest === 0 || Math.abs(tau - near) < Math.abs(nearest - near)) nearest = tau;
      }
    }
    if (nearest > 0) chosen = nearest;
    if (chosen === 0) { lastTau = 0; return none; }

    // Sharpen on the full-rate samples: the best whole lag near the answer, then the bottom
    // of the curve through it and its neighbours.
    let tau = chosen * decim;
    const fullW = N - (tauMax + 2) * decim;
    let m0 = misfit(buffer, fullW, tau);
    if (decim === 2) {
      for (const cand of [tau - 1, tau + 1]) {
        const m = misfit(buffer, fullW, cand);
        if (m < m0) { m0 = m; tau = cand; }
      }
    }
    const a = misfit(buffer, fullW, tau - 1);
    const c = misfit(buffer, fullW, tau + 1);
    const denom = a - 2 * m0 + c;
    const shift = denom > 0 ? Math.max(-1, Math.min(1, (a - c) / (2 * denom))) : 0;
    const period = tau + shift;
    const hz = sampleRate / period;
    const clarity = Math.max(0, Math.min(1, 1 - m0));
    const rawHz = hz;

    if (hz < o.minHz || hz > o.maxHz) { lastTau = 0; return { hz: null, rms, clarity, rawHz }; }
    lastTau = period;
    framesSince = 0;
    return { hz, rms, clarity, rawHz };
  };
}
