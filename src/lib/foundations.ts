/**
 * How far apart the two notes are in Same or Different and Higher or Lower, by question.
 * Both used to play one fixed or wide gap from one starting note for the whole lesson (G4
 * against G4 or A4; never under 3 semitones), so everyone passed and the lessons measured
 * nothing. Now the gap starts wide and narrows through the lesson, in either direction, so
 * question traces show where each learner's hearing stops (`acoustic.semis`).
 */

/** Which third of the lesson a question is in: 0, 1 or 2. */
function stage(questionIndex: number, questions: number): number {
  return Math.min(2, Math.floor((questionIndex * 3) / Math.max(1, questions)));
}

/** Same or Different: 0 for same; for different a whole tone, then a semitone, then sometimes half of one. */
export function sameDiffSemis(answer: string, questionIndex: number, questions: number, rand = Math.random): number {
  if (answer === 'same') return 0;
  const at = stage(questionIndex, questions);
  const size = at === 0 ? 2 : at === 1 ? 1 : rand() < 0.5 ? 1 : 0.5;
  return rand() < 0.5 ? size : -size;
}

/** Higher or Lower: 4–7 semitones, then 2–3, then 1–2 (by thirds of the lesson), signed by the answer. */
export function higherLowerSemis(answer: string, questionIndex: number, questions: number, rand = Math.random): number {
  const [lo, hi] = [[4, 7], [2, 3], [1, 2]][stage(questionIndex, questions)];
  const size = lo + Math.floor(rand() * (hi - lo + 1));
  return answer === 'higher' ? size : -size;
}

/** A gap in words, for the explanation after a miss. */
export function gapInWords(semis: number): string {
  const abs = Math.abs(semis);
  const size = abs >= 2 ? `${abs} semitones` : abs === 1 ? 'a semitone' : 'half a semitone';
  return `${size} ${semis > 0 ? 'higher' : 'lower'}`;
}
