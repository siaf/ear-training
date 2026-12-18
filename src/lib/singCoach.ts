import { hzToMidi, noteNameToMidi } from './pitchDetect';

/**
 * Coaching for singing questions, kept apart from the screens so it can be tested.
 *
 * Why it exists: in late November 2026, people who left Match the Pitch were heard fine but
 * sang 2–3 semitones from the note, and the screen only said "way off". Voice teachers
 * start pitch matching from the learner's own note and widen from there, say how far off
 * someone is rather than right or wrong, and ask for more accuracy as it comes.
 */

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToNoteName(midi: number): string {
  return `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

/** Lowest and highest notes a hum can set as home: E2 to E5, so a bad reading can't ask for a squeak. */
const HOME_MIN = 40;
const HOME_MAX = 76;

/** The voice check's hum as a note name (nearest semitone), kept within singable bounds. */
export function humToNote(hz: number): string {
  const midi = Math.min(HOME_MAX, Math.max(HOME_MIN, hzToMidi(hz).midi));
  return midiToNoteName(midi);
}

/**
 * Match the Pitch's questions, as semitones from the learner's home note: the home note
 * itself, then close neighbours, then the whole span they can sing. People hum near the
 * bottom of their voice, so the span reaches further up than down.
 */
export function targetWindow(questionIndex: number): [number, number] {
  if (questionIndex <= 0) return [0, 0];
  if (questionIndex <= 2) return [-2, 2];
  if (questionIndex <= 5) return [-2, 4];
  return [-2, 7];
}

/**
 * The note to ask for. `home` is the hummed note, or the voice range's own when the learner
 * skipped the check. Never the same note twice in a row after the first question.
 */
export function matchPitchTarget(home: string, questionIndex: number, previous: string | null, rand = Math.random): string {
  const [lo, hi] = targetWindow(questionIndex);
  const homeMidi = noteNameToMidi(home);
  const choices: number[] = [];
  for (let s = lo; s <= hi; s++) {
    const name = midiToNoteName(homeMidi + s);
    if (name !== previous || lo === hi) choices.push(homeMidi + s);
  }
  return midiToNoteName(choices[Math.floor(rand() * choices.length) % choices.length]);
}

/** How far a sung note was from the one asked for, in words. Positive cents = high. */
export function describeCents(cents: number): string {
  const abs = Math.abs(cents);
  const way = cents > 0 ? 'high' : 'low';
  if (abs < 10) return 'right on the note';
  if (abs < 30) return `a touch ${way}`;
  if (abs < 70) return `a little ${way}`;
  if (abs < 150) return `about a semitone ${way}`;
  return `about ${Math.round(abs / 100)} semitones ${way}`;
}

/** The line under the circle while they sing. */
export function liveHint(cents: number, tolerance: number): string {
  if (Math.abs(cents) <= tolerance) return 'in tune — hold it';
  return `${describeCents(cents)} — slide ${cents > 0 ? 'down' : 'up'}`;
}

/** What one singing question came to, for the result line and the ladder below. */
export interface SingResult {
  matched: boolean;
  /** Median cents from the note while they held it (matched) or while they sang (not). Null if never heard. */
  cents: number | null;
}

/** The result line after a singing question. */
export function resultLine(r: SingResult): string {
  if (r.cents === null) return r.matched ? 'in tune' : 'we didn’t hear you sing';
  if (r.matched) {
    const abs = Math.abs(Math.round(r.cents));
    return abs < 10 ? 'in tune — right on the note' : `in tune — ${abs}¢ ${r.cents > 0 ? 'sharp' : 'flat'}`;
  }
  return `you were ${describeCents(r.cents)}`;
}

/**
 * Each learner's own allowance, in cents either side of the note. New singers get a whole
 * semitone; it narrows after close matches until the lesson's own allowance (50–55¢) takes
 * over. Three skips in a row widen it one step, so nobody gets stuck.
 */
export const LADDER_CENTS = [100, 80, 65];
/** Where the ladder hands over to the lessons. */
const LESSON_STANDARD = 50;
const CLOSE_TO_STEP = 3;
const SKIPS_TO_EASE = 3;

export interface SingLadder {
  /** Index into LADDER_CENTS; at LADDER_CENTS.length the lessons' own allowance applies. */
  step: number;
  /** Matches at this step that were already within the next step's allowance. */
  close: number;
  /** Questions in a row left without a match. */
  misses: number;
}

export const NEW_LADDER: SingLadder = { step: 0, close: 0, misses: 0 };

/** This learner's allowance, or null once they're on the lessons' own. */
export function ladderCents(ladder: SingLadder | undefined): number | null {
  const step = (ladder ?? NEW_LADDER).step;
  return step < LADDER_CENTS.length ? LADDER_CENTS[step] : null;
}

export type LadderChange = { to: number | null; tighter: boolean } | null;

/** The ladder after one question, and whether the allowance changed. */
export function climbLadder(ladder: SingLadder | undefined, r: SingResult): { ladder: SingLadder; change: LadderChange } {
  const l = { ...(ladder ?? NEW_LADDER) };
  if (r.matched) {
    l.misses = 0;
    if (l.step >= LADDER_CENTS.length) return { ladder: l, change: null };
    const next = LADDER_CENTS[l.step + 1] ?? LESSON_STANDARD;
    if (r.cents !== null && Math.abs(r.cents) <= next) l.close += 1;
    if (l.close >= CLOSE_TO_STEP) {
      l.step += 1;
      l.close = 0;
      return { ladder: l, change: { to: ladderCents(l), tighter: true } };
    }
    return { ladder: l, change: null };
  }
  l.misses += 1;
  if (l.misses >= SKIPS_TO_EASE && l.step > 0) {
    l.step = Math.min(l.step, LADDER_CENTS.length) - 1;
    l.close = 0;
    l.misses = 0;
    return { ladder: l, change: { to: ladderCents(l), tighter: false } };
  }
  return { ladder: l, change: null };
}

/** The line that tells the learner the allowance moved. */
export function ladderLine(change: LadderChange): string | null {
  if (!change) return null;
  if (!change.tighter) return `We’ve widened it to within ${change.to}¢ for now.`;
  return change.to === null
    ? 'You’re matching closely now — from here, in tune means within half a semitone.'
    : `Closer now — in tune means within ${change.to}¢ from here.`;
}

export function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * A sung tune that timed out on some notes, as the answer the lesson records: which notes
 * were hit, in order ("__sung__:110111111"). Kept apart from "__skip__" (the skip button), so
 * a question trace says "sang 8 of 9 notes, missed note 3" rather than "Skip".
 */
export function sungAnswer(hits: boolean[]): string {
  return `__sung__:${hits.map((h) => (h ? '1' : '0')).join('')}`;
}

/** What a `sungAnswer` says in words, or null for any other answer. */
export function sungAnswerLabel(answer: string): string | null {
  const m = /^__sung__:([01]+)$/.exec(answer);
  if (!m) return null;
  const hits = [...m[1]].map((c) => c === '1');
  const missed = hits.flatMap((h, i) => (h ? [] : [i + 1]));
  const list = missed.length === 1 ? `${missed[0]}` : `${missed.slice(0, -1).join(', ')} and ${missed[missed.length - 1]}`;
  return `Sang ${hits.length - missed.length} of ${hits.length} notes, missed note${missed.length === 1 ? '' : 's'} ${list}`;
}

/**
 * How long the pitch detector may lose a voice that was in tune before a held note starts
 * again. Voices drop out of detection for a frame or a few (breath, a consonant, a quiet
 * moment, a phone's noise suppression); until 2026-12-18 one such frame restarted the hold,
 * so a learner could sit in tune for most of a minute and never match (up to 312 dropouts in
 * one question). Singing off the note still restarts it at once.
 */
export const DROPOUT_GRACE_MS = 250;

/**
 * Whether a held note carries on through this detector frame. `cents` is the frame's distance
 * from the note (null when no pitch was found), `lastInTuneAt` the last frame that was in tune.
 */
export function holdCarriesOn(
  cents: number | null,
  toleranceCents: number,
  holding: boolean,
  lastInTuneAt: number | null,
  now: number,
): boolean {
  if (cents !== null) return Math.abs(cents) <= toleranceCents;
  return holding && lastInTuneAt !== null && now - lastInTuneAt <= DROPOUT_GRACE_MS;
}

/**
 * The home note a singing lesson builds on: the hum from the voice check, folded into the
 * octave a hum can really be in. Hums sit near the bottom of a voice; one heard above A4 is
 * almost always the detector catching an overtone, and asked for targets up to B5 (Dec 2026).
 */
export const HUM_TOP = 69; // A4
export function singableHome(note: string): string {
  let midi = noteNameToMidi(note);
  while (midi > HUM_TOP) midi -= 12;
  while (midi < HOME_MIN) midi += 12;
  return midiToNoteName(midi);
}

/**
 * Where notes to be sung back are played: A2 to E5. Every singing lesson accepts any octave,
 * so a note is played where a laptop or phone speaker carries it, and sung where the voice is.
 * Tunes once played from F#2 (92 Hz), two octaves under the key's scale; learners missed them.
 */
export const PLAY_LOW = 45; // A2
export const PLAY_HIGH = 76; // E5

/** The notes moved by whole octaves into PLAY_LOW..PLAY_HIGH, as far as their span allows. */
export function audibleNotes(notes: string[]): string[] {
  const midis = notes.map(noteNameToMidi);
  let shift = 0;
  while (Math.min(...midis) + shift < PLAY_LOW) shift += 12;
  while (Math.max(...midis) + shift > PLAY_HIGH && Math.min(...midis) + shift - 12 >= PLAY_LOW) shift -= 12;
  return midis.map((m) => midiToNoteName(m + shift));
}

/**
 * A sung tune in the singer's octave: of the octaves the tune can be built in (`realize(octave)`
 * gives its notes), the one whose middle is nearest a few semitones above their home note, then
 * kept audible. It used to come from the coarse voice range, and dropped an octave in keys F# to
 * B, so a "lower" voice got tunes on F#2–B2 whatever it had hummed.
 */
export function tuneForSinger(realize: (octave: number) => string[], home: string): string[] {
  const centre = noteNameToMidi(singableHome(home)) + 4;
  let best: string[] = realize(4);
  let bestDistance = Infinity;
  for (let octave = 1; octave <= 5; octave++) {
    const notes = realize(octave);
    const midis = notes.map(noteNameToMidi);
    const middle = (Math.min(...midis) + Math.max(...midis)) / 2;
    const distance = Math.abs(middle - centre);
    if (distance < bestDistance) { best = notes; bestDistance = distance; }
  }
  return audibleNotes(best);
}

/**
 * Find Home's home note: near the learner's hum (2 below to 5 above, where a voice is easy),
 * a different key from the last question's. It came from the coarse voice range's list until
 * 2026-12-18, so it ignored the voice check.
 */
export function findHomeTarget(home: string, previous: string | null, rand = Math.random): string {
  const base = noteNameToMidi(singableHome(home));
  const choices: string[] = [];
  for (let s = -2; s <= 5; s++) {
    const name = midiToNoteName(base + s);
    if (name.replace(/-?\d+$/, '') !== previous?.replace(/-?\d+$/, '')) choices.push(name);
  }
  return choices[Math.floor(rand() * choices.length) % choices.length];
}
