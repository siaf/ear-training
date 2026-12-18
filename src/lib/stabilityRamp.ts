// The three steps of the "Stable or Unstable" lessons. Pure: no audio, so the tests can
// check every degree and every move between steps.
//
// Why steps: the lessons used to hold each note over the home chord. There, 2 and 7 sound like
// a coloured chord (add9, maj7) rather than a note that leans, and 1 vanished into the chord's
// own top note, so learners were right 62–66% of the time on every note and didn't improve
// with practice (Dec 2026). Judging whether a tune sounds finished is much easier (the
// probe-tone studies, Krumhansl & Kessler 1982), so the lesson starts there and works up:
//
//   1. the home chord, then a three-note tune stepping down to the note: finished or not?
//   2. the home chord, then the note alone after it: finished or not?
//   3. the note over the home chord, entering after it, placed so 7 sits a semitone under
//      home: stable or unstable? (What reviews and the lesson's last step ask.)
//
// Three right in a row moves up a step; two wrong in a row moves back down.
//
// Harmonic: Fourths, Fifths and Octaves uses the same moves over two steps (`brokenFirst`):
// learners named 4ths and 5ths 80-83% right one note after the other, but 49-53% played
// together (Dec 2026). So step 1 plays the low note, the high note, then both; step 2 plays
// them together only.
//
// Stable or Unstable: All Seven Notes uses the same moves, but its steps add notes rather than
// change how they're played (`itemSteps`): every question is the note over the home chord.
// Learners passed it 23% of the time, and got 5 right 41%, 6 50%, 2 58%, but 4 and 7, a
// semitone from a chord note, 82% and 70% (Dec 2026). So it starts with 1, 3 and 5 against
// 4 and 7, then adds 2, then 6. Its notes never double a pitch of the chord (`clearOfChord`):
// 1 and 5 used to be struck on the chord's own top note and 5th, so nothing new sounded.

import type { CurriculumLevel } from '../types';

export type StabilityStep = 1 | 2 | 3;

export const RIGHT_TO_STEP_UP = 3;
export const WRONG_TO_STEP_DOWN = 2;

export interface StabilityRamp {
  step: StabilityStep;
  /** The last step: 3 for Stable or Unstable, 2 for the harmonic intervals. */
  last: 2 | 3;
  rightInARow: number;
  wrongInARow: number;
  /** The highest step reached this lesson. Passing needs step 3 at least once. */
  topStep: StabilityStep;
}

export function startRamp(last: 2 | 3 = 3): StabilityRamp {
  return { step: 1, last, rightInARow: 0, wrongInARow: 0, topStep: 1 };
}

export function nextRamp(r: StabilityRamp, correct: boolean): StabilityRamp {
  if (correct) {
    const right = r.rightInARow + 1;
    if (right >= RIGHT_TO_STEP_UP && r.step < r.last) {
      const step = (r.step + 1) as StabilityStep;
      return { ...r, step, rightInARow: 0, wrongInARow: 0, topStep: Math.max(r.topStep, step) as StabilityStep };
    }
    return { ...r, rightInARow: right, wrongInARow: 0 };
  }
  const wrong = r.wrongInARow + 1;
  if (wrong >= WRONG_TO_STEP_DOWN && r.step > 1) {
    return { ...r, step: (r.step - 1) as StabilityStep, rightInARow: 0, wrongInARow: 0 };
  }
  return { ...r, rightInARow: 0, wrongInARow: wrong };
}

type RampLevel = Pick<CurriculumLevel, 'stabilityRamp' | 'brokenFirst' | 'itemSteps'>;

/** How many steps a lesson is taught in, or null for a lesson without steps. */
export function rampLength(level: RampLevel): 2 | 3 | null {
  if (level.stabilityRamp) return 3;
  if (level.brokenFirst) return 2;
  const n = level.itemSteps?.length ?? 0;
  return n === 2 || n === 3 ? n : null;
}

/** The items a question at this step can ask: the step's own for lessons that add notes, else all of them. */
export function stepItems(level: Pick<CurriculumLevel, 'items' | 'itemSteps'>, step?: StabilityStep): string[] {
  return (step && level.itemSteps?.[step - 1]?.items) || level.items;
}

/** The line under the prompt of a lesson in steps: which step, or what just changed. */
export function rampStepLine(level: RampLevel, step: StabilityStep, moved: 'up' | 'down' | null): string {
  if (level.brokenFirst) return brokenStepLine(step, moved);
  const s = level.itemSteps?.[step - 1];
  if (!s) return stabilityStepLine(step, moved);
  if (moved === 'up') return `Three in a row. Now ${s.line}.`;
  if (moved === 'down') return `Back to ${s.line} for a moment.`;
  return `Step ${step} of ${level.itemSteps!.length}: ${s.line}`;
}

/** An answer button: "Finished" or "Not finished" on Stable or Unstable's first two steps, else the bucket's name. */
export function rampAnswerLabel(level: RampLevel, bucket: string, step: StabilityStep | undefined, plain: (b: string) => string): string {
  if (level.stabilityRamp && step) return stabilityAnswerLabel(bucket, step);
  return plain(bucket);
}

/** The prompt over a note-in-the-key question, or null for the usual "What did you hear?". */
export function degreePrompt(level: Pick<CurriculumLevel, 'stabilityRamp' | 'overTonicChord' | 'afterHalfCadence'>, step?: StabilityStep): string | null {
  if (level.stabilityRamp && step) return stabilityPrompt(step);
  if (level.overTonicChord) return stabilityPrompt(3);
  if (level.afterHalfCadence) return 'Is the last note home?';
  return null;
}

/** The answer buttons: the first two steps ask whether it sounds finished. */
export function stabilityAnswerLabel(bucket: string, step: StabilityStep): string {
  if (step === 3) return bucket === 'stable' ? 'Stable' : 'Unstable';
  return bucket === 'stable' ? 'Finished' : 'Not finished';
}

export function stabilityPrompt(step: StabilityStep): string {
  if (step === 1) return 'Does the tune sound finished?';
  if (step === 2) return 'Does the note sound finished?';
  return 'Does the note rest or lean?';
}

/** The line under the prompt: which step, or what just changed. */
export function stabilityStepLine(step: StabilityStep, moved: 'up' | 'down' | null): string {
  if (moved === 'up') return step === 2 ? 'Three in a row. Now just the note, after the chord.' : 'Three in a row. Now the note over the home chord.';
  if (moved === 'down') return step === 1 ? 'Back to the tune for a moment.' : 'Back to the note after the chord for a moment.';
  return `Step ${step} of 3`;
}

/** The line under a harmonic interval question at its two steps (`brokenFirst`). */
export function brokenStepLine(step: StabilityStep, moved: 'up' | 'down' | null): string {
  if (moved === 'up') return 'Three in a row. Now both notes together.';
  if (moved === 'down') return 'Back to one note at a time for a moment.';
  return step === 1 ? 'Step 1 of 2: one note, then the other, then both' : 'Step 2 of 2: both notes together';
}

/** Semitones above the tonic of degree 1–9 (8 and 9 an octave up) in a 7-note scale. */
function semis(degree: number, scale: readonly number[]): number {
  return degree > 7 ? scale[degree - 8] + 12 : scale[degree - 1];
}

/**
 * Where a degree (1–7) sounds, in semitones from the tonic at middle octave: the nearest
 * place to the tonic, from a fourth below to a tritone above. So 7 sits a semitone under
 * home and 2 a step above it, close to the chord they rub against.
 */
export function placedSemitones(degree: number, scale: readonly number[]): number {
  const s = semis(degree, scale);
  return s <= 6 ? s : s - 12;
}

/**
 * Like placedSemitones, but never on a pitch the home chord holds (1-3-5 and the octave, just
 * below the tonic, see playTonicChordUnder): such a note goes up an octave, so it's heard as a
 * new note on top instead of the chord's own note struck again. In major, 1 sounds an octave
 * above home and 5 a 5th above it; the rest stay where placedSemitones puts them.
 */
export function clearPlacedSemitones(degree: number, scale: readonly number[]): number {
  const at = placedSemitones(degree, scale);
  const chord = [0, scale[2], 7, 12].map((s) => s - 12);
  return chord.includes(at) ? at + 12 : at;
}

/** The note that leans onto a stable degree (7 onto 1, 4 onto 3, 6 onto 5), or null for an unstable one. */
export function leaningNeighbour(degree: number): number | null {
  return ({ 1: 7, 3: 4, 5: 6 } as Record<number, number>)[degree] ?? null;
}

/** Where the note leaning onto a stable degree sounds, a step from where the degree was placed (`at`). */
export function neighbourSemitones(degree: number, at: number, scale: readonly number[]): number {
  const n = leaningNeighbour(degree)!;
  let d = semis(n, scale) - semis(degree, scale);
  if (d > 6) d -= 12;
  if (d < -6) d += 12;
  return at + d;
}

/**
 * Is It the Tonic?, after a miss: the note, then step by step to home, the nearer way (2-1,
 * 4-3-2-1, 5-6-7-1, 7-1). Semitones from the tonic, from where the question placed the note
 * (placedSemitones), so the walk always ends on the same home. 1 alone is [0].
 */
export function walkHomeSemitones(degree: number, scale: readonly number[]): number[] {
  if (degree === 1) return [0];
  const at = placedSemitones(degree, scale);
  const path = at > 0 ? Array.from({ length: degree }, (_, i) => degree - i) : Array.from({ length: 9 - degree }, (_, i) => degree + i);
  return path.map((d) => (d === 8 ? 0 : at + semis(d, scale) - semis(degree, scale)));
}

/** The tune for step 1: two notes stepping down to the degree (3-2-1, 4-3-2, 2-1-7). Semitones from the tonic. */
export function tuneSemitones(degree: number, scale: readonly number[]): number[] {
  const at = placedSemitones(degree, scale);
  const base = semis(degree, scale);
  return [degree + 2, degree + 1, degree].map((d) => at + semis(d, scale) - base);
}

/** After a miss: where an unstable degree goes (2→1, 4→3, 6→5, 7→1 above), from where it was placed. */
export function resolutionSemitones(degree: number, target: number, scale: readonly number[]): number {
  return placedSemitones(degree, scale) + semis(target, scale) - semis(degree, scale);
}
