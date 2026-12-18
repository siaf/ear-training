// What to play after a wrong answer, so the learner hears the difference instead of only
// reading it. Pure: App.tsx plays the sounds, Practice.tsx shows the buttons.
import type { Question } from '../types';
import { resolutionDegree, stabilityExplanation, tonicExplanation } from './stability';
import { leaningNeighbour } from './stabilityRamp';

export type FeedbackSound =
  | { kind: 'interval'; item: string; label: string; tag: 'right' | 'yours' }
  // An unstable note resolving, or the note that leans onto a stable one (audioEngine.playDegreeResolution).
  | { kind: 'resolve'; label: string }
  // Is It the Tonic?: the note walking home, or home after V (audioEngine.playWayHome).
  | { kind: 'home'; label: string };

export interface FeedbackPlan {
  sounds: FeedbackSound[];
  explain?: string;
}

export function feedbackPlan(
  q: Question,
  answer: string | null,
  opts: { intervals: readonly string[]; name: (item: string) => string; degreeLabel: (d: number) => string },
): FeedbackPlan | null {
  if (!answer || answer === q.correctAnswer) return null;

  // Intervals: the right one and the one picked, from the same note.
  if (q.type === 'interval' && opts.intervals.includes(answer) && opts.intervals.includes(q.correctAnswer)) {
    return {
      sounds: [
        { kind: 'interval', item: q.correctAnswer, label: opts.name(q.correctAnswer), tag: 'right' },
        { kind: 'interval', item: answer, label: opts.name(answer), tag: 'yours' },
      ],
    };
  }

  // Stable or unstable, over the home chord: an unstable note and where it goes, or a stable
  // one with the note that leans onto it (replaying it alone sounded just like the question).
  if (q.type === 'scale_degree' && q.overTonicChord) {
    const degree = parseInt(q.itemType, 10);
    if (!(degree >= 1 && degree <= 7)) return null;
    const neighbour = leaningNeighbour(degree);
    return {
      sounds: [{
        kind: 'resolve',
        label: resolutionDegree(degree) === null && neighbour !== null
          ? `hear ${opts.degreeLabel(neighbour)} lean onto ${opts.degreeLabel(degree)}`
          : 'hear it resolve',
      }],
      explain: stabilityExplanation(degree, opts.degreeLabel),
    };
  }

  // Is it home? After chords that stop on V: the note walking home, or V landing on it.
  if (q.type === 'scale_degree' && q.afterHalfCadence) {
    const degree = parseInt(q.itemType, 10);
    if (!(degree >= 1 && degree <= 7)) return null;
    return {
      sounds: [{ kind: 'home', label: degree === 1 ? 'hear it land' : 'hear the way home' }],
      explain: tonicExplanation(degree, opts.degreeLabel),
    };
  }
  return null;
}
