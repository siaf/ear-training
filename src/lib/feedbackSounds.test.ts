import { describe, expect, it } from 'vitest';
import { CURRICULUM, getDisplayName, isProLesson, lessonsInPath } from '../curriculum';
import type { Question } from '../types';
import { CONSONANCE_CONTRAST, feedbackPlan } from './feedbackSounds';
import { degreeSemitones, resolutionDegree, stabilityExplanation } from './stability';

// As in audioEngine.ts (importing it here would load Tone).
const TRIADS = { major: [0, 4, 7], minor: [0, 3, 7], diminished: [0, 3, 6], augmented: [0, 4, 8] };
const SEVENTH_CHORDS = { major_7: [0, 4, 7, 11], minor_7: [0, 3, 7, 10], dominant_7: [0, 4, 7, 10] };
const MODES = { ionian: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], aeolian: [0, 2, 3, 5, 7, 8, 10] };
const CONSONANCE_SEMIS = { smooth: [3, 4, 7, 9, 12], rough: [1, 2, 6, 11] };

const opts = {
  intervals: ['perfect_4th', 'perfect_5th', 'octave'],
  name: (k: string) => ({ perfect_4th: 'Perfect 4th', perfect_5th: 'Perfect 5th', octave: 'Octave' }[k] ?? getDisplayName(k)),
  degreeLabel: (d: number) => String(d),
  chords: TRIADS,
  modes: MODES,
  consonance: CONSONANCE_SEMIS,
};

const q = (over: Partial<Question>): Question => ({
  id: 'q', type: 'interval', correctAnswer: 'perfect_5th', itemType: 'perfect_5th', rootNote: 'C',
  playedNotes: [], timestamp: 0, ...over,
});

describe('stable and unstable notes', () => {
  it('rests on the home chord and leans every other note to its nearest chord note', () => {
    expect([1, 3, 5].map(resolutionDegree)).toEqual([null, null, null]);
    expect(resolutionDegree(2)).toBe(1);
    expect(resolutionDegree(4)).toBe(3);
    expect(resolutionDegree(6)).toBe(5);
    expect(resolutionDegree(7)).toBe(8);
  });

  it('resolves each unstable note by a step of one or two semitones, in major and minor', () => {
    const major = [0, 2, 4, 5, 7, 9, 11];
    const naturalMinor = [0, 2, 3, 5, 7, 8, 10];
    for (const scale of [major, naturalMinor]) {
      for (const d of [2, 4, 6, 7]) {
        const step = Math.abs(degreeSemitones(resolutionDegree(d)!, scale) - degreeSemitones(d, scale));
        expect(step === 1 || step === 2).toBe(true);
      }
    }
  });

  it('agrees with what the lessons call stable', () => {
    for (const id of ['ton_stable_unstable', 'ton_stable_unstable_all']) {
      const level = CURRICULUM.find((l) => l.id === id)!;
      expect(level.overTonicChord).toBe(true);
      for (const d of level.itemGroups!.stable) expect(resolutionDegree(Number(d))).toBeNull();
      for (const d of level.itemGroups!.unstable) expect(resolutionDegree(Number(d))).not.toBeNull();
    }
  });

  it('says where the note went, and never names 8', () => {
    expect(stabilityExplanation(7, String)).toBe('That was 7. It leans up to 1.');
    expect(stabilityExplanation(4, String)).toBe('That was 4. It leans down to 3.');
    expect(stabilityExplanation(5, String)).toMatch(/rests/);
  });

  it('says 5 rests over the home chord even though it can lead home', () => {
    expect(stabilityExplanation(5, String)).toBe('That was 5. Over the home chord it rests, even though it can lead home.');
  });
});

describe('sounds after a wrong answer', () => {
  it('plays nothing after a right answer', () => {
    expect(feedbackPlan(q({}), 'perfect_5th', opts)).toBeNull();
  });

  it('offers the right interval and the one picked, from the same root', () => {
    const plan = feedbackPlan(q({}), 'perfect_4th', opts)!;
    expect(plan.sounds).toEqual([
      { kind: 'interval', item: 'perfect_5th', label: 'Perfect 5th', tag: 'right' },
      { kind: 'interval', item: 'perfect_4th', label: 'Perfect 4th', tag: 'yours' },
    ]);
  });

  it('resolves a stable/unstable note only in lessons played over the home chord', () => {
    const note = q({ type: 'scale_degree', itemType: '7', correctAnswer: 'unstable', context: 'major' });
    expect(feedbackPlan(note, 'stable', opts)).toBeNull();
    const plan = feedbackPlan({ ...note, overTonicChord: true }, 'stable', opts)!;
    expect(plan.sounds).toEqual([{ kind: 'resolve', label: 'hear it resolve' }]);
    expect(plan.explain).toBe('That was 7. It leans up to 1.');
  });

  it('plays the note that leans onto a stable note, instead of the question again', () => {
    const note = q({ type: 'scale_degree', itemType: '5', correctAnswer: 'stable', context: 'major', overTonicChord: true });
    expect(feedbackPlan(note, 'unstable', opts)!.sounds).toEqual([{ kind: 'resolve', label: 'hear 6 lean onto 5' }]);
    expect(feedbackPlan({ ...note, itemType: '1' }, 'unstable', opts)!.sounds).toEqual([{ kind: 'resolve', label: 'hear 7 lean onto 1' }]);
  });

  it('walks a note home after a miss in Is It the Tonic?, and says why', () => {
    const note = q({ type: 'scale_degree', itemType: '2', correctAnswer: 'not_tonic', context: 'major', afterHalfCadence: true });
    expect(feedbackPlan(note, 'tonic', opts)).toEqual({
      sounds: [{ kind: 'home', label: 'hear the way home' }],
      explain: 'That was 2, not home. Hear it step home to 1.',
    });
    expect(feedbackPlan({ ...note, itemType: '5' }, 'tonic', opts)!.explain).toBe('That was 5. It rests in the home chord, but home is 1.');
    const home = feedbackPlan({ ...note, itemType: '1', correctAnswer: 'tonic' }, 'not_tonic', opts)!;
    expect(home.sounds).toEqual([{ kind: 'home', label: 'hear it land' }]);
    expect(home.explain).toMatch(/home/);
  });
});

describe('every free ear lesson that can be missed plays something after a miss', () => {
  // Each lesson type as the app builds its questions (App.tsx generateQuestion).
  const asked = (level: (typeof CURRICULUM)[number], item: string): Question => ({
    id: 'q', type: level.type, correctAnswer: item, itemType: item, rootNote: 'D', playedNotes: [], timestamp: 0,
    context: level.context, overTonicChord: level.overTonicChord, afterHalfCadence: level.afterHalfCadence,
    intervalDirection: level.intervalDirection, intervalPresentation: level.intervalPresentation,
    acousticKind: level.acousticKind,
    acousticSemis: level.acousticKind === 'higher_lower' ? (item === 'higher' ? 5 : -5) : level.acousticKind === 'consonance' ? (item === 'smooth' ? 9 : 6) : undefined,
  });
  // Singing and rhythm are graded on what the learner does, not on a button they pick.
  const answerable = lessonsInPath('ear').filter((l) => !isProLesson(l) && l.type !== 'rhythm'
    && !['match_pitch', 'sing_tonic', 'sing_sequence'].includes(l.acousticKind ?? ''));

  it('covers the lessons it should', () => {
    expect(answerable.map((l) => l.id)).toEqual(expect.arrayContaining([
      'found_higher_lower', 'found_same_diff', 'found_beating', 'found_consonance', 'ton_major_minor_key',
      'ton_cadence_basic', 'scale_degree_major_1', 'scale_degree_minor', 'level_4', 'int_harmonic_3rds',
    ]));
  });

  for (const level of answerable) {
    it(level.id, () => {
      const groups = level.itemGroups;
      // A wrong answer for every item: another of the lesson's answers.
      for (const item of level.items) {
        const correct = groups ? Object.keys(groups).find((g) => groups[g].includes(item))! : item;
        const answers = groups ? Object.keys(groups) : level.items;
        for (const wrong of answers.filter((a) => a !== correct)) {
          const q = { ...asked(level, item), correctAnswer: correct };
          const plan = feedbackPlan(q, wrong, { ...opts, intervals: level.type === 'interval' ? level.items : opts.intervals });
          expect(plan?.sounds.length, `${level.id}: ${item} answered ${wrong}`).toBeGreaterThan(0);
        }
      }
    });
  }
});

describe('what each kind of lesson plays after a miss', () => {
  it('a note in the key: the right note after the home chord, then the one picked', () => {
    const note = q({ type: 'scale_degree', itemType: '5', correctAnswer: '5', context: 'major' });
    expect(feedbackPlan(note, '3', opts)).toEqual({
      sounds: [
        { kind: 'degree', degree: 5, label: 'hear 5', tag: 'right' },
        { kind: 'degree', degree: 3, label: 'hear 3', tag: 'yours' },
      ],
      explain: 'That was 5. Hear each after the home chord.',
    });
    expect(feedbackPlan({ ...note, context: 'natural_minor' }, '3', opts)!.sounds[0]).toMatchObject({ kind: 'degree', degree: 5 });
  });

  it('a chord: the right quality, then the one picked, and which chord tone changed', () => {
    const chord = q({ type: 'triad', itemType: 'major', correctAnswer: 'major', rootNote: 'A' });
    expect(feedbackPlan(chord, 'minor', opts)).toEqual({
      sounds: [
        { kind: 'chord', item: 'major', label: 'hear Major', tag: 'right' },
        { kind: 'chord', item: 'minor', label: 'hear Minor', tag: 'yours' },
      ],
      explain: 'Same bottom note: only the 3rd changes.',
    });
    expect(feedbackPlan({ ...chord, correctAnswer: 'diminished' }, 'major', opts)!.explain).toBe('Same bottom note: only the 3rd and 5th change.');
    const seventh = q({ type: 'seventh_chord', itemType: 'major_7', correctAnswer: 'major_7' });
    expect(feedbackPlan(seventh, 'dominant_7', { ...opts, chords: SEVENTH_CHORDS })!.explain).toBe('Same bottom note: only the 7th changes.');
  });

  it('a cadence: both endings, and how each ends', () => {
    const cadence = q({ type: 'cadence', itemType: 'authentic', correctAnswer: 'authentic' });
    expect(feedbackPlan(cadence, 'plagal', opts)).toEqual({
      sounds: [
        { kind: 'cadence', item: 'authentic', label: 'hear the authentic ending', tag: 'right' },
        { kind: 'cadence', item: 'plagal', label: 'hear the plagal ending', tag: 'yours' },
      ],
      explain: 'Authentic ends V to I; plagal ends IV to I.',
    });
  });

  it('major or minor key: both scales from the same home note, and the notes that differ', () => {
    const mode = q({ type: 'mode', itemType: 'ionian', correctAnswer: 'ionian' });
    expect(feedbackPlan(mode, 'aeolian', opts)).toEqual({
      sounds: [
        { kind: 'mode', item: 'ionian', label: 'hear Ionian', tag: 'right' },
        { kind: 'mode', item: 'aeolian', label: 'hear Aeolian', tag: 'yours' },
      ],
      explain: 'Aeolian has a lower 3rd, 6th and 7th.',
    });
    expect(feedbackPlan({ ...mode, correctAnswer: 'aeolian' }, 'ionian', opts)!.explain).toBe('Ionian has a higher 3rd, 6th and 7th.');
    expect(feedbackPlan({ ...mode, correctAnswer: 'ionian' }, 'lydian', opts)!.explain).toBe('Lydian has a higher 4th.');
  });

  it('smooth or rough: the pair note by note, then the other kind from the same note', () => {
    const pair = q({ type: 'acoustic', acousticKind: 'consonance', itemType: 'smooth', correctAnswer: 'smooth', acousticSemis: 9 });
    expect(feedbackPlan(pair, 'rough', opts)).toEqual({
      sounds: [
        { kind: 'acoustic', item: 'smooth', semis: 9, broken: true, label: 'hear smooth: major 6th', tag: 'right' },
        { kind: 'acoustic', item: 'rough', semis: 11, label: 'hear rough: major 7th', tag: 'yours' },
      ],
      explain: 'Smooth: a major 6th. Hear it note by note, then a rough major 7th from the same note.',
    });
    expect(feedbackPlan({ ...pair, acousticSemis: 12 }, 'rough', opts)!.explain).toMatch(/^Smooth: an octave\./);
    expect(feedbackPlan({ ...pair, correctAnswer: 'rough', acousticSemis: 6 }, 'smooth', opts)!.sounds[1]).toMatchObject({ item: 'smooth', semis: 7 });
  });

  it('pairs every smooth or rough interval with one of the other kind, a few semitones away', () => {
    for (const [kind, other] of [['smooth', 'rough'], ['rough', 'smooth']] as const) {
      for (const semis of CONSONANCE_SEMIS[kind]) {
        const contrast = CONSONANCE_CONTRAST[semis];
        expect(CONSONANCE_SEMIS[other], `${kind} ${semis}`).toContain(contrast);
        expect(Math.abs(contrast - semis), `${kind} ${semis}`).toBeLessThanOrEqual(3);
      }
    }
  });

  it('higher or lower, same or different, in tune or beating: as it was, then as the answer picked', () => {
    const hl = q({ type: 'acoustic', acousticKind: 'higher_lower', itemType: 'higher', correctAnswer: 'higher', acousticSemis: 5 });
    expect(feedbackPlan(hl, 'lower', opts)).toEqual({
      sounds: [
        { kind: 'acoustic', item: 'higher', semis: 5, label: 'hear higher', tag: 'right' },
        { kind: 'acoustic', item: 'lower', semis: -5, label: 'hear lower', tag: 'yours' },
      ],
      explain: 'The second note went up.',
    });
    const sd = q({ type: 'acoustic', acousticKind: 'same_diff', itemType: 'same', correctAnswer: 'same' });
    expect(feedbackPlan(sd, 'different', opts)!.sounds.map((s) => 'semis' in s && s.semis)).toEqual([0, 1]);
    // A "different" question keeps its own gap, which narrows through the lesson.
    const close = q({ type: 'acoustic', acousticKind: 'same_diff', itemType: 'different', correctAnswer: 'different', acousticSemis: -0.5 });
    const plan = feedbackPlan(close, 'same', opts)!;
    expect(plan.sounds.map((s) => 'semis' in s && s.semis)).toEqual([-0.5, 0]);
    expect(plan.explain).toBe('The second note was half a semitone lower.');
    const beat = q({ type: 'acoustic', acousticKind: 'beating', itemType: 'beating', correctAnswer: 'beating' });
    expect(feedbackPlan(beat, 'in_tune', opts)!.sounds.map((s) => 'item' in s && s.item)).toEqual(['beating', 'in_tune']);
    expect(feedbackPlan(beat, 'in_tune', opts)!.explain).toMatch(/pulsed/);
  });
});
