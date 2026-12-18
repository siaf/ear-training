// What to play after a wrong answer, so the learner hears the difference instead of only
// reading it. Pure: App.tsx plays the sounds, Practice.tsx shows the buttons.
//
// Where the answer is one of several things of the same kind (intervals, chords, cadences,
// notes in a key, modes, the foundations' pairs of notes), the plan is the right one, then
// the one picked, from the same note or in the same key, so only the difference changes.
import type { Question } from '../types';
import { gapInWords } from './foundations';
import { resolutionDegree, stabilityExplanation, tonicExplanation } from './stability';
import { leaningNeighbour } from './stabilityRamp';

type Tag = 'right' | 'yours';

export type FeedbackSound =
  | { kind: 'interval'; item: string; label: string; tag: Tag }
  // An unstable note resolving, or the note that leans onto a stable one (audioEngine.playDegreeResolution).
  | { kind: 'resolve'; label: string }
  // Is It the Tonic?: the note walking home, or home after V (audioEngine.playWayHome).
  | { kind: 'home'; label: string }
  // A note in the key: the home chord, then the note where the question plays it (audioEngine.playDegreeInKey).
  | { kind: 'degree'; degree: number; label: string; tag: Tag }
  // A chord of this quality on the question's root (audioEngine.playChordFeedback).
  | { kind: 'chord'; item: string; label: string; tag: Tag }
  // A cadence's last two chords, in the question's key (audioEngine.playCadenceEnding).
  | { kind: 'cadence'; item: string; label: string; tag: Tag }
  // A mode's scale going up over its low home note, from the question's root (audioEngine.playModeUp).
  | { kind: 'mode'; item: string; label: string; tag: Tag }
  // The foundations' two notes as `item` would have them (audioEngine.playAcousticFeedback):
  // `semis` apart (signed for higher or lower); `broken`, one note, the other, then both.
  | { kind: 'acoustic'; item: string; semis: number; broken?: boolean; label: string; tag: Tag };

export interface FeedbackPlan {
  sounds: FeedbackSound[];
  explain?: string;
}

export interface FeedbackOpts {
  intervals: readonly string[];
  name: (item: string) => string;
  degreeLabel: (d: number) => string;
  /** Chord formulas in semitones, by item: triads and seventh chords. */
  chords?: Record<string, readonly number[]>;
  /** Mode scales in semitones, by item. */
  modes?: Record<string, readonly number[]>;
  /** Smooth or Rough's intervals, in semitones. */
  consonance?: { smooth: readonly number[]; rough: readonly number[] };
}

const ORDINAL = ['', '', '2nd', '3rd', '4th', '5th', '6th', '7th'];
const listWords = (xs: string[]) => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

const SEMIS_NAMES: Record<number, string> = {
  1: 'minor 2nd', 2: 'major 2nd', 3: 'minor 3rd', 4: 'major 3rd', 5: 'perfect 4th', 6: 'tritone',
  7: 'perfect 5th', 8: 'minor 6th', 9: 'major 6th', 10: 'minor 7th', 11: 'major 7th', 12: 'octave',
};

/**
 * Smooth or Rough: a pair of the other kind on the same note, near in size, and one learners
 * hear clearly (m2 and M2 are heard as rough about 90% of the time, Dec 2026 traces). A 5th
 * against the tritone, an octave against the major 7th, a major 3rd against the major 2nd.
 */
export const CONSONANCE_CONTRAST: Record<number, number> = {
  3: 2, 4: 2, 7: 6, 9: 11, 12: 11, // smooth → rough
  1: 4, 2: 4, 6: 7, 11: 12, // rough → smooth
};

const CADENCE_ENDINGS: Record<string, string> = {
  authentic: 'ends V to I', plagal: 'ends IV to I', half: 'stops on V', deceptive: 'ends V to vi',
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const withArticle = (semis: number) => `${semis === 12 ? 'an' : 'a'} ${SEMIS_NAMES[semis]}`;

/** "only the 3rd changes": the chord tones that differ between two formulas on the same root. */
function chordDifference(a: readonly number[], b: readonly number[]): string | null {
  const tones = ['3rd', '5th', '7th'];
  const differ = tones.filter((_, i) => a[i + 1] !== undefined && b[i + 1] !== undefined && a[i + 1] !== b[i + 1]);
  if (!differ.length) return null;
  return `Same bottom note: only the ${listWords(differ)} ${differ.length === 1 ? 'changes' : 'change'}.`;
}

/** "Aeolian has a lower 3rd, 6th and 7th." Modes differ in one direction: they're ordered by brightness. */
function modeDifference(right: readonly number[], yours: readonly number[], yoursName: string): string | null {
  const higher: string[] = [];
  const lower: string[] = [];
  for (let d = 1; d < 7; d++) {
    if (yours[d] > right[d]) higher.push(ORDINAL[d + 1]);
    else if (yours[d] < right[d]) lower.push(ORDINAL[d + 1]);
  }
  const parts = [lower.length ? `a lower ${listWords(lower)}` : '', higher.length ? `a higher ${listWords(higher)}` : ''].filter(Boolean);
  return parts.length ? `${yoursName} has ${parts.join(' and ')}.` : null;
}

export function feedbackPlan(q: Question, answer: string | null, opts: FeedbackOpts): FeedbackPlan | null {
  if (!answer || answer === q.correctAnswer) return null;
  const right = q.correctAnswer;
  const pair = (kind: 'chord' | 'cadence' | 'mode' | 'interval', label: (item: string) => string) => [
    { kind, item: right, label: label(right), tag: 'right' as const },
    { kind, item: answer, label: label(answer), tag: 'yours' as const },
  ];

  // Intervals: the right one and the one picked, from the same note.
  if (q.type === 'interval' && opts.intervals.includes(answer) && opts.intervals.includes(right)) {
    return { sounds: pair('interval', opts.name) as FeedbackSound[] };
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

  // A note in the key (single notes, major or minor): the home chord, then the right note,
  // then the home chord and the note picked, each where the question would play it.
  if (q.type === 'scale_degree' && (q.context === 'major' || q.context === 'natural_minor')
    && /^[1-7]$/.test(right) && /^[1-7]$/.test(answer)) {
    const [r, y] = [Number(right), Number(answer)];
    return {
      sounds: [
        { kind: 'degree', degree: r, label: `hear ${opts.degreeLabel(r)}`, tag: 'right' },
        { kind: 'degree', degree: y, label: `hear ${opts.degreeLabel(y)}`, tag: 'yours' },
      ],
      explain: `That was ${opts.degreeLabel(r)}. Hear each after the home chord.`,
    };
  }

  // Chord qualities: the right chord, then the one picked, on the same root.
  if ((q.type === 'triad' || q.type === 'seventh_chord') && opts.chords?.[right] && opts.chords[answer]) {
    return {
      sounds: pair('chord', (i) => `hear ${opts.name(i)}`) as FeedbackSound[],
      explain: chordDifference(opts.chords[right], opts.chords[answer]) ?? undefined,
    };
  }

  // Cadences: how each one ends, in the same key.
  if (q.type === 'cadence' && CADENCE_ENDINGS[right] && CADENCE_ENDINGS[answer]) {
    const plain = (i: string) => opts.name(i).replace(/\s*\(.*\)$/, '');
    return {
      sounds: pair('cadence', (i) => `hear the ${plain(i).toLowerCase()} ending`) as FeedbackSound[],
      explain: `${plain(right)} ${CADENCE_ENDINGS[right]}; ${plain(answer).toLowerCase()} ${CADENCE_ENDINGS[answer]}.`,
    };
  }

  // Modes (Major or Minor Key): each scale going up from the same home note.
  if (q.type === 'mode' && opts.modes?.[right] && opts.modes[answer]) {
    return {
      sounds: pair('mode', (i) => `hear ${opts.name(i)}`) as FeedbackSound[],
      explain: modeDifference(opts.modes[right], opts.modes[answer], opts.name(answer)) ?? undefined,
    };
  }

  // Foundations: the two notes as they were, then as the answer picked would have them.
  if (q.type === 'acoustic') {
    const named = (i: string) => `hear ${opts.name(i).toLowerCase()}`;
    switch (q.acousticKind) {
      case 'higher_lower': {
        const semis = q.acousticSemis;
        if (!semis || !['higher', 'lower'].includes(answer)) return null;
        return {
          sounds: [
            { kind: 'acoustic', item: right, semis, label: named(right), tag: 'right' },
            { kind: 'acoustic', item: answer, semis: -semis, label: named(answer), tag: 'yours' },
          ],
          explain: `The second note went ${semis > 0 ? 'up' : 'down'}.`,
        };
      }
      case 'same_diff': {
        if (!['same', 'different'].includes(answer)) return null;
        // "Different" as the question had it, or a semitone when the notes were the same.
        const diff = q.acousticSemis || 1;
        const semis = (i: string) => (i === 'same' ? 0 : diff);
        return {
          sounds: [
            { kind: 'acoustic', item: right, semis: semis(right), label: named(right), tag: 'right' },
            { kind: 'acoustic', item: answer, semis: semis(answer), label: named(answer), tag: 'yours' },
          ],
          explain: right === 'same' ? 'Both notes were the same.' : `The second note was ${gapInWords(diff)}.`,
        };
      }
      case 'beating': {
        if (!['in_tune', 'beating'].includes(answer)) return null;
        return {
          sounds: [
            { kind: 'acoustic', item: right, semis: 0, label: named(right), tag: 'right' },
            { kind: 'acoustic', item: answer, semis: 0, label: named(answer), tag: 'yours' },
          ],
          explain: right === 'beating'
            ? 'The two notes were a little out of tune, so the sound pulsed. In tune, it holds steady.'
            : 'The two notes were exactly in tune, so the sound held steady. Out of tune, it pulses.',
        };
      }
      case 'consonance': {
        const semis = q.acousticSemis;
        const other = semis === undefined ? undefined : CONSONANCE_CONTRAST[semis];
        const pools = opts.consonance;
        if (semis === undefined || other === undefined || !['smooth', 'rough'].includes(answer)) return null;
        if (pools && (!pools[right as 'smooth' | 'rough']?.includes(semis) || !pools[answer as 'smooth' | 'rough']?.includes(other))) return null;
        return {
          sounds: [
            { kind: 'acoustic', item: right, semis, broken: true, label: `hear ${right}: ${SEMIS_NAMES[semis]}`, tag: 'right' },
            { kind: 'acoustic', item: answer, semis: other, label: `hear ${answer}: ${SEMIS_NAMES[other]}`, tag: 'yours' },
          ],
          explain: `${cap(right)}: ${withArticle(semis)}. Hear it note by note, then a ${answer} ${SEMIS_NAMES[other]} from the same note.`,
        };
      }
    }
  }
  return null;
}
