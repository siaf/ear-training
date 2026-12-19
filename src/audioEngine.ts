import * as Tone from 'tone';
import type { AcousticKind } from './types';
import { startPitchDetect, type ListenHandle, type PitchListener } from './lib/pitchDetect';
import { midiToNote } from './lib/pitch';
import { voiceLead } from './lib/voiceLeading';
import { resolutionDegree } from './lib/stability';
import { clearPlacedSemitones, neighbourSemitones, placedSemitones, resolutionSemitones, tuneSemitones, walkHomeSemitones, type StabilityStep } from './lib/stabilityRamp';
import { audioSessionForListening, audioSessionForPlayback } from './lib/audioSession';
import { recordCut, recordSound } from './lib/soundLog';

// Note frequencies and intervals
export const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Interval semitone mappings
export const INTERVALS = {
  minor_2nd: 1,
  major_2nd: 2,
  minor_3rd: 3,
  major_3rd: 4,
  perfect_4th: 5,
  tritone: 6,
  perfect_5th: 7,
  minor_6th: 8,
  major_6th: 9,
  minor_7th: 10,
  major_7th: 11,
  octave: 12,
};

// Smooth or Rough (found_consonance): the intervals each answer plays, in semitones.
export const CONSONANCE_SEMIS = {
  smooth: [3, 4, 7, 9, 12], // m3, M3, P5, M6, octave
  rough: [1, 2, 6, 11], // m2, M2, tritone, M7
};

// Triad chord formulas (semitones from root)
export const TRIADS = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  diminished: [0, 3, 6],
  augmented: [0, 4, 8],
};

// Seventh chord formulas
export const SEVENTH_CHORDS = {
  major_7: [0, 4, 7, 11],
  minor_7: [0, 3, 7, 10],
  dominant_7: [0, 4, 7, 10],
  half_diminished_7: [0, 3, 6, 10],
  diminished_7: [0, 3, 6, 9],
  minor_major_7: [0, 3, 7, 11],
  augmented_major_7: [0, 4, 8, 11],
};

// Mode formulas (whole steps and half steps from root)
export const MODES = {
  ionian: [0, 2, 4, 5, 7, 9, 11], // Major scale
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10], // Natural minor
  locrian: [0, 1, 3, 5, 6, 8, 10],
};

export type SynthType =
  | 'piano'
  | 'sine'
  | 'triangle'
  | 'square'
  | 'sawtooth'
  | 'epiano'
  | 'bells'
  | 'pluck'
  | 'guitar'
  | 'bass'
  | 'violin'
  | 'cello';

export interface SynthMeta {
  id: SynthType;
  label: string;
  category: 'keyboard' | 'synth' | 'strings' | 'plucked';
  needsSamples: boolean;
  hidden?: boolean; // Still supported by the engine but not shown in the UI picker.
}

export const SYNTH_CATALOG: SynthMeta[] = [
  { id: 'piano',    label: 'Piano',          category: 'keyboard', needsSamples: true },
  { id: 'epiano',   label: 'Electric piano', category: 'keyboard', needsSamples: false, hidden: true },
  { id: 'bells',    label: 'Bells',          category: 'synth',    needsSamples: false, hidden: true },
  { id: 'pluck',    label: 'Pluck',          category: 'synth',    needsSamples: false, hidden: true },
  { id: 'sine',     label: 'Sine',           category: 'synth',    needsSamples: false },
  { id: 'triangle', label: 'Triangle',       category: 'synth',    needsSamples: false },
  { id: 'square',   label: 'Square',         category: 'synth',    needsSamples: false },
  { id: 'sawtooth', label: 'Sawtooth',       category: 'synth',    needsSamples: false },
  { id: 'guitar',   label: 'Guitar',         category: 'plucked',  needsSamples: true },
  { id: 'bass',     label: 'Bass',           category: 'plucked',  needsSamples: true },
  { id: 'violin',   label: 'Violin',         category: 'strings',  needsSamples: true },
  { id: 'cello',    label: 'Cello',          category: 'strings',  needsSamples: true },
];

// Sample-based instrument configs. Hosted on nbrosowsky's tonejs-instruments GitHub Pages
// (public domain samples, CORS-enabled, cached by the browser after first fetch).
const INSTRUMENT_SAMPLES = 'https://nbrosowsky.github.io/tonejs-instruments/samples';

interface SamplerConfig {
  baseUrl: string;
  urls: Record<string, string>;
  release?: number;
}

const SAMPLER_CONFIGS: Partial<Record<SynthType, SamplerConfig>> = {
  piano: {
    baseUrl: 'https://tonejs.github.io/audio/salamander/',
    release: 1,
    urls: {
      A0: 'A0.mp3', C1: 'C1.mp3', 'D#1': 'Ds1.mp3', 'F#1': 'Fs1.mp3',
      A1: 'A1.mp3', C2: 'C2.mp3', 'D#2': 'Ds2.mp3', 'F#2': 'Fs2.mp3',
      A2: 'A2.mp3', C3: 'C3.mp3', 'D#3': 'Ds3.mp3', 'F#3': 'Fs3.mp3',
      A3: 'A3.mp3', C4: 'C4.mp3', 'D#4': 'Ds4.mp3', 'F#4': 'Fs4.mp3',
      A4: 'A4.mp3', C5: 'C5.mp3', 'D#5': 'Ds5.mp3', 'F#5': 'Fs5.mp3',
      A5: 'A5.mp3', C6: 'C6.mp3', 'D#6': 'Ds6.mp3', 'F#6': 'Fs6.mp3',
      A6: 'A6.mp3', C7: 'C7.mp3', 'D#7': 'Ds7.mp3', 'F#7': 'Fs7.mp3',
      A7: 'A7.mp3', C8: 'C8.mp3',
    },
  },
  guitar: {
    baseUrl: `${INSTRUMENT_SAMPLES}/guitar-acoustic/`,
    urls: {
      A2: 'A2.mp3', A3: 'A3.mp3', A4: 'A4.mp3',
      C3: 'C3.mp3', C4: 'C4.mp3', C5: 'C5.mp3',
      E2: 'E2.mp3', E3: 'E3.mp3', E4: 'E4.mp3',
      G2: 'G2.mp3', G3: 'G3.mp3', G4: 'G4.mp3',
    },
  },
  bass: {
    baseUrl: `${INSTRUMENT_SAMPLES}/bass-electric/`,
    urls: {
      A1: 'A1.mp3', A2: 'A2.mp3', A3: 'A3.mp3',
      C2: 'C2.mp3', C3: 'C3.mp3',
      E1: 'E1.mp3', E2: 'E2.mp3', E3: 'E3.mp3',
      G1: 'G1.mp3', G2: 'G2.mp3',
    },
  },
  violin: {
    baseUrl: `${INSTRUMENT_SAMPLES}/violin/`,
    urls: {
      G3: 'G3.mp3', A3: 'A3.mp3', C4: 'C4.mp3', E4: 'E4.mp3', G4: 'G4.mp3',
      A4: 'A4.mp3', C5: 'C5.mp3', E5: 'E5.mp3', G5: 'G5.mp3',
      A5: 'A5.mp3', C6: 'C6.mp3', E6: 'E6.mp3',
    },
  },
  cello: {
    baseUrl: `${INSTRUMENT_SAMPLES}/cello/`,
    urls: {
      C2: 'C2.mp3', E2: 'E2.mp3', G2: 'G2.mp3',
      A2: 'A2.mp3', C3: 'C3.mp3', E3: 'E3.mp3', G3: 'G3.mp3',
      A3: 'A3.mp3', C4: 'C4.mp3', E4: 'E4.mp3', G4: 'G4.mp3',
      A4: 'A4.mp3',
    },
  },
};

/** A run of steady clicks the app is about to sound: when the first is heard, and how many. */
export interface ClickRun {
  firstClickMs: number; // performance.now() time the first click is heard
  bpm: number;
  clicks: number; // one per beat, back to back
}

// Every instrument reports what it plays to src/lib/soundLog.ts, so question traces record
// the notes as sent to the speakers. Durations and times arrive as seconds or note values.
const NOTE_VALUE_SECONDS: Record<string, number> = { '1n': 2, '2n': 1, '4n': 0.5, '8n': 0.25, '16n': 0.125 };
function toSeconds(v: unknown): number | null {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    try {
      const t = (Tone as unknown as { Time?: (x: string) => { toSeconds(): number } }).Time;
      if (t) return t(v).toSeconds();
    } catch { /* fall through */ }
    return NOTE_VALUE_SECONDS[v] ?? null;
  }
  return null;
}
function noteNames(notes: unknown): string[] {
  const list = Array.isArray(notes) ? notes : [notes];
  return list.map((n) => (typeof n === 'number' ? `${Math.round(n)}Hz` : String(n)));
}
// Bumped by AudioEngine.cutPlayback: a note a PolySynth queued before the cut never starts.
let cutGeneration = 0;

/**
 * Lets AudioEngine.cutPlayback stop an instrument's notes, including ones handed over for later.
 * A PolySynth keeps a later note on a timer of Tone's own (PolySynth._scheduleEvent), which
 * releaseAll can't reach: the timer now drops its note if the engine has cut since it was set.
 * A Sampler forgets a note's sound as soon as it's given a length (triggerAttackRelease), so
 * releaseAll can't reach those either: it now keeps them in `__sounding` until they end.
 */
type CuttableSource = { fadeOut: unknown; stop(time?: number): unknown; onended: (s: unknown) => void };
function makeCuttable(inst: unknown): void {
  if (inst instanceof Tone.Sampler) {
    const sampler = inst as unknown as {
      triggerAttack: (...a: unknown[]) => unknown;
      _activeSources?: Map<number, CuttableSource[]>;
      __sounding?: Set<CuttableSource>;
    };
    const sounding = new Set<CuttableSource>();
    sampler.__sounding = sounding;
    const attack = sampler.triggerAttack.bind(inst);
    sampler.triggerAttack = (...args: unknown[]) => {
      const out = attack(...args);
      sampler._activeSources?.forEach((list) => list.forEach((src) => {
        if (sounding.has(src)) return;
        sounding.add(src);
        const ended = src.onended;
        src.onended = (s) => { sounding.delete(src); ended?.(s); };
      }));
      return out;
    };
    return;
  }
  const p = inst as {
    _scheduleEvent?: (type: string, notes: unknown, time: number, velocity?: number) => void;
    now?: () => number;
    disposed?: boolean;
    context?: { setTimeout(fn: () => void, sec: number): number };
  };
  if (typeof p._scheduleEvent !== 'function' || typeof p.now !== 'function' || !p.context) return;
  const run = p._scheduleEvent.bind(inst);
  const later = p.context.setTimeout.bind(p.context);
  const schedule = (type: string, notes: unknown, time: number, velocity?: number): void => {
    const wait = time - p.now!();
    if (wait <= 0) { run(type, notes, time, velocity); return; }
    const gen = cutGeneration;
    later(() => {
      if (!p.disposed && gen === cutGeneration) schedule(type, notes, time, velocity);
    }, wait);
  };
  p._scheduleEvent = schedule;
}

const CUT_FADE_SEC = 0.05;
// Instruments cutPlayback leaves alone, by their names in tapInstrument.
const CARRIES_ON = new Set(['drone', 'sing guide tone', 'drum', 'drum (accent)', 'click']);

/** Releases every note of a PolySynth or Sampler at `at`, over CUT_FADE_SEC. */
function fadeOut(inst: unknown, at: number): void {
  if (!inst) return;
  if (inst instanceof Tone.Sampler) {
    // Each note is a buffer source that fades over the sampler's release (up to a second);
    // shorten that first. A note due later fades before it starts, so it's never heard.
    const sounding = (inst as unknown as { __sounding?: Set<CuttableSource> }).__sounding;
    for (const src of sounding ?? []) {
      src.fadeOut = CUT_FADE_SEC;
      src.stop(at);
    }
    sounding?.clear();
    inst.releaseAll(at);
    return;
  }
  if (inst instanceof Tone.PolySynth) {
    // The envelope reads its release when the release starts, so put it back straight after.
    const release = (inst.get() as { envelope?: { release?: unknown } }).envelope?.release;
    inst.set({ envelope: { release: CUT_FADE_SEC } } as never);
    inst.releaseAll(at);
    if (release !== undefined) inst.set({ envelope: { release } } as never);
  }
}

function tapInstrument<T>(inst: T, instrument: string): T {
  const i = inst as unknown as {
    __traced?: boolean;
    triggerAttackRelease?: (...a: unknown[]) => unknown;
    triggerAttack?: (...a: unknown[]) => unknown;
  };
  if (!i || i.__traced) return inst;
  i.__traced = true;
  makeCuttable(inst);
  const now = () => { try { return Tone.now(); } catch { return 0; } };
  // Tone's triggerAttackRelease starts the note through triggerAttack: record it once.
  let inside = false;
  const tar = i.triggerAttackRelease?.bind(inst);
  if (tar) {
    i.triggerAttackRelease = (notes: unknown, dur: unknown, time?: unknown, ...rest: unknown[]) => {
      try { recordSound({ at: toSeconds(time) ?? now(), notes: noteNames(notes), dur: toSeconds(dur), instrument }); } catch { /* never block sound */ }
      inside = true;
      try { return tar(notes, dur, time, ...rest); } finally { inside = false; }
    };
  }
  const ta = i.triggerAttack?.bind(inst);
  if (ta) {
    i.triggerAttack = (notes: unknown, time?: unknown, ...rest: unknown[]) => {
      if (!inside) {
        try { recordSound({ at: toSeconds(time) ?? now(), notes: noteNames(notes), dur: null, instrument }); } catch { /* never block sound */ }
      }
      return ta(notes, time, ...rest);
    };
  }
  return inst;
}

class AudioEngine {
  // Built at start-up when possible. Null if that failed: Tone has thrown while the browser's
  // audio context was still coming up (a slow WebKit), which used to stop the whole app
  // loading. Then it is built on first use instead (see ensureVoice).
  private voice: Tone.PolySynth | Tone.Sampler | null = null;
  private limiter: Tone.Limiter | null = null;
  // Stands in for a sampler until its samples have downloaded.
  private fallbackVoice: Tone.PolySynth | Tone.Sampler | null = null;
  private initialized: boolean = false;
  private currentSynthType: SynthType = 'sine';
  // Samplers are expensive — cache each one so we don't re-download samples.
  private samplerCache: Map<SynthType, Tone.Sampler> = new Map();
  private droneSynth: Tone.Synth | null = null;
  private droneActive: boolean = false;
  private playbackSpeed: number = 1; // 1 = normal, 0.5 = slow, 2 = fast
  private isPlaying: boolean = false;
  private acousticSynth: Tone.PolySynth | null = null;
  private harmonicSynth: Tone.PolySynth | null = null;
  private feedbackSynth: Tone.PolySynth | null = null;
  private percSynth: Tone.MembraneSynth | null = null;
  private percAccentSynth: Tone.MembraneSynth | null = null;
  // Tone time when the last scheduled rhythm pattern has fully finished.
  private percBusyUntil: number = 0;
  // Timestamp (ms, performance.now time base) after which the speakers are quiet again.
  // Used to gate mic detection so sing mode doesn't pick up our own playback.
  private playbackEndsAt: number = 0;
  // When the mic may listen again: after the playback window AND the instrument's release
  // tail. A piano note rings for about a second after it "ends", and every sing-back
  // exercise starts on the note we just played, so listening any earlier credited our own
  // ringing note as the singer's first note.
  private micQuietAt: number = 0;

  // What plays right now. A Tone.Sampler throws if triggered before every sample has
  // downloaded, which left questions silent on slow connections, so use a plain synth
  // until it's ready.
  private get synth(): Tone.PolySynth | Tone.Sampler {
    const voice = this.ensureVoice();
    if (voice instanceof Tone.Sampler && !voice.loaded) {
      if (!this.fallbackVoice) this.fallbackVoice = tapInstrument(this.createSynth('triangle'), 'triangle (while samples load)');
      return this.fallbackVoice;
    }
    return voice;
  }

  /**
   * The output chain, the instrument and the drone. Safe to call again: it builds only what
   * is missing. Returns false (and leaves the rest for later) if Tone throws.
   */
  private buildNodes(): boolean {
    try {
      if (!this.limiter) {
        // Master limiter prevents clipping when multiple scale notes overlap (release tails
        // stack). -1 dB ceiling leaves a touch of headroom; brick-wall style.
        const limiter = new Tone.Limiter(-1);
        Tone.getDestination().chain(limiter);
        this.limiter = limiter;
      }
      if (!this.voice) this.voice = tapInstrument(this.createSynth(this.currentSynthType), this.currentSynthType);
      if (!this.droneSynth) {
        // A separate synth for the drone, with a warm pad sound.
        this.droneSynth = tapInstrument(new Tone.Synth({
          oscillator: { type: 'sine' },
          envelope: { attack: 0.5, decay: 0, sustain: 1, release: 1 },
          volume: -12, // Quieter than main synth
        }).toDestination(), 'drone');
      }
      return true;
    } catch (err) {
      console.warn('[audio] set-up failed; trying again on first use', err);
      return false;
    }
  }

  /** The instrument, built now if start-up couldn't. Throws only if it still can't be. */
  private ensureVoice(): Tone.PolySynth | Tone.Sampler {
    if (!this.voice && !this.buildNodes()) throw new Error('Audio could not start');
    return this.voice!;
  }

  private markPlayback(durationSec: number) {
    const endsAt = performance.now() + durationSec * 1000 + 200; // + 200ms tail for speaker decay
    if (endsAt > this.playbackEndsAt) this.playbackEndsAt = endsAt;
    const quietAt = endsAt + this.releaseSec() * 1000 + 150;
    if (quietAt > this.micQuietAt) this.micQuietAt = quietAt;
  }

  /** How long the current instrument keeps sounding after a note is released. */
  private releaseSec(): number {
    const voice = this.synth;
    const raw = voice instanceof Tone.Sampler
      ? voice.release
      : (voice.get() as { envelope?: { release?: unknown } }).envelope?.release;
    const sec = typeof raw === 'number' ? raw : Number(raw);
    return Number.isFinite(sec) ? Math.min(Math.max(sec, 0.3), 2) : 1.5;
  }

  private clickListeners = new Set<(run: ClickRun) => void>();

  /**
   * Hear about the steady clicks the app plays (count-ins, and the metronome through a bar),
   * so a picture can move on the beat. Only clicks: never the rhythm itself, which some
   * questions ask the learner to find. Returns a function that stops listening.
   */
  onClicks(listener: (run: ClickRun) => void): () => void {
    this.clickListeners.add(listener);
    return () => { this.clickListeners.delete(listener); };
  }

  /** The audio clock, in seconds: what question traces time answers against. */
  audioNow(): number {
    try { return Tone.now(); } catch { return 0; }
  }

  isPlaybackActive(): boolean {
    return performance.now() < this.playbackEndsAt;
  }

  /** True while our own sound may still reach the mic, including the instrument's ring-out. */
  isMicBlocked(): boolean {
    return performance.now() < this.micQuietAt;
  }

  constructor() {
    // Never throws: this runs as the app loads, and a failure here used to leave a blank page.
    this.buildNodes();
  }

  private createSynth(type: SynthType): Tone.PolySynth | Tone.Sampler {
    // Sample-based instruments — cache per type so we don't re-download.
    const samplerCfg = SAMPLER_CONFIGS[type];
    if (samplerCfg) {
      const cached = this.samplerCache.get(type);
      if (cached) return cached;
      const sampler = new Tone.Sampler({
        urls: samplerCfg.urls,
        baseUrl: samplerCfg.baseUrl,
        release: samplerCfg.release ?? 0.6,
      }).toDestination();
      this.samplerCache.set(type, sampler);
      return sampler;
    }

    // FM presets — mathematically generated, no download required.
    if (type === 'epiano') {
      return new Tone.PolySynth(Tone.FMSynth, {
        volume: -6,
        harmonicity: 3,
        modulationIndex: 10,
        oscillator: { type: 'sine' },
        modulation: { type: 'square' },
        envelope: { attack: 0.005, decay: 0.8, sustain: 0.1, release: 1.2 },
        modulationEnvelope: { attack: 0.01, decay: 0.5, sustain: 0.2, release: 0.3 },
      }).toDestination();
    }

    if (type === 'bells') {
      return new Tone.PolySynth(Tone.FMSynth, {
        volume: -10,
        harmonicity: 3.01,
        modulationIndex: 14,
        oscillator: { type: 'sine' },
        modulation: { type: 'sine' },
        envelope: { attack: 0.001, decay: 1.4, sustain: 0, release: 1.4 },
        modulationEnvelope: { attack: 0.002, decay: 0.5, sustain: 0, release: 0.5 },
      }).toDestination();
    }

    if (type === 'pluck') {
      // Tone.PluckSynth is monophonic and can't wrap in PolySynth; simulate a pluck
      // with a polyphonic Synth that has a fast attack, no sustain, short release.
      return new Tone.PolySynth(Tone.Synth, {
        volume: -3,
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.002, decay: 0.25, sustain: 0, release: 0.8 },
      }).toDestination();
    }

    // Basic oscillator synths (sine, triangle, square, sawtooth). Short release so
    // scale reference doesn't stack up into a distorted mush.
    return new Tone.PolySynth(Tone.Synth, {
      volume: -4,
      oscillator: {
        type: type as OscillatorType,
      },
      envelope: {
        attack: 0.02,
        decay: 0.1,
        sustain: 0.25,
        release: 0.55,
      },
    }).toDestination();
  }

  setSynthType(type: SynthType) {
    if (this.currentSynthType === type) return;

    // Dispose the old synth unless it's a cached sampler — we keep samplers alive
    // so samples don't re-download on every toggle.
    const prev = this.currentSynthType;
    const prevIsSampler = this.samplerCache.has(prev);
    this.currentSynthType = type;
    // Not built yet (start-up failed): it will be built with this type on first use.
    if (!this.voice) return;
    if (!prevIsSampler) this.voice.dispose();
    this.voice = null;
    try {
      this.voice = tapInstrument(this.createSynth(type), type);
    } catch (err) {
      console.warn('[audio] could not switch instrument yet; trying again on first use', err);
    }
    console.log(`🎛 synth: ${prev} → ${type}`);
  }

  // Start downloading samples ahead of time, so an instrument is ready when it's needed.
  preloadSynths(types: readonly SynthType[]) {
    try {
      types.forEach((type) => {
        if (SAMPLER_CONFIGS[type]) this.createSynth(type);
      });
    } catch (err) {
      console.warn('[audio] preloading failed; instruments load when used instead', err);
    }
  }

  getSynthType(): SynthType {
    return this.currentSynthType;
  }

  async initialize() {
    // Before Tone starts the context: on iPhone Safari, play through the silent switch.
    audioSessionForPlayback();
    if (!this.initialized) {
      await Tone.start();
      this.initialized = true;
      console.log('🎵 Audio context initialized');
    }
    
    // Always ensure context is running (iOS can suspend it)
    if (Tone.context.state !== 'running') {
      await Tone.context.resume();
      console.log('🎵 Audio context resumed');
    }
    // If start-up couldn't build the instrument, the running context can now.
    this.ensureVoice();
    this.buildNodes(); // and the drone, if it was the part that failed
  }

  // Stop all currently playing sounds
  stopAll() {
    this.voice?.releaseAll();
    this.fallbackVoice?.releaseAll();
    this.isPlaying = false;
    Tone.Transport.cancel(); // Cancel all scheduled events
    console.log('🛑 Stopped all playback');
  }

  getIsPlaying(): boolean {
    return this.isPlaying;
  }

  /**
   * Silences the instruments now, without a click: what's sounding fades out in CUT_FADE_SEC
   * and nothing queued starts. "Next" after a wrong answer used to wait for the sounds after
   * it to finish, since notes already handed to Tone couldn't be stopped. The drone and the
   * rhythm drums carry on. Returns the audio-clock time the cut takes effect.
   */
  cutPlayback(): number {
    cutGeneration += 1;
    let at = 0;
    try { at = Tone.now(); } catch { return 0; }
    // Tone.now() is ahead of the speakers by the look-ahead, so every note a synth has already
    // started has begun by `at`: a release before its attack would leave it held on.
    const instruments = new Set<unknown>([
      this.voice, this.fallbackVoice, ...this.samplerCache.values(),
      this.acousticSynth, this.harmonicSynth, this.feedbackSynth,
    ]);
    for (const inst of instruments) {
      try { fadeOut(inst, at); } catch (err) { console.warn('[audio] cut', err); }
    }
    this.isPlaying = false;
    const quiet = performance.now() + Math.max(0, at - Tone.immediate() + CUT_FADE_SEC) * 1000 + 30;
    this.playbackEndsAt = Math.min(this.playbackEndsAt, quiet);
    this.micQuietAt = Math.min(this.micQuietAt, quiet);
    recordCut(at, (instrument) => CARRIES_ON.has(instrument));
    return at;
  }

  private getNoteFromSemitones(rootNote: string, semitones: number): string {
    const rootIndex = NOTES.indexOf(rootNote);
    if (rootIndex === -1) return 'C';
    
    // Handle negative semitones correctly
    const targetIndex = ((rootIndex + semitones) % 12 + 12) % 12;
    
    return NOTES[targetIndex];
  }

  async playInterval(
    rootNote: string, 
    intervalType: keyof typeof INTERVALS,
    direction: 'ascending' | 'descending' = 'ascending',
    presentation: 'harmonic' | 'melodic' = 'melodic',
    opts: { broken?: boolean } = {},
  ) {
    await this.initialize();
    
    const semitones = INTERVALS[intervalType];
    const octave = 4;
    const root = `${rootNote}${octave}`;
    // By pitch, not by note name: an octave has the same name as its root, and working the
    // octave out from names played every octave as a unison (found by the music check in
    // src/audioEngine.trace.test.ts, Dec 2026).
    const rootMidi = 12 * (octave + 1) + NOTES.indexOf(rootNote);
    const second = midiToNote(direction === 'ascending' ? rootMidi + semitones : rootMidi - semitones).label;
    
    console.log(`🎵 Playing ${intervalType} (${direction}, ${presentation}):`, [root, second]);
    
    const now = Tone.now();
    
    if (presentation === 'harmonic' && opts.broken) {
      // The first step of a harmonic lesson (src/lib/stabilityRamp.ts): the low note, the
      // high note, then both together, so the distance is heard before the blend.
      const gap = this.getAdjustedTime(0.6);
      const each = this.getAdjustedTime(0.55);
      const together = this.getAdjustedTime(1.2);
      this.synth.triggerAttackRelease(root, each, now);
      this.synth.triggerAttackRelease(second, each, now + gap);
      this.synth.triggerAttackRelease(root, together, now + gap * 2.2);
      this.synth.triggerAttackRelease(second, together, now + gap * 2.2);
      this.markPlayback(gap * 2.2 + together);
    } else if (presentation === 'harmonic') {
      // Play both notes together
      this.synth.triggerAttackRelease(root, '2n', now);
      this.synth.triggerAttackRelease(second, '2n', now);
    } else {
      // Play melodically with delay
      const delay = this.getAdjustedTime(0.5);
      if (direction === 'ascending') {
        this.synth.triggerAttackRelease(root, '1n', now);
        this.synth.triggerAttackRelease(second, '1n', now + delay);
      } else {
        this.synth.triggerAttackRelease(root, '1n', now);
        this.synth.triggerAttackRelease(second, '1n', now + delay);
      }
    }
    
    return [root, second];
  }

  async playNote(note: string, durationSec = 1): Promise<string[]> {
    await this.initialize();
    this.synth.triggerAttackRelease(note, durationSec);
    this.markPlayback(durationSec);
    return [note];
  }

  /**
   * A quiet sine on `note` that keeps sounding until the returned function is called: the
   * note under a singer's voice, for learners wearing headphones. Unlike everything else
   * here it doesn't mute the mic (markPlayback), so through a speaker the mic hears it;
   * SingPrompt checks for that before relying on it.
   */
  async holdTone(note: string): Promise<() => void> {
    await this.initialize();
    const synth = tapInstrument(new Tone.Synth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.25, decay: 0, sustain: 1, release: 0.3 },
      volume: -18,
    }).toDestination(), 'sing guide tone');
    synth.triggerAttack(note);
    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      synth.triggerRelease();
      window.setTimeout(() => synth.dispose(), 600);
    };
  }

  /** Several notes at once, e.g. a chord read off a staff. */
  async playNotesTogether(notes: string[], durationSec = 1.4): Promise<string[]> {
    await this.initialize();
    this.synth.triggerAttackRelease(notes, durationSec);
    this.markPlayback(durationSec);
    return notes;
  }

  async playSequence(notes: string[], noteDurSec = 0.45, gapSec = 0.08): Promise<string[]> {
    await this.initialize();
    const now = Tone.now();
    const step = noteDurSec + gapSec;
    notes.forEach((note, i) => {
      this.synth.triggerAttackRelease(note, noteDurSec, now + i * step);
    });
    this.markPlayback(notes.length * step);
    return notes;
  }

  /**
   * A short passage: events at beat times, each one or more notes held for d beats.
   * Used by the History path's listening examples.
   */
  async playPassage(events: Array<{ t: number; notes: string[]; d: number }>, bpm: number): Promise<number> {
    await this.initialize();
    const beat = 60 / bpm;
    const now = Tone.now() + 0.08;
    for (const e of events) this.synth.triggerAttackRelease(e.notes, Math.max(0.08, e.d * beat), now + e.t * beat);
    const end = Math.max(0, ...events.map((e) => e.t + e.d)) * beat + 0.3;
    this.markPlayback(end);
    return end;
  }

  async startListening(onPitch: PitchListener, onDeadMic?: () => void): Promise<ListenHandle> {
    await this.initialize();
    // Share the AudioContext with Tone so iOS doesn't create a second one that quietly suspends.
    const rawCtx = (Tone.context as unknown as { rawContext: AudioContext }).rawContext;
    const release = audioSessionForListening();
    try {
      const handle = await startPitchDetect(rawCtx, onPitch, {
        gate: () => !this.isMicBlocked(),
        onDeadMic,
      });
      return { stop: () => { handle.stop(); release(); } };
    } catch (err) {
      release();
      throw err;
    }
  }

  private getAcousticSynth(): Tone.PolySynth {
    if (!this.acousticSynth) {
      this.acousticSynth = tapInstrument(new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'sine' },
        envelope: { attack: 0.08, decay: 0.1, sustain: 0.9, release: 0.3 },
        volume: -6,
      }).toDestination(), 'sine (acoustic)');
    }
    return this.acousticSynth;
  }

  /**
   * Smooth or Rough's sound: two notes whose harmonics can clash. The learner's instrument
   * when it's a recorded one that has downloaded; otherwise a synth with a full set of
   * harmonics. Never a sine or the triangle stand-in: with (nearly) pure tones a tritone or a
   * major 7th sounds smooth and a minor 3rd rough-ish, because roughness then comes only from
   * the two fundamentals being close (Plomp & Levelt 1965), so learners were marked wrong for
   * hearing correctly (Dec 2026 traces: minor 3rd 33% right, tritone 60%).
   */
  private consonanceVoice(): Tone.PolySynth | Tone.Sampler {
    const voice = this.ensureVoice();
    if (voice instanceof Tone.Sampler && voice.loaded) return voice;
    if (!this.harmonicSynth) {
      this.harmonicSynth = tapInstrument(new Tone.PolySynth(Tone.Synth, {
        // A sawtooth's first eight harmonics, at 1/n: bright enough to clash, softer than a saw.
        oscillator: { type: 'custom', partials: [1, 1 / 2, 1 / 3, 1 / 4, 1 / 5, 1 / 6, 1 / 7, 1 / 8] },
        envelope: { attack: 0.03, decay: 0.4, sustain: 0.6, release: 0.5 },
        volume: -12,
      }).toDestination(), 'harmonic synth (smooth or rough)');
    }
    return this.harmonicSynth;
  }

  async playAcoustic(
    kind: Exclude<AcousticKind, 'match_pitch' | 'sing_sequence' | 'sing_tonic'>,
    correctAnswer: string,
    rootNote: string,
    frozenSemis?: number, // pass the pre-chosen semis to make replay deterministic
    // After a miss (playAcousticFeedback): `broken`, Smooth or Rough's notes one at a time
    // before together; `holdSec`, how long notes held together last.
    opts: { broken?: boolean; holdSec?: number } = {},
  ): Promise<{ notes: string[]; semis: number; duration: number }> {
    await this.initialize();
    const synth = this.getAcousticSynth();
    const octave = 4;
    const rootLabel = `${rootNote}${octave}`;
    const rootFreq = Tone.Frequency(rootLabel).toFrequency();
    const now = Tone.now();

    const centsToRatio = (cents: number) => Math.pow(2, cents / 1200);
    const semiToRatio = (semi: number) => Math.pow(2, semi / 12);

    switch (kind) {
      case 'same_diff': {
        // Sequential. same = unison; different = the gap App chose (src/lib/foundations.ts),
        // a whole tone narrowing to half a semitone, either way.
        const semis = frozenSemis ?? (correctAnswer === 'same' ? 0 : 2);
        const gap = this.getAdjustedTime(0.6);
        const dur = this.getAdjustedTime(0.5);
        synth.triggerAttackRelease(rootFreq, dur, now);
        synth.triggerAttackRelease(rootFreq * semiToRatio(semis), dur, now + gap);
        return { notes: [rootLabel, `${rootLabel}${semis ? `${semis > 0 ? '+' : ''}${semis}st` : ''}`], semis, duration: gap + dur };
      }
      case 'beating': {
        // Harmonic. in_tune = perfect unison, beating = ~10 cent detune (audible slow beats).
        const cents = correctAnswer === 'in_tune' ? 0 : 10;
        const dur = this.getAdjustedTime(opts.holdSec ?? 2.5);
        synth.triggerAttackRelease(rootFreq, dur, now);
        synth.triggerAttackRelease(rootFreq * centsToRatio(cents), dur, now);
        return { notes: [rootLabel, `${rootLabel}${cents ? `+${cents}¢` : ''}`], semis: 0, duration: dur };
      }
      case 'higher_lower': {
        // Sequential. The gap App chose (src/lib/foundations.ts), narrowing through the lesson;
        // reused on replay. 3–9 semitones when none is given.
        const sign = correctAnswer === 'higher' ? 1 : -1;
        const semis = frozenSemis ?? sign * (3 + Math.floor(Math.random() * 7));
        const gap = this.getAdjustedTime(0.6);
        const dur = this.getAdjustedTime(0.5);
        synth.triggerAttackRelease(rootFreq, dur, now);
        synth.triggerAttackRelease(rootFreq * semiToRatio(semis), dur, now + gap);
        return { notes: [rootLabel, `${rootLabel}${semis > 0 ? '+' : ''}${semis}st`], semis, duration: gap + dur };
      }
      case 'consonance': {
        // Harmonic. smooth = consonant interval, rough = dissonant. Frozen per question.
        // On notes with harmonics (consonanceVoice), not the sine the other drills use.
        const pool = correctAnswer === 'smooth' ? CONSONANCE_SEMIS.smooth : CONSONANCE_SEMIS.rough;
        const semis = frozenSemis ?? pool[Math.floor(Math.random() * pool.length)];
        const dur = this.getAdjustedTime(opts.holdSec ?? 2);
        const rootMidi = 12 * (octave + 1) + NOTES.indexOf(rootNote);
        const pair = [rootLabel, midiToNote(rootMidi + semis).label];
        const voice = this.consonanceVoice();
        if (opts.broken) {
          // The low note, the high note, then both, so the two are heard before the blend.
          const gap = this.getAdjustedTime(0.6);
          const each = this.getAdjustedTime(0.55);
          voice.triggerAttackRelease(pair[0], each, now);
          voice.triggerAttackRelease(pair[1], each, now + gap);
          voice.triggerAttackRelease(pair, dur, now + gap * 2);
          return { notes: pair, semis, duration: gap * 2 + dur };
        }
        voice.triggerAttackRelease(pair[0], dur, now);
        voice.triggerAttackRelease(pair[1], dur, now);
        return { notes: pair, semis, duration: dur };
      }
    }
  }

  async playChord(rootNote: string, chordFormula: number[]) {
    await this.initialize();
    
    const octave = 4;
    const rootIndex = NOTES.indexOf(rootNote);
    
    // Build chord with proper octave handling
    const notes = chordFormula.map(semitones => {
      const noteName = this.getNoteFromSemitones(rootNote, semitones);
      const noteIndex = NOTES.indexOf(noteName);
      
      // If we've wrapped around, we're in the next octave
      const currentOctave = noteIndex < rootIndex ? octave + 1 : octave;
      return `${noteName}${currentOctave}`;
    });
    
    console.log(`🎹 Playing chord from ${rootNote}:`, notes);
    
    this.synth.triggerAttackRelease(notes, '2n');
    
    return notes;
  }

  async playTriad(rootNote: string, triadType: keyof typeof TRIADS) {
    return this.playChord(rootNote, TRIADS[triadType]);
  }

  async playSeventhChord(rootNote: string, chordType: keyof typeof SEVENTH_CHORDS) {
    return this.playChord(rootNote, SEVENTH_CHORDS[chordType]);
  }

  async playMode(rootNote: string, modeType: keyof typeof MODES) {
    await this.initialize();

    // A mode is only heard against its home note, so a low tonic sounds under the whole
    // scale. The scale goes up to the octave and back down, so the ear hears it resolve
    // instead of stopping on the 7th.
    const octave = 4;
    const rootIndex = NOTES.indexOf(rootNote);
    const up = [...MODES[modeType], 12].map((semitones) => {
      const noteName = this.getNoteFromSemitones(rootNote, semitones);
      const wraps = semitones === 12 || NOTES.indexOf(noteName) < rootIndex;
      return `${noteName}${wraps ? octave + 1 : octave}`;
    });
    const notes = [...up, ...up.slice(0, -1).reverse()];

    const now = Tone.now();
    const noteDelay = this.getAdjustedTime(0.28);
    const total = notes.length * noteDelay;
    this.synth.triggerAttackRelease(`${rootNote}${octave - 1}`, total + 0.4, now, 0.45);
    notes.forEach((note, index) => {
      this.synth.triggerAttackRelease(note, '8n', now + index * noteDelay);
    });

    return notes;
  }

  /**
   * Melodic dictation: the tonic chord sets the key, then the melody plays one note at a
   * time. `steps` are scale steps from the tonic (src/lib/melody.ts), so 7 below the
   * tonic is -1 and the octave is 7.
   */
  async playMelody(rootNote: string, steps: number[], scale: 'major' | 'natural_minor'): Promise<string[]> {
    await this.initialize();
    const modeSteps = scale === 'natural_minor' ? MODES.aeolian : MODES.ionian;
    // Keep the tonic between C4 and F#4 so a melody reaching down to 6 or up to 1 stays in a comfortable range.
    const rootIndex = NOTES.indexOf(rootNote);
    const tonicMidi = (rootIndex <= 6 ? 60 : 48) + rootIndex;
    const noteFor = (midi: number) => `${NOTES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
    const semisFor = (step: number) => modeSteps[((step % 7) + 7) % 7] + 12 * Math.floor(step / 7);

    const now = Tone.now();
    const chordLen = this.getAdjustedTime(0.9);
    const chord = [0, 2, 4].map((s) => noteFor(tonicMidi - 12 + semisFor(s)));
    this.synth.triggerAttackRelease(chord, chordLen, now, 0.6);

    const start = now + chordLen + this.getAdjustedTime(0.45);
    const gap = this.getAdjustedTime(0.62);
    const notes = steps.map((s) => noteFor(tonicMidi + semisFor(s)));
    notes.forEach((note, i) => {
      this.synth.triggerAttackRelease(note, gap * 0.9, start + i * gap);
    });
    this.markPlayback(start - now + notes.length * gap);
    return notes;
  }

  getRandomRootNote(): string {
    const randomIndex = Math.floor(Math.random() * NOTES.length);
    return NOTES[randomIndex];
  }

  // Tonality reference: play major scale up and down
  async playMajorScaleReference(rootNote: string = 'C', octave: number = 4, minor = false): Promise<{ notes: string[]; duration: number }> {
    await this.initialize();
    
    if (this.isPlaying) {
      console.log('⚠️ Already playing, stopping previous playback');
      this.stopAll();
      return { notes: [], duration: 0 };
    }
    
    this.isPlaying = true;
    
    // The key's own scale: natural minor for minor-key lessons, so the primer sets the same
    // key the questions are in (a major primer before minor questions, fixed Dec 2026).
    const scale = minor ? MODES.aeolian : MODES.ionian;
    
    // Build ascending scale with proper octave handling
    const notesUp = scale.map(semitones => {
      const noteName = this.getNoteFromSemitones(rootNote, semitones);
      const noteIndex = NOTES.indexOf(noteName);
      const rootIndex = NOTES.indexOf(rootNote);
      
      // If we've wrapped around (e.g., from B to C), we're in the next octave
      const currentOctave = noteIndex < rootIndex ? octave + 1 : octave;
      return `${noteName}${currentOctave}`;
    });
    
    // Add octave at the top
    const octaveNote = `${rootNote}${octave + 1}`;
    const fullScaleUp = [...notesUp, octaveNote];
    
    // Create descending scale (reverse the ascending scale, skip the duplicate root at top)
    const notesDown = fullScaleUp.slice(0, -1).reverse();
    const allNotes = [...fullScaleUp, ...notesDown];
    
    console.log(`🎹 Playing ${rootNote} ${minor ? 'minor' : 'major'} scale (up & down):`, allNotes);
    
    // Play scale ascending and descending
    const noteDelay = this.getAdjustedTime(0.25);
    const now = Tone.now();
    allNotes.forEach((note, index) => {
      this.synth.triggerAttackRelease(note, '8n', now + index * noteDelay);
    });

    const duration = allNotes.length * noteDelay;
    this.markPlayback(duration);

    // Reset isPlaying after duration
    setTimeout(() => {
      this.isPlaying = false;
    }, duration * 1000 + 100);

    return { notes: allNotes, duration };
  }

  // Tonality reference: play I-V-I progression
  async playTonicTriadReference(rootNote: string = 'C') {
    await this.initialize();
    
    if (this.isPlaying) {
      console.log('⚠️ Already playing, stopping previous playback');
      this.stopAll();
      return [];
    }
    
    this.isPlaying = true;
    
    const now = Tone.now();
    const octave = 4;
    const rootIndex = NOTES.indexOf(rootNote);
    
    // I chord (tonic)
    const iChord = TRIADS.major.map(semitones => {
      const noteName = this.getNoteFromSemitones(rootNote, semitones);
      const noteIndex = NOTES.indexOf(noteName);
      const currentOctave = noteIndex < rootIndex ? octave + 1 : octave;
      return `${noteName}${currentOctave}`;
    });
    
    // V chord (dominant) - root is 7 semitones up
    const vRootNote = this.getNoteFromSemitones(rootNote, 7);
    const vRootIndex = NOTES.indexOf(vRootNote);
    const vChord = TRIADS.major.map(semitones => {
      const noteName = this.getNoteFromSemitones(vRootNote, semitones);
      const noteIndex = NOTES.indexOf(noteName);
      const currentOctave = noteIndex < vRootIndex ? octave + 1 : octave;
      return `${noteName}${currentOctave}`;
    });
    
    console.log(`🎵 Playing ${rootNote} I-V-I progression:`, { I: iChord, V: vChord });
    
    const delay1 = this.getAdjustedTime(0.6);
    const delay2 = this.getAdjustedTime(1.2);
    this.synth.triggerAttackRelease(iChord, '4n', now);
    this.synth.triggerAttackRelease(vChord, '4n', now + delay1);
    
    // I chord again
    this.synth.triggerAttackRelease(iChord, '2n', now + delay2);
    
    // Reset isPlaying after total duration (last chord duration is '2n' = 2 beats at 120bpm = 1 second)
    const totalDuration = delay2 + 1;
    setTimeout(() => {
      this.isPlaying = false;
    }, totalDuration * 1000 + 100);
    
    return [...iChord, ...vChord, ...iChord];
  }

  // Get notes that are diatonic to the major scale from a root
  getDiatonicNotes(rootNote: string): string[] {
    const scale = MODES.ionian;
    return scale.map(semitones => 
      this.getNoteFromSemitones(rootNote, semitones)
    );
  }

  // Get scale degree (0-6) for a note in a given key
  getScaleDegree(rootNote: string, targetNote: string): number | null {
    const rootIndex = NOTES.indexOf(rootNote);
    const targetIndex = NOTES.indexOf(targetNote);
    if (rootIndex === -1 || targetIndex === -1) return null;
    
    const interval = (targetIndex - rootIndex + 12) % 12;
    const scale = MODES.ionian;
    
    return scale.indexOf(interval);
  }

  // Play a scale degree with context (melodic or harmonic)
  /**
   * The home chord (1-3-5 and the octave) just below the tonic, quietly, for `durationSec`.
   * Under a tested note it makes stable notes blend and unstable ones rub, and it keeps
   * the key in the ear on every question instead of only after the scale.
   */
  private playTonicChordUnder(rootNote: string, minor: boolean, durationSec: number, at: number) {
    const tonicMidi = 60 + NOTES.indexOf(rootNote);
    const chord = [0, minor ? 3 : 4, 7, 12].map((s) => midiToNote(tonicMidi - 12 + s).label);
    this.synth.triggerAttackRelease(chord, durationSec, at, 0.4);
  }

  /**
   * After a stable/unstable answer, over the home chord and where the question placed the note:
   * an unstable note, then the note it leans to (2→1, 4→3, 6→5, 7→1 above); a stable one after
   * the note that leans onto it (7→1, 4→3, 6→5), since the note alone sounds just like the
   * question did. `clear`: the lesson keeps its notes off the chord's pitches (clearPlacedSemitones).
   * Returns how long it lasts, in seconds.
   */
  async playDegreeResolution(rootNote: string, degree: number, context: 'major' | 'natural_minor', opts: { clear?: boolean } = {}): Promise<number> {
    await this.initialize();
    const scale = context === 'natural_minor' ? MODES.aeolian : MODES.ionian;
    const tonicMidi = 60 + NOTES.indexOf(rootNote);
    const minor = context === 'natural_minor';
    const now = Tone.now();
    const hold = this.getAdjustedTime(1.1);
    const rest = this.getAdjustedTime(1.6);
    const at = (opts.clear ? clearPlacedSemitones : placedSemitones)(degree, scale);
    const target = resolutionDegree(degree);
    const [first, second] = target === null
      ? [neighbourSemitones(degree, at, scale), at]
      : [at, at + resolutionSemitones(degree, target, scale) - placedSemitones(degree, scale)];
    this.playTonicChordUnder(rootNote, minor, hold + rest, now);
    this.synth.triggerAttackRelease(midiToNote(tonicMidi + first).label, hold, now);
    this.synth.triggerAttackRelease(midiToNote(tonicMidi + second).label, rest, now + hold);
    this.markPlayback(hold + rest);
    return hold + rest;
  }

  /**
   * Is It the Tonic?: chords that stop on V (I–IV–ii–V, as Find Home plays them), then the note,
   * placed near home (placedSemitones). The chords set the key on every question, and leave
   * the ear waiting for home without playing it last. Returns the notes played.
   */
  async playNoteAfterHalfCadence(rootNote: string, degree: number): Promise<string[]> {
    await this.initialize();
    const chords = this.cadenceChords(rootNote, 'half', 'major');
    const note = midiToNote(60 + NOTES.indexOf(rootNote) + placedSemitones(degree, MODES.ionian)).label;
    console.log(`🎵 Playing scale degree ${degree} in major, after a half cadence`);
    const now = Tone.now();
    const step = this.getAdjustedTime(0.75);
    chords.forEach((c, i) => this.synth.triggerAttackRelease(c, step * 0.95, now + i * step));
    const enter = chords.length * step + this.getAdjustedTime(0.35);
    const hold = this.getAdjustedTime(1.6);
    this.synth.triggerAttackRelease(note, hold, now + enter);
    this.markPlayback(enter + hold);
    return [...chords.flat(), note];
  }

  /**
   * Is It the Tonic?, after a miss: a note that isn't home walks there by step from where the
   * question placed it (walkHomeSemitones), and home sounds with the home chord under it. Home
   * itself is played after V, so it's heard landing. Returns how long it lasts, in seconds.
   */
  async playWayHome(rootNote: string, degree: number): Promise<number> {
    await this.initialize();
    const tonicMidi = 60 + NOTES.indexOf(rootNote);
    const now = Tone.now();
    const each = this.getAdjustedTime(0.45);
    const last = this.getAdjustedTime(1.6);
    if (degree === 1) {
      const v = this.buildDegreeChord(rootNote, 4, 'maj', 3);
      const lead = this.getAdjustedTime(0.9);
      this.synth.triggerAttackRelease(v, lead * 0.95, now, 0.5);
      this.playTonicChordUnder(rootNote, false, last, now + lead);
      this.synth.triggerAttackRelease(midiToNote(tonicMidi).label, last, now + lead);
      this.markPlayback(lead + last);
      return lead + last;
    }
    const walk = walkHomeSemitones(degree, MODES.ionian);
    walk.forEach((s, i) => {
      const isHome = i === walk.length - 1;
      this.synth.triggerAttackRelease(midiToNote(tonicMidi + s).label, isHome ? last : each * 0.9, now + i * each);
    });
    const home = (walk.length - 1) * each;
    this.playTonicChordUnder(rootNote, false, last, now + home);
    this.markPlayback(home + last);
    return home + last;
  }

  // ---------------------------------------------------------------
  // After a wrong answer (src/lib/feedbackSounds.ts). Each returns how long it lasts, in
  // seconds, so the app can play the next one after it, and marks playback so the next
  // question waits for it.
  // ---------------------------------------------------------------

  /** An interval, as the question played it (playInterval). */
  async playIntervalFeedback(
    rootNote: string,
    intervalType: keyof typeof INTERVALS,
    direction: 'ascending' | 'descending',
    presentation: 'harmonic' | 'melodic',
    opts: { broken?: boolean } = {},
  ): Promise<number> {
    await this.playInterval(rootNote, intervalType, direction, presentation, opts);
    // '1n' and '2n' are 2 s and 1 s at Tone's 120 bpm, whatever the playback speed.
    const sec = presentation === 'harmonic' && opts.broken
      ? this.getAdjustedTime(0.6) * 2.2 + this.getAdjustedTime(1.2)
      : presentation === 'harmonic' ? 1 : this.getAdjustedTime(0.5) + 2;
    this.markPlayback(sec);
    return sec;
  }

  /**
   * A note in the key: the home chord (1-3-5-8 below the tonic), then the note where the
   * question plays it (the tonic in octave 4, the other notes above it, as playScaleDegree).
   */
  async playDegreeInKey(rootNote: string, degree: number, context: 'major' | 'natural_minor'): Promise<number> {
    await this.initialize();
    const minor = context === 'natural_minor';
    const scale = minor ? MODES.aeolian : MODES.ionian;
    const tonicMidi = 60 + NOTES.indexOf(rootNote);
    const chord = [0, minor ? 3 : 4, 7, 12].map((s) => midiToNote(tonicMidi - 12 + s).label);
    const note = midiToNote(tonicMidi + scale[degree - 1]).label;
    const now = Tone.now();
    const chordLen = this.getAdjustedTime(0.8);
    const hold = this.getAdjustedTime(1.1);
    this.synth.triggerAttackRelease(chord, chordLen * 0.95, now, 0.6);
    this.synth.triggerAttackRelease(note, hold, now + chordLen);
    this.markPlayback(chordLen + hold);
    return chordLen + hold;
  }

  /** A chord on the question's root, as playTriad and playSeventhChord play it. */
  async playChordFeedback(rootNote: string, formula: number[]): Promise<number> {
    await this.playChord(rootNote, formula);
    this.markPlayback(1); // '2n'
    return 1;
  }

  /** A cadence's last two chords (where cadences differ), voiced as playCadence plays them. */
  async playCadenceEnding(
    keyRoot: string,
    cadenceType: 'authentic' | 'plagal' | 'half' | 'deceptive',
    mode: 'major' | 'minor' = 'major',
  ): Promise<number> {
    await this.initialize();
    const [before, last] = this.cadenceChords(keyRoot, cadenceType, mode).slice(-2);
    const now = Tone.now();
    const step = this.getAdjustedTime(0.75);
    const ring = this.getAdjustedTime(1.1);
    this.synth.triggerAttackRelease(before, step * 0.95, now);
    this.synth.triggerAttackRelease(last, ring, now + step);
    this.markPlayback(step + ring);
    return step + ring;
  }

  /** A mode's scale going up an octave over its low home note: playMode, up only and quicker. */
  async playModeUp(rootNote: string, modeType: keyof typeof MODES): Promise<number> {
    await this.initialize();
    const tonicMidi = 60 + NOTES.indexOf(rootNote);
    const notes = [...MODES[modeType], 12].map((s) => midiToNote(tonicMidi + s).label);
    const now = Tone.now();
    const step = this.getAdjustedTime(0.2);
    const last = this.getAdjustedTime(0.7);
    const total = step * (notes.length - 1) + last;
    this.synth.triggerAttackRelease(midiToNote(tonicMidi - 12).label, total, now, 0.45);
    notes.forEach((n, i) => this.synth.triggerAttackRelease(n, i === notes.length - 1 ? last : step * 0.9, now + i * step));
    this.markPlayback(total);
    return total;
  }

  /** The foundations' two notes, as `item` would have them (playAcoustic). */
  async playAcousticFeedback(
    kind: Exclude<AcousticKind, 'match_pitch' | 'sing_sequence' | 'sing_tonic'>,
    item: string,
    rootNote: string,
    semis: number,
    opts: { broken?: boolean } = {},
  ): Promise<number> {
    // Held pairs shorter than the question's, so two fit in a few seconds.
    const holdSec = kind === 'beating' ? 1.8 : kind === 'consonance' ? (opts.broken ? 1.2 : 1.4) : undefined;
    const { duration } = await this.playAcoustic(kind, item, rootNote, semis, { broken: opts.broken, holdSec });
    this.markPlayback(duration);
    return duration;
  }

  /**
   * A "Stable or Unstable" question at one of its three steps (src/lib/stabilityRamp.ts):
   * 1, the home chord then a three-note tune stepping down to the note; 2, the home chord then
   * the note alone; 3, the note entering over the held home chord. Returns the notes played.
   */
  async playStabilityQuestion(rootNote: string, degree: number, minor: boolean, step: StabilityStep, clear = false): Promise<string[]> {
    await this.initialize();
    const scale = minor ? MODES.aeolian : MODES.ionian;
    const tonicMidi = 60 + NOTES.indexOf(rootNote);
    const at = (semis: number) => midiToNote(tonicMidi + semis).label;
    console.log(`🎵 Playing scale degree ${degree} in ${minor ? 'natural_minor' : 'major'}, step ${step}`);
    const now = Tone.now();
    if (step === 3) {
      // The note comes in after the chord, so it's heard as a note: 1 melts into the
      // chord's top note (or, `clear`, sounds an octave above it), 7 rubs a semitone under it.
      const enter = this.getAdjustedTime(0.4);
      const hold = this.getAdjustedTime(1.8);
      const note = at((clear ? clearPlacedSemitones : placedSemitones)(degree, scale));
      this.playTonicChordUnder(rootNote, minor, enter + hold, now);
      this.synth.triggerAttackRelease(note, hold, now + enter);
      this.markPlayback(enter + hold);
      return [note];
    }
    const chord = this.getAdjustedTime(1.1);
    const gap = this.getAdjustedTime(0.25);
    this.playTonicChordUnder(rootNote, minor, chord, now);
    const notes = (step === 1 ? tuneSemitones(degree, scale) : [placedSemitones(degree, scale)]).map(at);
    const step_ = this.getAdjustedTime(0.45);
    const last = this.getAdjustedTime(1.4);
    let t = now + chord + gap;
    notes.forEach((n, i) => {
      const dur = i === notes.length - 1 ? last : step_ * 0.9;
      this.synth.triggerAttackRelease(n, dur, t);
      t += step_;
    });
    this.markPlayback(chord + gap + step_ * (notes.length - 1) + last);
    return notes;
  }

  async playScaleDegree(
    rootNote: string,
    degree: number, // 0-6 for scale degrees 1-7
    context: 'major' | 'natural_minor' | 'major_triads' | 'minor_triads' | 'major_7ths' | 'minor_7ths',
    opts: { overTonicChord?: boolean; stabilityStep?: StabilityStep; clearOfChord?: boolean; afterHalfCadence?: boolean } = {},
  ): Promise<string[]> {
    if (opts.overTonicChord && (context === 'major' || context === 'natural_minor')) {
      return this.playStabilityQuestion(rootNote, degree + 1, context === 'natural_minor', opts.stabilityStep ?? 3, opts.clearOfChord);
    }
    if (opts.afterHalfCadence && context === 'major') return this.playNoteAfterHalfCadence(rootNote, degree + 1);
    await this.initialize();

    const octave = 4;
    const rootIndex = NOTES.indexOf(rootNote);

    // Get the scale based on context
    const scale = context === 'natural_minor' || context === 'minor_triads' || context === 'minor_7ths'
      ? MODES.aeolian // Natural minor
      : MODES.ionian; // Major

    const playedNotes: string[] = [];

    // Melodic context: play the scale degree as a single note
    if (context === 'major' || context === 'natural_minor') {
      const semitones = scale[degree];
      const noteName = this.getNoteFromSemitones(rootNote, semitones);
      const noteIndex = NOTES.indexOf(noteName);
      const currentOctave = noteIndex < rootIndex ? octave + 1 : octave;
      const note = `${noteName}${currentOctave}`;

      console.log(`🎵 Playing scale degree ${degree + 1} in ${context}:`, note);

      const now = Tone.now();
      this.synth.triggerAttackRelease(note, '1n', now);
      this.markPlayback(2); // '1n' at 120bpm ≈ 2s
      playedNotes.push(note);
    }
    // Harmonic context: play the triad or 7th chord built on that degree
    else {
      const degreeSemitones = scale[degree];
      const degreeNoteName = this.getNoteFromSemitones(rootNote, degreeSemitones);
      
      // Build chord from the degree
      let chordFormula: number[];
      if (context === 'major_triads' || context === 'minor_triads') {
        // Determine if this degree should be major or minor based on the scale
        const third = scale[(degree + 2) % 7];
        const thirdInterval = (third - degreeSemitones + 12) % 12;
        chordFormula = thirdInterval === 4 ? TRIADS.major : TRIADS.minor;
      } else {
        // 7th chords
        const third = scale[(degree + 2) % 7];
        const seventh = scale[(degree + 6) % 7];
        const thirdInterval = (third - degreeSemitones + 12) % 12;
        const seventhInterval = (seventh - degreeSemitones + 12) % 12;
        
        if (thirdInterval === 4 && seventhInterval === 11) {
          chordFormula = SEVENTH_CHORDS.major_7;
        } else if (thirdInterval === 3 && seventhInterval === 10) {
          chordFormula = SEVENTH_CHORDS.minor_7;
        } else if (thirdInterval === 4 && seventhInterval === 10) {
          chordFormula = SEVENTH_CHORDS.dominant_7;
        } else if (thirdInterval === 3 && seventhInterval === 9) {
          chordFormula = SEVENTH_CHORDS.diminished_7;
        } else {
          chordFormula = SEVENTH_CHORDS.half_diminished_7;
        }
      }
      
      // Build the chord notes
      const degreeRootIndex = NOTES.indexOf(degreeNoteName);
      const chordNotes = chordFormula.map(semitones => {
        const noteName = this.getNoteFromSemitones(degreeNoteName, semitones);
        const noteIndex = NOTES.indexOf(noteName);
        const currentOctave = noteIndex < degreeRootIndex ? octave + 1 : octave;
        return `${noteName}${currentOctave}`;
      });
      
      console.log(`🎹 Playing degree ${degree + 1} chord in ${context}:`, chordNotes);
      
      this.synth.triggerAttackRelease(chordNotes, '2n');
      playedNotes.push(...chordNotes);
    }
    
    return playedNotes;
  }

  // Drone control
  async toggleDrone(rootNote: string, enable: boolean) {
    await this.initialize();
    
    if (enable && !this.droneActive) {
      const droneNote = `${rootNote}4`; // Same octave as the scale root — tonal center
      const now = Tone.now();
      this.droneSynth?.triggerAttack(droneNote, now + 0.1); // Small delay to avoid timing conflicts
      this.droneActive = true;
      console.log(`🎶 Drone ON: ${droneNote}`);
    } else if (!enable && this.droneActive) {
      const now = Tone.now();
      this.droneSynth?.triggerRelease(now + 0.05);
      this.droneActive = false;
      console.log('🎶 Drone OFF');
    }
  }

  // Switch drone to new root note
  async switchDroneNote(newRootNote: string) {
    if (this.droneActive) {
      const now = Tone.now();
      // Release old note
      this.droneSynth?.triggerRelease(now);
      // Wait a bit then start new note
      setTimeout(() => {
        const droneNote = `${newRootNote}4`;
        this.droneSynth?.triggerAttack(droneNote, Tone.now() + 0.1);
        console.log(`🎶 Drone switched to: ${droneNote}`);
      }, 150);
    }
  }

  isDroneActive(): boolean {
    return this.droneActive;
  }

  // Playback speed control
  setPlaybackSpeed(speed: number) {
    this.playbackSpeed = Math.max(0.25, Math.min(3, speed)); // Clamp between 0.25x and 3x
    console.log(`⏱️ Playback speed: ${this.playbackSpeed}x`);
  }

  getPlaybackSpeed(): number {
    return this.playbackSpeed;
  }

  // Helper to get adjusted timing based on speed
  private getAdjustedTime(baseTime: number): number {
    return baseTime / this.playbackSpeed;
  }

  private getFeedbackSynth(): Tone.PolySynth {
    if (!this.feedbackSynth) {
      this.feedbackSynth = tapInstrument(new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.005, decay: 0.12, sustain: 0, release: 0.2 },
        volume: -10,
      }).toDestination(), 'chime');
    }
    return this.feedbackSynth;
  }

  // ---------------------------------------------------------------
  // Chord helpers shared across cadence / progression / jazz playback
  // ---------------------------------------------------------------

  // Build absolute notes (e.g. ["C4","E4","G4"]) from a root pitch class + interval formula in semitones.
  // Formula values can be negative (drop-2 voicings) or > 12 (extensions, inversions). The output is
  // sorted by ascending pitch so it plays as a coherent chord.
  private buildChordNotes(rootNote: string, formula: number[], baseOctave = 4): string[] {
    const rootIndex = NOTES.indexOf(rootNote);
    if (rootIndex === -1) throw new Error(`unknown root ${rootNote}`);
    const items = formula.map((semis) => {
      const totalSemis = rootIndex + semis;
      const pcIndex = ((totalSemis % 12) + 12) % 12;
      const octave = baseOctave + Math.floor(totalSemis / 12);
      return { absSemis: totalSemis, label: `${NOTES[pcIndex]}${octave}` };
    });
    return items.sort((a, b) => a.absSemis - b.absSemis).map((x) => x.label);
  }

  // Build a triad or 7th by scale degree in a major key. Returns chord notes ready for the synth.
  private buildDegreeChord(
    keyRoot: string,
    degree: number, // 0..6
    quality: 'maj' | 'min' | 'dim' | 'aug' | 'maj7' | 'm7' | '7' | 'm7b5' | 'dim7',
    baseOctave = 4,
  ): string[] {
    const scale = MODES.ionian;
    const idx = ((degree % 7) + 7) % 7;
    const chordRoot = this.getNoteFromSemitones(keyRoot, scale[idx]);
    let formula: number[];
    switch (quality) {
      case 'maj': formula = TRIADS.major; break;
      case 'min': formula = TRIADS.minor; break;
      case 'dim': formula = TRIADS.diminished; break;
      case 'aug': formula = TRIADS.augmented; break;
      case 'maj7': formula = SEVENTH_CHORDS.major_7; break;
      case 'm7':   formula = SEVENTH_CHORDS.minor_7; break;
      case '7':    formula = SEVENTH_CHORDS.dominant_7; break;
      case 'm7b5': formula = SEVENTH_CHORDS.half_diminished_7; break;
      case 'dim7': formula = SEVENTH_CHORDS.diminished_7; break;
    }
    return this.buildChordNotes(chordRoot, formula, baseOctave);
  }

  // Play a sequence of chord-note arrays as a steady progression.
  private async playChordSequence(chords: string[][], chordDurSec = 0.7): Promise<{ notes: string[]; duration: number }> {
    await this.initialize();
    const now = Tone.now();
    const step = this.getAdjustedTime(chordDurSec);
    chords.forEach((notes, i) => {
      this.synth.triggerAttackRelease(notes, step * 0.95, now + i * step);
    });
    const duration = chords.length * step;
    this.markPlayback(duration);
    const flat = chords.flat();
    return { notes: flat, duration };
  }

  // ---------------------------------------------------------------
  // Cadences
  // ---------------------------------------------------------------

  async playCadence(
    keyRoot: string,
    cadenceType: 'authentic' | 'plagal' | 'half' | 'deceptive',
    mode: 'major' | 'minor' = 'major',
  ): Promise<string[]> {
    await this.initialize();
    const chords = this.cadenceChords(keyRoot, cadenceType, mode);
    const { notes } = await this.playChordSequence(chords, 0.75);
    console.log(`🎼 Cadence ${cadenceType} in ${keyRoot} ${mode}`);
    return notes;
  }

  /** The four chords of a cadence, voice-led around E4 with the root in the bass. */
  private cadenceChords(
    keyRoot: string,
    cadenceType: 'authentic' | 'plagal' | 'half' | 'deceptive',
    mode: 'major' | 'minor' = 'major',
  ): string[][] {
    // Major-key cadences. (Minor-key variant uses lowercase qualities by degree.)
    const M = mode === 'major';
    const degQuality = (deg: number, override?: 'maj' | 'min' | 'dim' | 'aug'): 'maj' | 'min' | 'dim' | 'aug' => {
      if (override) return override;
      const majQ: Array<'maj'|'min'|'dim'|'aug'> = ['maj','min','min','maj','maj','min','dim'];
      const minQ: Array<'maj'|'min'|'dim'|'aug'> = ['min','dim','maj','min','min','maj','maj'];
      return (M ? majQ : minQ)[deg];
    };

    let degrees: number[];
    let qualities: Array<'maj'|'min'|'dim'|'aug'>;
    switch (cadenceType) {
      case 'authentic':
        // I (or i) → IV → V → I  (V is always major in a real authentic cadence; in minor we raise the 7th)
        degrees = [0, 3, 4, 0];
        qualities = [degQuality(0), degQuality(3), 'maj', degQuality(0)];
        break;
      case 'plagal':
        // I → V → IV → I  (the "amen" — IV→I at the end)
        degrees = [0, 4, 3, 0];
        qualities = [degQuality(0), 'maj', degQuality(3), degQuality(0)];
        break;
      case 'half':
        // I → IV → ii → V (ends on V, unresolved)
        degrees = [0, 3, 1, 4];
        qualities = [degQuality(0), degQuality(3), degQuality(1), 'maj'];
        break;
      case 'deceptive':
        // I → IV → V → vi (V "expected to resolve to I" — it lands on vi instead)
        degrees = [0, 3, 4, 5];
        qualities = [degQuality(0), degQuality(3), 'maj', degQuality(5)];
        break;
    }
    // Voiced as a pianist would: root in the bass, upper notes moving to the nearest note of
    // the next chord (src/lib/voiceLeading.ts), not every chord from octave 4.
    const plain = degrees.map((d, i) => this.buildDegreeChord(keyRoot, d, qualities[i], 4));
    const pcs = plain.map((chord) => chord.map((n) => NOTES.indexOf(n.replace(/-?\d+$/, ''))));
    return voiceLead(pcs).map((chord) => chord.map((m) => midiToNote(m).label));
  }

  // ---------------------------------------------------------------
  // Inversions
  // ---------------------------------------------------------------

  async playInversion(
    rootNote: string,
    chordType: keyof typeof TRIADS | keyof typeof SEVENTH_CHORDS,
    position: 'root' | 'first' | 'second' | 'third',
    kind: 'triad' | 'seventh' = 'triad',
  ): Promise<string[]> {
    await this.initialize();
    const formula = (kind === 'triad' ? TRIADS[chordType as keyof typeof TRIADS] : SEVENTH_CHORDS[chordType as keyof typeof SEVENTH_CHORDS]).slice();
    if (!formula) throw new Error(`unknown chord ${chordType}`);
    const idxByName: Record<typeof position, number> = { root: 0, first: 1, second: 2, third: 3 };
    const rotateBy = idxByName[position];
    if (rotateBy >= formula.length) {
      // 'third' on a triad — fallback to root
      console.warn(`inversion ${position} not valid for ${kind}; using root`);
    }
    // Rotate: move the lowest N notes up an octave so the next note is the bass.
    const rotated = formula.slice();
    for (let i = 0; i < Math.min(rotateBy, formula.length - 1); i++) {
      const first = rotated.shift()!;
      rotated.push(first + 12);
    }
    const notes = this.buildChordNotes(rootNote, rotated, 4);
    console.log(`🎹 ${chordType} ${position}-inversion from ${rootNote}:`, notes);
    this.synth.triggerAttackRelease(notes, '2n');
    this.markPlayback(2.0);
    return notes;
  }

  // ---------------------------------------------------------------
  // Progressions (table-driven)
  // ---------------------------------------------------------------

  // Each progression chord is [degree (0..6), quality, optional semitone offset of the parent key].
  // The offset lets a single progression switch key mid-sequence (modulations).
  private static PROGRESSIONS: Record<string, Array<[number, 'maj' | 'min' | 'dim' | 'aug' | 'maj7' | 'm7' | '7' | 'm7b5', number?]>> = {
    // Pop diatonic (major key)
    'I_V_vi_IV': [[0,'maj'],[4,'maj'],[5,'min'],[3,'maj']],
    'vi_IV_I_V': [[5,'min'],[3,'maj'],[0,'maj'],[4,'maj']],
    'I_vi_IV_V': [[0,'maj'],[5,'min'],[3,'maj'],[4,'maj']],
    'I_IV_V_I': [[0,'maj'],[3,'maj'],[4,'maj'],[0,'maj']],
    // Jazz cadences
    'ii_V_I_major': [[1,'m7'],[4,'7'],[0,'maj7']],
    'ii_V_i_minor': [[1,'m7b5'],[4,'7'],[0,'m7']],
    // Secondary dominants — V/X resolves to its target within the home key
    'V_of_V':  [[0,'maj'],[1,'7'],[4,'maj'],[0,'maj']], // I → V/V (II7) → V → I
    'V_of_vi': [[0,'maj'],[2,'7'],[5,'min'],[0,'maj']], // I → V/vi (III7) → vi → I
    'V_of_ii': [[0,'maj'],[5,'7'],[1,'min'],[0,'maj']], // I → V/ii (VI7) → ii → I
    'V_of_IV': [[0,'maj'],[0,'7'],[3,'maj'],[0,'maj']], // I → V/IV (I7) → IV → I
    // Modulation cues — same opening, different ending. Listener decides if the key changed.
    'stay_in_key':       [[0,'maj'],[3,'maj'],[4,'maj'],[0,'maj']],
    'modulation_to_V':   [[0,'maj'],[3,'maj'],[4,'7',  0],[0,'maj', 7]], // pivot: V of C = I of G
    'modulation_to_vi':  [[0,'maj'],[3,'maj'],[2,'7',  0],[0,'min', 9]], // III7 → vi (acts as i in new minor key)
  };

  async playProgression(keyRoot: string, progressionId: string): Promise<string[]> {
    await this.initialize();
    const def = AudioEngine.PROGRESSIONS[progressionId];
    if (!def) throw new Error(`unknown progression ${progressionId}`);
    const chords = def.map(([deg, q, keyOffsetSemis]) => {
      const keyForChord = keyOffsetSemis ? this.getNoteFromSemitones(keyRoot, keyOffsetSemis) : keyRoot;
      return this.buildDegreeChord(keyForChord, deg, q, 4);
    });
    const { notes } = await this.playChordSequence(chords, 0.7);
    console.log(`🎶 Progression ${progressionId} in ${keyRoot}`);
    return notes;
  }

  // ---------------------------------------------------------------
  // Jazz extensions / altered dominants
  // ---------------------------------------------------------------

  // Plays a major-key cadence I → target7 → I, where target7 carries the named extension.
  // Extensions: '9'/'11'/'13' on V7; alterations: '7b9', '7s9', '7s11', '7b13'.
  async playChordExtension(
    keyRoot: string,
    target: 'I' | 'IV' | 'V' | 'ii',
    extension: '9' | '11' | '13' | '7b9' | '7s9' | '7s11' | '7b13',
  ): Promise<string[]> {
    await this.initialize();
    const targetDegree: Record<'I'|'IV'|'V'|'ii', number> = { I: 0, IV: 3, V: 4, ii: 1 };
    const baseFormula: Record<'I'|'IV'|'V'|'ii', number[]> = {
      I: SEVENTH_CHORDS.major_7,
      IV: SEVENTH_CHORDS.major_7,
      V: SEVENTH_CHORDS.dominant_7,
      ii: SEVENTH_CHORDS.minor_7,
    };
    // Extension semitones above the chord root.
    const extSemis: Record<typeof extension, number> = {
      '9': 14, '11': 17, '13': 21,
      '7b9': 13, '7s9': 15, '7s11': 18, '7b13': 20,
    };
    const scale = MODES.ionian;
    const targetChordRoot = this.getNoteFromSemitones(keyRoot, scale[targetDegree[target]]);
    const targetWithExt = this.buildChordNotes(targetChordRoot, [...baseFormula[target], extSemis[extension]], 4);
    const I = this.buildDegreeChord(keyRoot, 0, 'maj', 4);
    const { notes } = await this.playChordSequence([I, targetWithExt, I], 0.9);
    console.log(`🎷 ${target}${extension} in ${keyRoot} (cadence I → ${target}${extension} → I)`);
    return notes;
  }

  // ---------------------------------------------------------------
  // Modal interchange (borrowed chords from the parallel minor)
  // ---------------------------------------------------------------

  async playBorrowedChord(
    keyRoot: string,
    chord: 'iv' | 'bIII' | 'bVI' | 'bVII' | 'bII',
  ): Promise<string[]> {
    await this.initialize();
    // Borrowed chords measured in semitones from the major tonic.
    const map: Record<typeof chord, { semis: number; quality: 'maj' | 'min' }> = {
      iv:    { semis: 5,  quality: 'min' },  // IV becomes iv
      bIII:  { semis: 3,  quality: 'maj' },  // ♭III major
      bVI:   { semis: 8,  quality: 'maj' },  // ♭VI major
      bVII:  { semis: 10, quality: 'maj' },  // ♭VII major
      bII:   { semis: 1,  quality: 'maj' },  // Neapolitan ♭II major
    };
    const { semis, quality } = map[chord];
    const borrowedRoot = this.getNoteFromSemitones(keyRoot, semis);
    const formula = quality === 'maj' ? TRIADS.major : TRIADS.minor;
    const borrowedChord = this.buildChordNotes(borrowedRoot, formula, 4);
    const I = this.buildDegreeChord(keyRoot, 0, 'maj', 4);
    const V = this.buildDegreeChord(keyRoot, 4, 'maj', 4);
    const { notes } = await this.playChordSequence([I, borrowedChord, V, I], 0.8);
    console.log(`🌗 borrowed ${chord} in ${keyRoot}`);
    return notes;
  }

  // ---------------------------------------------------------------
  // Voicings — same chord (e.g. Cmaj7), different vertical layouts
  // ---------------------------------------------------------------

  async playVoicing(
    rootNote: string,
    chordType: 'maj7' | 'm7' | '7',
    voicing: 'closed' | 'drop2' | 'quartal' | 'upper_structure',
  ): Promise<string[]> {
    await this.initialize();
    const formula =
      chordType === 'maj7' ? SEVENTH_CHORDS.major_7
      : chordType === 'm7' ? SEVENTH_CHORDS.minor_7
      : SEVENTH_CHORDS.dominant_7;

    let voiced: number[];
    switch (voicing) {
      case 'closed':
        // Standard root-position voicing in a single octave.
        voiced = formula.slice();
        break;
      case 'drop2': {
        // Take the second-from-the-top voice and move it down an octave.
        // For a 4-note chord [r, 3, 5, 7] sorted ascending, drop2 → [5-12, r, 3, 7]
        const [a, b, c, d] = formula;
        voiced = [c - 12, a, b, d];
        break;
      }
      case 'quartal':
        // Stack of 4ths from the chord root: r, 4, 7, 10 (semitone offsets — perfect 4ths).
        // Maps to a "So What" / quartal voicing flavor for any chord type.
        voiced = [0, 5, 10, 15];
        break;
      case 'upper_structure':
        // Bass + a triad whose notes form the 9/3/13 (or appropriate upper extensions).
        // For maj7: bass + D-major-triad-equivalent above (root, +14, +18, +21) → root + 9 + #11 + 13.
        // For 7:   bass + Db-major-triad above   (root, +13, +17, +20) → root + b9 + 11 + b13 (alt sound).
        // For m7:  bass + Eb-major-triad above   (root, +15, +19, +22) → root + #9-equivalent (m9 voicing).
        voiced = chordType === '7'   ? [0, 13, 17, 20]
              : chordType === 'm7'  ? [0, 15, 19, 22]
              :                       [0, 14, 18, 21];
        break;
    }
    const notes = this.buildChordNotes(rootNote, voiced, 4);
    console.log(`🎺 ${chordType} ${voicing} from ${rootNote}:`, notes);
    this.synth.triggerAttackRelease(notes, '2n');
    this.markPlayback(2.0);
    return notes;
  }

  // ---------------------------------------------------------------
  // Rhythm playback (Batch 4)
  // ---------------------------------------------------------------

  /**
   * When a sound scheduled at audio-clock time `t` reaches the speakers, on the page's clock
   * (performance.now()), for grading taps against what the learner hears. Tone schedules
   * "now" a lookahead (0.1 s) after the audio clock, and the device adds its output latency.
   */
  private heardAtMs(t: number): number {
    const raw = Tone.getContext().rawContext as AudioContext;
    const latency = (raw.outputLatency || raw.baseLatency || 0) * 1000;
    return performance.now() + (t - raw.currentTime) * 1000 + latency;
  }

  private getPercSynth(accent = false): Tone.MembraneSynth {
    if (accent) {
      if (!this.percAccentSynth) {
        this.percAccentSynth = tapInstrument(new Tone.MembraneSynth({
          pitchDecay: 0.04,
          octaves: 5,
          envelope: { attack: 0.001, decay: 0.18, sustain: 0, release: 0.08 },
          volume: -2,
        }).toDestination(), 'drum (accent)');
      }
      return this.percAccentSynth;
    }
    if (!this.percSynth) {
      this.percSynth = tapInstrument(new Tone.MembraneSynth({
        pitchDecay: 0.05,
        octaves: 4,
        envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.08 },
        volume: -8,
      }).toDestination(), 'drum');
    }
    return this.percSynth;
  }

  /**
   * Play a list of rhythmic onsets (fractional beat positions, e.g. [0, 0.5, 1, 1.5]).
   * Returns the absolute end-of-pattern duration plus performance.now() onset times so
   * a grader can compare user taps against them in the same time base.
   */
  async playRhythmOnsets(
    beats: number[],
    bpm = 100,
    accentBeats: number[] = [],
  ): Promise<{ duration: number; onsetTimesMs: number[]; bpm: number }> {
    await this.initialize();
    const beatSec = 60 / bpm;
    const now = Tone.now();
    // These synths are monophonic and throw if a note lands before one already scheduled,
    // as it does when Replay is pressed mid-pattern. Drop the old pattern and start clean.
    if (now < this.percBusyUntil) {
      this.percSynth?.dispose();
      this.percAccentSynth?.dispose();
      this.percSynth = null;
      this.percAccentSynth = null;
    }
    const synth = this.getPercSynth(false);
    const accentSynth = this.getPercSynth(true);
    // When `now` is heard, on the page's clock, so taps can be graded against what was heard.
    const startMs = this.heardAtMs(now);
    const accentSet = new Set(accentBeats);

    const onsetTimesMs: number[] = [];
    // Each synth needs strictly increasing times, so never pass it two hits at once or out of order.
    const hits = [...new Set(beats)].sort((a, b) => a - b);
    hits.forEach((b) => {
      const t = now + b * beatSec;
      const isAccent = accentSet.has(b);
      const which = isAccent ? accentSynth : synth;
      which.triggerAttackRelease(isAccent ? 'C3' : 'C2', '32n', t);
      onsetTimesMs.push(startMs + b * beatSec * 1000);
    });

    const lastBeat = Math.max(0, ...beats);
    const duration = (lastBeat + 0.5) * beatSec; // tail
    this.percBusyUntil = now + lastBeat * beatSec + 0.5; // last hit plus its release
    this.markPlayback(duration);    return { duration, onsetTimesMs, bpm };
  }

  /**
   * Play a steady metronome in the given meter for two bars. Beat 1 of each bar is accented.
   * 6/8 is grouped as two dotted-quarter beats (accent on 1 and 4) at the same beat unit.
   */
  async playMeterPattern(meter: '2/4' | '3/4' | '4/4' | '6/8' | '5/4', bpm = 100, bars = 2): Promise<{ duration: number }> {
    await this.initialize();
    const beatsPerBar: Record<typeof meter, number> = { '2/4': 2, '3/4': 3, '4/4': 4, '6/8': 6, '5/4': 5 };
    const accentEvery: Record<typeof meter, number[]> = {
      '2/4': [0],
      '3/4': [0],
      '4/4': [0, 2], // strong on 1, secondary on 3
      '6/8': [0, 3], // grouped 3+3
      '5/4': [0, 2], // grouped 3+2 — accent on 1 and 4 of 5? Use [0, 2] (3+2)
    };
    const total = beatsPerBar[meter] * bars;
    const beats: number[] = [];
    const accents: number[] = [];
    for (let bar = 0; bar < bars; bar++) {
      for (let b = 0; b < beatsPerBar[meter]; b++) {
        const pos = bar * beatsPerBar[meter] + b;
        beats.push(pos);
        if (accentEvery[meter].includes(b)) accents.push(pos);
      }
    }
    void total;
    const { duration } = await this.playRhythmOnsets(beats, bpm, accents);
    return { duration };
  }

  /**
   * Play a 1-bar pattern that exemplifies the named subdivision. 4/4, 100 bpm by default.
   *  - eighths: 8 evenly spaced ticks per bar (every 0.5 beat)
   *  - sixteenths: 16 evenly spaced (every 0.25 beat)
   *  - triplets: 12 evenly spaced (every 1/3 beat)
   *  - dotted: dotted-eighth + sixteenth pattern repeated 4 times (0, 0.75, 1, 1.75, 2, 2.75, 3, 3.75)
   * Beat 0 is accented to make the meter clear.
   */
  async playSubdivisionPattern(
    kind: 'eighths' | 'sixteenths' | 'triplets' | 'dotted',
    bpm = 100,
  ): Promise<{ duration: number }> {
    await this.initialize();
    let beats: number[];
    switch (kind) {
      case 'eighths':
        beats = Array.from({ length: 8 }, (_, i) => i * 0.5);
        break;
      case 'sixteenths':
        beats = Array.from({ length: 16 }, (_, i) => i * 0.25);
        break;
      case 'triplets':
        beats = Array.from({ length: 12 }, (_, i) => i / 3);
        break;
      case 'dotted':
        beats = [];
        for (let beat = 0; beat < 4; beat++) {
          beats.push(beat);
          beats.push(beat + 0.75);
        }
        break;
    }
    // Accent the downbeat so the listener locks the bar.
    const { duration } = await this.playRhythmOnsets(beats, bpm, [0]);
    return { duration };
  }

  /**
   * The Rhythm path's player. Clicks count in for `countIn` beats, then the rhythm plays
   * (unless `hits` is false, when the learner is the one playing it). With `metronome`,
   * the clicks carry on through the bar. Onsets are in beats from the end of the count-in.
   * Returns performance.now() times for the bar's beat 0 and for each onset, so taps can
   * be graded against what was scheduled.
   */
  async playRhythmBar(opts: {
    onsets: number[];
    bpm: number;
    countIn: number;
    bars?: number;
    beatsPerBar: number;
    hits?: boolean;
    metronome?: boolean;
  }): Promise<{ startMs: number; onsetTimesMs: number[]; duration: number }> {
    await this.initialize();
    const { onsets, bpm, countIn, beatsPerBar, hits = true, metronome = false } = opts;
    const beatSec = 60 / bpm;
    const lead = 0.12; // schedule a moment ahead so the first click isn't clipped
    const now = Tone.now() + lead;
    const nowMs = this.heardAtMs(now);
    // Fresh synths each time: they're monophonic, and a replay mid-pattern would otherwise
    // schedule a note before one already queued.
    const click = tapInstrument(new Tone.Synth({ oscillator: { type: 'square' }, envelope: { attack: 0.001, decay: 0.03, sustain: 0, release: 0.02 }, volume: -20 }).toDestination(), 'click');
    const hit = tapInstrument(new Tone.MembraneSynth({ pitchDecay: 0.03, octaves: 3, envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.06 }, volume: -4 }).toDestination(), 'drum');
    const bars = opts.bars ?? 1;
    const barBeats = beatsPerBar * bars;
    const clickBeats: number[] = [];
    for (let b = 0; b < countIn; b++) clickBeats.push(b);
    if (metronome) for (let b = 0; b < barBeats; b++) clickBeats.push(countIn + b);
    clickBeats.forEach((b) => {
      const accent = (b - countIn) % beatsPerBar === 0 || b === 0;
      click.triggerAttackRelease(accent ? 'C6' : 'G5', 0.03, now + b * beatSec);
    });
    const unique = [...new Set(onsets)].sort((a, b) => a - b);
    if (hits) unique.forEach((o) => hit.triggerAttackRelease('A2', '32n', now + (countIn + o) * beatSec));
    const duration = lead + (countIn + Math.max(barBeats, (unique[unique.length - 1] ?? 0) + 1)) * beatSec;
    window.setTimeout(() => {
      click.dispose();
      hit.dispose();
    }, duration * 1000 + 600);
    this.markPlayback(duration);
    // The clicks run back to back from the first beat: the count-in, then the bar's when the
    // metronome is on.
    if (clickBeats.length) {
      const run: ClickRun = { firstClickMs: nowMs, bpm, clicks: clickBeats.length };
      this.clickListeners.forEach((l) => l(run));
    }
    const startMs = nowMs + countIn * beatSec * 1000;
    return { startMs, onsetTimesMs: unique.map((o) => startMs + o * beatSec * 1000), duration };
  }

  /**
   * A same-or-different rhythm question: a bar of count-in clicks, pattern A, a bar of
   * clicks alone, then pattern B, with a quiet click on every beat throughout. The steady
   * beat gives each hit something to be early or late against, and the empty bar keeps
   * the two patterns from running together.
   */
  async playSameDiffPair(a: number[], b: number[], bpm = 100, bOffset = 8) {
    return this.playRhythmBar({
      onsets: [...a, ...b.map((o) => o + bOffset)],
      bpm,
      countIn: 4,
      bars: (bOffset + 4) / 4,
      beatsPerBar: 4,
      metronome: true,
    });
  }

  async playCorrectChime() {
    await this.initialize();
    const synth = this.getFeedbackSynth();
    const now = Tone.now();
    // Short major triad arpeggio: C5 -> E5 -> G5
    synth.triggerAttackRelease('C5', 0.12, now);
    synth.triggerAttackRelease('E5', 0.12, now + 0.08);
    synth.triggerAttackRelease('G5', 0.22, now + 0.16);
  }

  async playIncorrectBuzz() {
    await this.initialize();
    const synth = this.getFeedbackSynth();
    const now = Tone.now();
    // Descending tritone — dissonant, short, dampened
    synth.triggerAttackRelease('B3', 0.18, now);
    synth.triggerAttackRelease('F3', 0.26, now + 0.08);
  }
}

export const audioEngine = new AudioEngine();
