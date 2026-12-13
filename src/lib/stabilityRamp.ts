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

export type StabilityStep = 1 | 2 | 3;

export const RIGHT_TO_STEP_UP = 3;
export const WRONG_TO_STEP_DOWN = 2;

export interface StabilityRamp {
  step: StabilityStep;
  rightInARow: number;
  wrongInARow: number;
  /** The highest step reached this lesson. Passing needs step 3 at least once. */
  topStep: StabilityStep;
}

export function startRamp(): StabilityRamp {
  return { step: 1, rightInARow: 0, wrongInARow: 0, topStep: 1 };
}

export function nextRamp(r: StabilityRamp, correct: boolean): StabilityRamp {
  if (correct) {
    const right = r.rightInARow + 1;
    if (right >= RIGHT_TO_STEP_UP && r.step < 3) {
      const step = (r.step + 1) as StabilityStep;
      return { step, rightInARow: 0, wrongInARow: 0, topStep: Math.max(r.topStep, step) as StabilityStep };
    }
    return { ...r, rightInARow: right, wrongInARow: 0 };
  }
  const wrong = r.wrongInARow + 1;
  if (wrong >= WRONG_TO_STEP_DOWN && r.step > 1) {
    return { ...r, step: (r.step - 1) as StabilityStep, rightInARow: 0, wrongInARow: 0 };
  }
  return { ...r, rightInARow: 0, wrongInARow: wrong };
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
