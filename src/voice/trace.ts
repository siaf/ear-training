// What the microphone heard, as a line of pitches over time, and the measurements the voice
// studio takes from it. Pure: no audio, no screen, so every number here has a unit test.
//
// Pitches are MIDI numbers with fractions (60 = middle C, 60.5 = 50 cents above it), which
// makes "how far off" a subtraction. Times are milliseconds on whatever clock the caller uses.

export interface TracePoint {
  t: number;
  /** null while nothing is sung (silence, or the app's own note is sounding). */
  midi: number | null;
  /**
   * The middle of the voice at this moment, with vibrato averaged out (see createCentre).
   * Set by whoever draws the line, so its colour doesn't flicker as vibrato crosses a band.
   */
  mid?: number | null;
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const hzToMidi = (hz: number): number => 69 + 12 * Math.log2(hz / 440);
export const midiToHz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

export function midiName(midi: number, withOctave = true): string {
  const m = Math.round(midi);
  const name = NAMES[((m % 12) + 12) % 12];
  return withOctave ? `${name}${Math.floor(m / 12) - 1}` : name;
}

/** The same note moved by whole octaves to sit as near `target` as it can (within a tritone). */
export function foldToward(midi: number, target: number): number {
  let d = (((midi - target) % 12) + 12) % 12;
  if (d > 6) d -= 12;
  return target + d;
}

/**
 * A sung note as it's compared with the note asked for. Exercises are pitched inside the
 * learner's own range, so a note within a major sixth is taken where it was sung: someone
 * who stays put when the tune jumps a fifth is "7 semitones low", not "5 high". Further
 * out it's read as the note in another octave, which is how a voice in a different
 * register, or a detector an octave out, shows up.
 */
export function nearTo(midi: number, target: number): number {
  return Math.abs(midi - target) <= 9.5 ? midi : foldToward(midi, target);
}

export function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Frames further apart than this aren't joined (a paused tab, a muted stretch). */
const MAX_STEP_MS = 80;
/** A detector can read a note an octave out for a few frames; longer than this is a real leap. */
const OCTAVE_FRAMES = 8;
const FORGET_AFTER_MS = 180;

/**
 * Cleans the detector's raw readings into a drawable line: a three-frame median takes out
 * single-frame spikes, and a reading exactly an octave from the note so far is pulled back
 * unless it lasts (the detector's commonest mistake on a voice).
 */
export function createSmoother() {
  let recent: number[] = [];
  let lastVoicedAt = -Infinity;
  let octaveRun = 0;
  return {
    push(hz: number | null, t: number): number | null {
      if (hz === null || !(hz > 0) || !Number.isFinite(hz)) {
        if (t - lastVoicedAt > FORGET_AFTER_MS) { recent = []; octaveRun = 0; }
        return null;
      }
      let m = hzToMidi(hz);
      if (recent.length >= 3) {
        const d = m - (median(recent) as number);
        const octaveOut = Math.abs(Math.abs(d) - 12) <= 1.2;
        if (octaveOut && octaveRun < OCTAVE_FRAMES) {
          octaveRun += 1;
          m -= Math.sign(d) * 12;
        } else if (octaveOut) {
          recent = [];
          octaveRun = 0;
        } else {
          octaveRun = 0;
        }
      }
      lastVoicedAt = t;
      recent.push(m);
      if (recent.length > 5) recent.shift();
      return median(recent.slice(-3));
    },
  };
}

/** A little longer than one turn of a slow vibrato. */
const CENTRE_WINDOW_MS = 220;
/** A move this big is a new note, not vibrato: start again from it. */
const CENTRE_RESTART = 1.5;

/**
 * The middle of a voice: its pitch averaged over the last fifth of a second, which is
 * about one turn of vibrato. A trained singer's note swings 30 to 80 cents either side of
 * where it sits, five or six times a second, and that swing is not being out of tune or
 * unsteady. Whether a voice is "in the band", and how much it wanders, are judged on this
 * middle. Where it starts and where it settles are judged on the raw line.
 */
export function createCentre(windowMs = CENTRE_WINDOW_MS) {
  let recent: Array<{ t: number; midi: number }> = [];
  let sum = 0;
  return {
    push(midi: number | null, t: number): number | null {
      if (midi === null) {
        if (recent.length && t - recent[recent.length - 1].t > 150) { recent = []; sum = 0; }
        return null;
      }
      if (recent.length && Math.abs(midi - sum / recent.length) > CENTRE_RESTART) { recent = []; sum = 0; }
      recent.push({ t, midi });
      sum += midi;
      while (recent.length > 1 && t - recent[0].t > windowMs) sum -= (recent.shift() as { midi: number }).midi;
      return sum / recent.length;
    },
  };
}

/** A pitch line with each point replaced by the voice's middle at that moment. */
export function centred(points: TracePoint[]): TracePoint[] {
  const centre = createCentre();
  return points.map((p) => ({ t: p.t, midi: centre.push(p.midi, p.t) }));
}

interface Sung { t: number; cents: number }

function sungCents(points: TracePoint[], target: number, fold: boolean): Sung[] {
  const out: Sung[] = [];
  for (const p of points) {
    if (p.midi === null) continue;
    out.push({ t: p.t, cents: ((fold ? nearTo(p.midi, target) : p.midi) - target) * 100 });
  }
  return out;
}

/** Time actually sung: the gaps between frames, ignoring pauses. */
export function voicedMs(points: TracePoint[]): number {
  let ms = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i].midi === null || points[i - 1].midi === null) continue;
    ms += Math.min(MAX_STEP_MS, points[i].t - points[i - 1].t);
  }
  return ms;
}

/** When the first real sound starts: voicing that lasts, not a click or a breath. */
export function firstVoiceAt(points: TracePoint[], minMs = 150): number | null {
  let start: number | null = null;
  let last = 0;
  for (const p of points) {
    if (p.midi === null) {
      if (start !== null && p.t - last > MAX_STEP_MS) start = null;
      continue;
    }
    if (start === null) start = p.t;
    last = p.t;
    if (p.t - start >= minMs) return start;
  }
  return null;
}

export interface HoldStats {
  /** Milliseconds of singing heard. */
  voicedMs: number;
  /** Cents from the note where the voice first landed (its first quarter second). + is sharp. */
  onsetCents: number | null;
  /** Cents from the note where the voice ended up (its last 1.2 seconds). */
  settledCents: number | null;
  /** From the first sound to being inside the lane and staying there. Null if it never got in. */
  lockMs: number | null;
  /** Share of the singing that was inside the lane, 0–1. */
  inLaneShare: number;
  /** Slow movement over the hold: cents per second, + rising. Needs 1.5 s of singing. */
  driftCentsPerSec: number | null;
  /** Shake around that slow movement, in cents (standard deviation). */
  wobbleCents: number | null;
}

// The start of a note is its first sixth of a second. Any longer and a scoop (starting
// under the note and sliding up over a quarter second) reads as a clean start.
const ONSET_SKIP_MS = 30;
const ONSET_WINDOW_MS = 170;
const SETTLE_AFTER_MS = 400;
const SETTLED_WINDOW_MS = 1200;
const LOCK_STAY_MS = 200;

/**
 * Measures one sung note against the note asked for. With `fold` (the default) a note more
 * than a fifth away is read as the note in another octave (see nearTo).
 */
export function analyzeHold(points: TracePoint[], target: number, laneCents: number, opts: { fold?: boolean } = {}): HoldStats {
  const sung = sungCents(points, target, opts.fold ?? true);
  // Vibrato averaged out: for "in the band" and for how much the note wanders.
  const middle = sungCents(centred(points), target, opts.fold ?? true);
  const start = firstVoiceAt(points);
  const stats: HoldStats = {
    voicedMs: voicedMs(points),
    onsetCents: null,
    settledCents: null,
    lockMs: null,
    inLaneShare: 0,
    driftCentsPerSec: null,
    wobbleCents: null,
  };
  if (start === null || sung.length === 0) return stats;

  const from = sung.filter((s) => s.t >= start);
  stats.onsetCents = median(from.filter((s) => s.t >= start + ONSET_SKIP_MS && s.t <= start + ONSET_WINDOW_MS).map((s) => s.cents));

  let settled = from.filter((s) => s.t >= start + SETTLE_AFTER_MS);
  if (settled.length < 5) settled = from.slice(Math.floor(from.length / 2));
  // Where the voice ended up: its last second or so. Someone hunting for a note may spend
  // seconds on the way there, and that journey is not where they settled.
  const lastT = settled[settled.length - 1].t;
  stats.settledCents = median(settled.filter((s) => s.t >= lastT - SETTLED_WINDOW_MS).map((s) => s.cents));

  const mid = middle.filter((s) => s.t >= start);
  stats.inLaneShare = mid.length ? mid.filter((s) => Math.abs(s.cents) <= laneCents).length / mid.length : 0;

  // In the lane, and still there LOCK_STAY_MS later.
  let runStart: number | null = null;
  for (const s of mid) {
    if (Math.abs(s.cents) > laneCents) { runStart = null; continue; }
    if (runStart === null) runStart = s.t;
    if (s.t - runStart >= LOCK_STAY_MS) { stats.lockMs = runStart - start; break; }
  }

  settled = mid.filter((s) => s.t >= start + SETTLE_AFTER_MS);
  if (settled.length >= 8) {
    const span = (settled[settled.length - 1].t - settled[0].t) / 1000;
    const meanT = settled.reduce((n, s) => n + s.t, 0) / settled.length / 1000;
    const meanC = settled.reduce((n, s) => n + s.cents, 0) / settled.length;
    let slope = 0;
    if (span >= 1.5) {
      let num = 0;
      let den = 0;
      for (const s of settled) {
        num += (s.t / 1000 - meanT) * (s.cents - meanC);
        den += (s.t / 1000 - meanT) ** 2;
      }
      slope = den > 0 ? num / den : 0;
      stats.driftCentsPerSec = slope;
    }
    const residuals = settled.map((s) => s.cents - meanC - slope * (s.t / 1000 - meanT));
    stats.wobbleCents = Math.sqrt(residuals.reduce((n, r) => n + r * r, 0) / residuals.length);
  }
  return stats;
}

export interface NoteWindow { midi: number; startMs: number; endMs: number }

export interface NoteResult {
  /** Cents from the note, or null if nothing was sung in its time. */
  cents: number | null;
  hit: boolean;
  /** Too short to judge fairly (a passing note): left out of the score. */
  graded: boolean;
}

/** Sound takes a moment to leave the mouth, reach the mic and be measured. */
const LATENCY_MS = 120;
/** Singers come in late more often than early; a late note is still the right pitch. */
const LATE_SHIFTS_MS = [0, 150, 300];
export const MIN_GRADED_MS = 300;

/**
 * Grades a phrase sung in time: for each note, the pitch held through its time (skipping
 * the first quarter, where the voice is still moving from the note before).
 */
export function analyzeNotes(points: TracePoint[], notes: NoteWindow[], laneCents: number): NoteResult[] {
  const gradeAt = (shift: number): NoteResult[] =>
    notes.map((note) => {
      const dur = note.endMs - note.startMs;
      const from = note.startMs + LATENCY_MS + shift + dur * 0.25;
      const to = note.endMs + LATENCY_MS + shift;
      const cents: number[] = [];
      for (const p of points) {
        if (p.midi === null || p.t < from || p.t > to) continue;
        cents.push((nearTo(p.midi, note.midi) - note.midi) * 100);
      }
      // Enough frames to be a sung note rather than a slide through it.
      const c = cents.length >= 4 ? (median(cents) as number) : null;
      return { cents: c, hit: c !== null && Math.abs(c) <= laneCents, graded: dur >= MIN_GRADED_MS };
    });
  // One lateness for the whole line, whichever suits the singer best. (Per note would let
  // a wrong note borrow the right pitch of the note after it.)
  let best: NoteResult[] = [];
  let bestScore = -Infinity;
  for (const shift of LATE_SHIFTS_MS) {
    const graded = gradeAt(shift);
    const counted = graded.filter((n) => n.graded);
    const off = counted.reduce((sum, n) => sum + Math.min(300, Math.abs(n.cents ?? 300)), 0);
    const score = counted.filter((n) => n.hit).length * 1000 - off;
    if (score > bestScore) { best = graded; bestScore = score; }
  }
  return best;
}

/**
 * How much of a moving line the voice followed: the share of the line's time spent within
 * `bandSemis` of it. Octaves are not folded: a slide is about going where the line goes.
 */
export function followShare(points: TracePoint[], curve: (t: number) => number | null, bandSemis: number): number {
  let on = 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const want = curve(points[i].t);
    if (want === null) continue;
    const dt = Math.min(MAX_STEP_MS, points[i].t - points[i - 1].t);
    total += dt;
    const m = points[i].midi;
    if (m !== null && Math.abs(m - want) <= bandSemis) on += dt;
  }
  return total > 0 ? on / total : 0;
}

/**
 * The lowest and highest pitch a voice stayed around, from a slide: the lowest and highest
 * median of any stretch of `windowMs`. A single squeak or a growl the detector misreads
 * doesn't last that long, so it can't set the range.
 */
export function sustainedRange(points: TracePoint[], windowMs = 300): { low: number; high: number } | null {
  let low = Infinity;
  let high = -Infinity;
  let run: TracePoint[] = [];
  const close = () => {
    for (let i = 0; i < run.length; i++) {
      const window: number[] = [];
      for (let j = i; j < run.length && run[j].t - run[i].t <= windowMs; j++) window.push(run[j].midi as number);
      const last = run[i + window.length - 1];
      if (last.t - run[i].t < windowMs * 0.8) break;
      const m = median(window) as number;
      if (m < low) low = m;
      if (m > high) high = m;
    }
    run = [];
  };
  for (const p of points) {
    if (p.midi === null || (run.length && p.t - run[run.length - 1].t > MAX_STEP_MS)) close();
    if (p.midi !== null) run.push(p);
  }
  close();
  return Number.isFinite(low) ? { low, high } : null;
}

/** For tests and previews: a steady stream of frames singing these pitches in turn. */
export function sing(segments: Array<{ midi: number | null; ms: number; toMidi?: number }>, startT = 0, stepMs = 16): TracePoint[] {
  const out: TracePoint[] = [];
  let t = startT;
  for (const seg of segments) {
    const end = t + seg.ms;
    const from = t;
    for (; t < end; t += stepMs) {
      const midi = seg.midi === null ? null : seg.toMidi === undefined ? seg.midi : seg.midi + ((seg.toMidi - seg.midi) * (t - from)) / seg.ms;
      out.push({ t, midi });
    }
  }
  return out;
}
