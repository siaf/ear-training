// A made-up singer, for testing the voice studio without a person in the room.
//
// It builds sound the way a voice does: a buzzing source at the sung pitch whose overtones
// fall away, shaped by the mouth's resonances (which is what makes an "ah" an "ah"), with
// the things that make a real voice hard to follow: vibrato, a pitch that wanders, breath
// noise, a consonant before the note, a scoop up into it, a creaky start. Then a microphone
// that may lose the low end, in a room that may be noisy.
//
// Only tests and the bench (scripts/voice-bench.ts) use this. It is nobody's real voice:
// see docs/voice-studio.md for what it can and can't tell us.

export interface Singer {
  name: string;
  vowel: 'a' | 'e' | 'i' | 'o' | 'u';
  /** Multiplies the vowel's resonances: 1 for a man's mouth, about 1.17 a woman's, 1.3 a child's. */
  tract: number;
  /** How fast the overtones fall away, in dB per octave. -6 is bright and pressed, -18 soft and breathy. */
  tilt: number;
  vibratoHz: number;
  /** Half the vibrato's width, in cents. 0 for none. */
  vibratoCents: number;
  /** Vibrato starts this long into a note, as singers' does. */
  vibratoDelayMs: number;
  /** The slow wander of an untrained voice, in cents (RMS). */
  wanderCents: number;
  /**
   * How far the voice stands above its own breath noise, in dB. A clear sung note is 20 or
   * more, a breathy one about 8; a whisper is below 0.
   */
  clearDb: number;
  /** How loud the voice reaches the microphone: peak, 0 to 1. */
  level: number;
  /** Creak at the start of a note, in ms: the voice briefly buzzes an octave down. */
  fryMs: number;
}

export interface SungNote {
  startMs: number;
  endMs: number;
  /** Pitch as a MIDI number, fractions allowed. */
  midi: number;
  /** Glide to this pitch by the end. */
  toMidi?: number;
  /** Start this many cents off (negative: under the note) and arrive over scoopMs. */
  scoopCents?: number;
  scoopMs?: number;
  /** An unvoiced consonant ("t", "s") for this long before the vowel. */
  consonantMs?: number;
}

export interface Mic {
  sampleRate: number;
  /** A phone's small microphone loses the low end below about this. 0 for a flat mic. */
  highpassHz: number;
  /** Room noise reaching the mic: RMS, 0 to 1. A quiet room is about 0.001. */
  noise: number;
  /** A mains or fan hum at this pitch (Hz) and level. */
  humHz?: number;
  hum?: number;
}

export const STUDIO_MIC: Mic = { sampleRate: 48000, highpassHz: 0, noise: 0.0008 };
export const PHONE_MIC: Mic = { sampleRate: 48000, highpassHz: 180, noise: 0.002 };
export const LAPTOP_MIC: Mic = { sampleRate: 44100, highpassHz: 100, noise: 0.003 };

/** First three resonances of each vowel, for an adult man (Peterson & Barney's averages). */
const VOWELS: Record<Singer['vowel'], Array<[hz: number, width: number]>> = {
  a: [[730, 90], [1090, 110], [2440, 160]],
  e: [[530, 80], [1840, 120], [2480, 160]],
  i: [[270, 60], [2290, 130], [3010, 170]],
  o: [[570, 80], [840, 100], [2410, 160]],
  u: [[300, 70], [870, 100], [2240, 160]],
};

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** How much the mouth passes at `hz`, for this vowel and mouth size. */
function tractGain(hz: number, singer: Singer): number {
  let g = 1;
  for (const [f0, bw] of VOWELS[singer.vowel]) {
    const f = f0 * singer.tract;
    const w = bw * singer.tract;
    g *= (f * f) / Math.sqrt((f * f - hz * hz) ** 2 + (w * hz) ** 2);
  }
  return g;
}

export interface Performance {
  audio: Float32Array;
  sampleRate: number;
  /** The pitch truly sung at a moment (ms), vibrato and wander included; null when not voiced. */
  truth: (ms: number) => number | null;
  /** The note the singer meant at a moment, without vibrato or wander. */
  intent: (ms: number) => number | null;
}

/** Sings `notes` and records it through `mic`. The same seed gives the same sound. */
export function perform(notes: SungNote[], singer: Singer, mic: Mic, totalMs: number, seed = 1): Performance {
  const sr = mic.sampleRate;
  const n = Math.ceil((totalMs / 1000) * sr);
  const audio = new Float32Array(n);
  const f0 = new Float32Array(n); // MIDI per sample, 0 where unvoiced
  const meant = new Float32Array(n);
  const rand = rng(seed);
  const gauss = () => {
    // Sum of uniforms is close enough to a bell curve for noise.
    return (rand() + rand() + rand() + rand() - 2) * 1.73;
  };

  // The slow wander: noise smoothed to a few Hz, scaled to wanderCents.
  let wander = 0;
  const wanderK = Math.exp(-(2 * Math.PI * 3) / sr);
  const wanderScale = singer.wanderCents * Math.sqrt((1 + wanderK) / (1 - wanderK)) / 100;

  const BLOCK = 96;
  const maxPartials = 64;
  const amps = new Float32Array(maxPartials + 1);
  let phase = 0;
  let subPhase = 0;
  let breathLp = 0;
  let peak = 0;
  const breathGain = Math.pow(10, -singer.clearDb / 20);

  for (const note of notes) {
    const from = Math.max(0, Math.floor((note.startMs / 1000) * sr));
    const to = Math.min(n, Math.floor((note.endMs / 1000) * sr));
    const voicedFrom = from + Math.floor(((note.consonantMs ?? 0) / 1000) * sr);
    const len = to - voicedFrom;
    const fade = Math.min(Math.floor(0.03 * sr), Math.floor(len / 3));
    const vibDelay = (singer.vibratoDelayMs / 1000) * sr;
    const scoopLen = ((note.scoopMs ?? 0) / 1000) * sr;
    const fryLen = (singer.fryMs / 1000) * sr;
    let hz = 0;
    let partials = 0;
    let voiceRms = 0;

    for (let i = from; i < to; i++) {
      wander = wander * wanderK + gauss() * (1 - wanderK);
      if (i < voicedFrom) {
        // The consonant: a hiss, no pitch.
        audio[i] += gauss() * 0.25 * singer.level * Math.min(1, (i - from) / (0.005 * sr));
        continue;
      }
      const k = i - voicedFrom;
      const glide = note.toMidi === undefined ? 0 : ((note.toMidi - note.midi) * k) / Math.max(1, len);
      const scoop = scoopLen > 0 && k < scoopLen ? ((note.scoopCents ?? 0) / 100) * (1 - k / scoopLen) ** 2 : 0;
      const vibDepth = singer.vibratoCents === 0 ? 0 : Math.min(1, Math.max(0, (k - vibDelay) / (0.25 * sr)));
      const vib = (singer.vibratoCents / 100) * vibDepth * Math.sin((2 * Math.PI * singer.vibratoHz * k) / sr);
      const m = note.midi + glide + scoop + vib + wander * wanderScale;
      meant[i] = note.midi + glide;
      f0[i] = m;

      if (k % BLOCK === 0) {
        hz = midiToHz(m);
        partials = Math.min(maxPartials, Math.floor(Math.min(6000, sr / 2 - 200) / hz));
        let power = 0;
        for (let p = 1; p <= partials; p++) {
          amps[p] = Math.pow(p, singer.tilt / 6) * tractGain(p * hz, singer);
          power += (amps[p] * amps[p]) / 2;
        }
        voiceRms = Math.sqrt(power);
      }
      phase += (2 * Math.PI * midiToHz(m)) / sr;
      if (phase > 2 * Math.PI * 4096) phase -= 2 * Math.PI * 4096;
      let v = 0;
      for (let p = 1; p <= partials; p++) v += amps[p] * Math.sin(p * phase);

      // Creak: every other pulse is weaker, which adds a buzz an octave down.
      if (k < fryLen) {
        subPhase = phase / 2;
        const depth = 0.7 * (1 - k / fryLen);
        v *= 1 - depth * (0.5 + 0.5 * Math.sin(subPhase));
      }

      // Breath: hiss that rides the voice, clearDb below it.
      breathLp = breathLp * 0.6 + gauss() * 0.4;
      const env = Math.min(1, k / Math.max(1, fade), (to - 1 - i) / Math.max(1, fade));
      const shimmer = 1 + 0.03 * wander;
      const sample = (v + breathLp * 2 * voiceRms * breathGain) * env * shimmer;
      audio[i] += sample;
      if (Math.abs(sample) > peak) peak = Math.abs(sample);
    }
  }

  // Bring the voice to the singer's level, then put it through the room and the mic.
  const gain = peak > 0 ? singer.level / peak : 0;
  let hp1 = 0;
  let hp2 = 0;
  let prev1 = 0;
  let prev2 = 0;
  const a = mic.highpassHz > 0 ? 1 / (1 + (2 * Math.PI * mic.highpassHz) / sr) : 0;
  let noiseLp = 0;
  for (let i = 0; i < n; i++) {
    let x = audio[i] * gain;
    noiseLp = noiseLp * 0.85 + gauss() * 0.15;
    x += (noiseLp * 2.6 + gauss() * 0.3) * mic.noise;
    if (mic.humHz && mic.hum) {
      x += mic.hum * (Math.sin((2 * Math.PI * mic.humHz * i) / sr) + 0.4 * Math.sin((2 * Math.PI * 2 * mic.humHz * i) / sr));
    }
    if (a > 0) {
      // Two one-pole high-passes in a row: 12 dB per octave, like a small mic capsule.
      hp1 = a * (hp1 + x - prev1);
      prev1 = x;
      hp2 = a * (hp2 + hp1 - prev2);
      prev2 = hp1;
      x = hp2;
    }
    audio[i] = x;
  }

  const at = (arr: Float32Array) => (ms: number) => {
    const i = Math.round((ms / 1000) * sr);
    if (i < 0 || i >= n) return null;
    return arr[i] === 0 ? null : arr[i];
  };
  return { audio, sampleRate: sr, truth: at(f0), intent: at(meant) };
}

// A cast of singers, from easy to follow to hard.

const base: Singer = {
  name: 'plain', vowel: 'a', tract: 1, tilt: -12, vibratoHz: 5.5, vibratoCents: 0, vibratoDelayMs: 300,
  wanderCents: 6, clearDb: 22, level: 0.2, fryMs: 0,
};

export const SINGERS: Singer[] = [
  { ...base, name: 'steady "ah"' },
  { ...base, name: 'soft "oo"', vowel: 'u', tilt: -18, clearDb: 16, level: 0.08 },
  { ...base, name: 'bright "ee"', vowel: 'i', tilt: -8 },
  { ...base, name: 'vibrato', vibratoCents: 45, vibratoHz: 5.8, wanderCents: 4 },
  { ...base, name: 'wide slow vibrato', vibratoCents: 80, vibratoHz: 4.6, vibratoDelayMs: 150 },
  { ...base, name: 'unsteady beginner', wanderCents: 22, clearDb: 14, level: 0.1 },
  { ...base, name: 'breathy and quiet', tilt: -18, clearDb: 8, level: 0.035, wanderCents: 12 },
  { ...base, name: 'creaky start', fryMs: 140, wanderCents: 10 },
  { ...base, name: 'woman, "ah"', tract: 1.17, tilt: -11 },
  { ...base, name: 'woman, vibrato "oh"', tract: 1.17, vowel: 'o', vibratoCents: 50, vibratoHz: 6 },
  { ...base, name: 'child', tract: 1.3, tilt: -10, wanderCents: 18, clearDb: 15 },
];
