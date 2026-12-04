// Runs recordings through the app's pitch detector and says what it heard.
//
//   npx vite-node scripts/voice-wav.ts clip.wav [more.wav …]
//   npx vite-node scripts/voice-wav.ts --expect=220 clip.wav     a clip sung on one known pitch (Hz)
//   npx vite-node scripts/voice-wav.ts --trace clip.wav          also print the pitch line, ten frames a row
//
// For each clip: how much of it had a pitch, the pitch in the middle, how much the line
// jumps from frame to frame, and how many frames leap an octave. Record yourself singing
// (any app, saved as WAV; `ffmpeg -i in.m4a -ac 1 out.wav` converts) and run it through
// here before trusting a change to the detector. DET=old uses the detector the app had before.

import { readFileSync } from 'node:fs';
import { createPitchDetector } from '../src/lib/pitchDetect';
import { createVoiceDetector } from '../src/lib/voicePitch';
import { listen, toTrace } from '../src/voice/sim/listen';
import { parseWav } from '../src/voice/sim/wav';
import { midiName } from '../src/voice/trace';

const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith('--'));
const expect = Number(args.find((a) => a.startsWith('--expect='))?.split('=')[1] ?? NaN);
const showTrace = args.includes('--trace');
const old = process.env.DET === 'old';

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};

for (const file of files) {
  const { audio, sampleRate } = parseWav(new Uint8Array(readFileSync(file)));
  const heard = listen(audio, sampleRate, { detector: old ? createPitchDetector(sampleRate) : createVoiceDetector(sampleRate), window: Number(process.env.WIN ?? 2048) });
  const raw = heard.map((h) => h.midi);
  const smooth = toTrace(heard).map((p) => p.midi);
  const pitched = raw.filter((m): m is number => m !== null);
  const mid = median(pitched);
  let jumps = 0, steps: number[] = [], pairs = 0;
  for (let i = 1; i < raw.length; i++) {
    const a = raw[i - 1], b = raw[i];
    if (a === null || b === null) continue;
    pairs += 1;
    const d = Math.abs(b - a);
    if (d > 9) jumps += 1;
    else steps.push(d * 100);
  }
  let smoothJumps = 0;
  for (let i = 1; i < smooth.length; i++) {
    const a = smooth[i - 1], b = smooth[i];
    if (a !== null && b !== null && Math.abs(b - a) > 9) smoothJumps += 1;
  }
  const loud = heard.filter((h) => h.sample.rms > 0.01).length;
  const name = file.split('/').pop();
  let line = `${String(name).padEnd(28)} ${(audio.length / sampleRate).toFixed(1).padStart(5)} s  pitched ${((pitched.length / heard.length) * 100).toFixed(0).padStart(3)}% (loud ${((loud / heard.length) * 100).toFixed(0)}%)  middle ${Number.isNaN(mid) ? '—' : `${midiName(Math.round(mid))} ${(440 * 2 ** ((mid - 69) / 12)).toFixed(1)} Hz`}  frame-to-frame ${median(steps).toFixed(1)}¢  octave leaps ${jumps}/${pairs} (after smoothing ${smoothJumps})`;
  if (!Number.isNaN(expect)) {
    const want = 69 + 12 * Math.log2(expect / 440);
    const off = pitched.map((m) => Math.abs(m - want) * 100);
    const wrong = off.filter((c) => c > 100).length;
    line += `  | vs ${expect} Hz: median ${median(off).toFixed(0)}¢ off, ${((wrong / Math.max(1, off.length)) * 100).toFixed(1)}% over a semitone out`;
  }
  console.log(line);
  if (showTrace) {
    for (let i = 0; i < raw.length; i += 10) {
      console.log('  ', (heard[i].t / 1000).toFixed(2).padStart(6), raw.slice(i, i + 10).map((m) => (m === null ? '  ·  ' : m.toFixed(1).padStart(5))).join(' '));
    }
  }
}
