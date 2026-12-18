import { describe, expect, it } from 'vitest';
import { resolutionDegree } from './stability';
import { CURRICULUM } from '../curriculum';
import {
  clearPlacedSemitones, degreePrompt, nextRamp, neighbourSemitones, placedSemitones, rampAnswerLabel, rampLength, rampStepLine,
  resolutionSemitones, stabilityAnswerLabel, startRamp, stepItems, tuneSemitones, walkHomeSemitones,
  type StabilityRamp,
} from './stabilityRamp';

const answer = (r: StabilityRamp, ...results: boolean[]) => results.reduce(nextRamp, r);

describe('stability ramp', () => {
  it('starts on the tune and moves up after three right in a row', () => {
    const r = answer(startRamp(), true, true);
    expect(r.step).toBe(1);
    const up = nextRamp(r, true);
    expect(up).toMatchObject({ step: 2, topStep: 2, rightInARow: 0 });
    expect(answer(up, true, true, true)).toMatchObject({ step: 3, topStep: 3 });
  });

  it('a miss resets the run of right answers', () => {
    expect(answer(startRamp(), true, true, false, true, true).step).toBe(1);
  });

  it('moves back down after two wrong in a row, and remembers the top step', () => {
    const top = answer(startRamp(), true, true, true, true, true, true);
    expect(top.step).toBe(3);
    const down = answer(top, false, false);
    expect(down).toMatchObject({ step: 2, topStep: 3 });
    expect(answer(top, false, true, false).step).toBe(3);
  });

  it('a two-step ramp (harmonic intervals) stops at step 2, and step 2 is the top', () => {
    const r = answer(startRamp(2), ...Array(9).fill(true));
    expect(r).toMatchObject({ step: 2, topStep: 2, last: 2 });
    expect(answer(r, false, false)).toMatchObject({ step: 1, topStep: 2 });
  });

  it('never goes below step 1 or above step 3', () => {
    expect(answer(startRamp(), false, false, false, false).step).toBe(1);
    expect(answer(startRamp(), ...Array(20).fill(true)).step).toBe(3);
  });

  it('labels the first two steps finished or not', () => {
    expect(stabilityAnswerLabel('stable', 1)).toBe('Finished');
    expect(stabilityAnswerLabel('unstable', 2)).toBe('Not finished');
    expect(stabilityAnswerLabel('unstable', 3)).toBe('Unstable');
  });
});

describe('where the notes sound', () => {
  const major = [0, 2, 4, 5, 7, 9, 11];

  it('puts 7 a semitone under home and 2 a step above it', () => {
    expect(placedSemitones(1, major)).toBe(0);
    expect(placedSemitones(2, major)).toBe(2);
    expect(placedSemitones(7, major)).toBe(-1);
    expect(placedSemitones(5, major)).toBe(-5);
    expect(placedSemitones(6, major)).toBe(-3);
    for (let d = 1; d <= 7; d++) expect(Math.abs(placedSemitones(d, major))).toBeLessThanOrEqual(6);
  });

  it('steps down to the note: 3-2-1, 4-3-2, 2-1-7', () => {
    expect(tuneSemitones(1, major)).toEqual([4, 2, 0]);
    expect(tuneSemitones(2, major)).toEqual([5, 4, 2]);
    expect(tuneSemitones(7, major)).toEqual([2, 0, -1]);
    for (let d = 1; d <= 7; d++) {
      const t = tuneSemitones(d, major);
      expect(t[2]).toBe(placedSemitones(d, major));
      expect(t[0]).toBeGreaterThan(t[1]);
      expect(t[1]).toBeGreaterThan(t[2]);
      expect(t[0] - t[2]).toBeLessThanOrEqual(5); // two scale steps
    }
  });

  it('resolves each unstable note by a step to the home chord', () => {
    for (const d of [2, 4, 6, 7]) {
      const to = resolutionSemitones(d, resolutionDegree(d)!, major);
      expect(Math.abs(to - placedSemitones(d, major))).toBeLessThanOrEqual(2);
      expect([0, 4, 7, 12, -5, -8, -12]).toContain(to);
    }
    expect(resolutionSemitones(7, 8, major)).toBe(0); // B3 up to C4
  });
});

describe('All Seven Notes, in steps that add notes', () => {
  const all = CURRICULUM.find((l) => l.id === 'ton_stable_unstable_all')!;
  const tonic = CURRICULUM.find((l) => l.id === 'ton_is_tonic')!;
  const stepped = CURRICULUM.find((l) => l.id === 'ton_stable_unstable')!;

  it('has three steps, and asks only the current step\'s notes', () => {
    expect(rampLength(all)).toBe(3);
    expect(rampLength(stepped)).toBe(3);
    expect(rampLength(tonic)).toBeNull();
    expect(stepItems(all, 1).slice().sort()).toEqual(['1', '3', '4', '5', '7']);
    expect(stepItems(all, 2)).toContain('2');
    expect(stepItems(all, 2)).not.toContain('6');
    expect(stepItems(all, 3)).toHaveLength(7);
    expect(stepItems(all)).toHaveLength(7); // reviews and mixed practice: every note
    expect(stepItems(stepped, 1)).toEqual(stepped.items);
  });

  it('asks "rest or lean?" with Stable and Unstable at every step, never "finished?"', () => {
    for (const step of [1, 2, 3] as const) {
      expect(degreePrompt(all, step)).toBe('Does the note rest or lean?');
      expect(rampAnswerLabel(all, 'stable', step, () => 'Stable')).toBe('Stable');
    }
    expect(degreePrompt(all)).toBe('Does the note rest or lean?');
    expect(degreePrompt(stepped, 1)).toBe('Does the tune sound finished?');
    expect(rampAnswerLabel(stepped, 'stable', 1, () => 'Stable')).toBe('Finished');
    expect(degreePrompt(tonic)).toBe('Is the last note home?');
  });

  it('says which step, and what changed', () => {
    expect(rampStepLine(all, 1, null)).toBe('Step 1 of 3: 1, 3 and 5 against 4 and 7');
    expect(rampStepLine(all, 2, 'up')).toBe('Three in a row. Now every note but 6.');
    expect(rampStepLine(all, 1, 'down')).toBe('Back to 1, 3 and 5 against 4 and 7 for a moment.');
    expect(rampStepLine(stepped, 1, null)).toBe('Step 1 of 3');
  });
});

describe('notes clear of the home chord', () => {
  const major = [0, 2, 4, 5, 7, 9, 11];
  const minor = [0, 2, 3, 5, 7, 8, 10];

  it('never sounds a pitch the chord holds, and puts every note above the chord', () => {
    for (const [scale, chord] of [[major, [-12, -8, -5, 0]], [minor, [-12, -9, -5, 0]]] as const) {
      for (let d = 1; d <= 7; d++) {
        const at = clearPlacedSemitones(d, scale);
        expect(chord).not.toContain(at);
        // Above the chord's top note and within an octave of it, for stable and unstable alike.
        expect(at).toBeGreaterThan(0);
        expect(at).toBeLessThanOrEqual(12);
      }
    }
    expect([1, 2, 3, 4, 5, 6, 7].map((d) => clearPlacedSemitones(d, major))).toEqual([12, 2, 4, 5, 7, 9, 11]);
    expect([1, 2, 3, 4, 5, 6, 7].map((d) => placedSemitones(d, major))).toEqual([0, 2, 4, 5, -5, -3, -1]);
  });

  it('puts the note that leans onto a stable one a step from it', () => {
    expect(neighbourSemitones(1, 12, major)).toBe(11); // 7 up to 1
    expect(neighbourSemitones(1, 0, major)).toBe(-1);
    expect(neighbourSemitones(3, 4, major)).toBe(5); // 4 down to 3
    expect(neighbourSemitones(5, 7, major)).toBe(9); // 6 down to 5
  });
});

describe('the way home', () => {
  const major = [0, 2, 4, 5, 7, 9, 11];

  it('walks by step from where the note was played to home', () => {
    expect(walkHomeSemitones(1, major)).toEqual([0]);
    expect(walkHomeSemitones(2, major)).toEqual([2, 0]);
    expect(walkHomeSemitones(4, major)).toEqual([5, 4, 2, 0]);
    expect(walkHomeSemitones(5, major)).toEqual([-5, -3, -1, 0]);
    expect(walkHomeSemitones(7, major)).toEqual([-1, 0]);
    for (let d = 1; d <= 7; d++) {
      const w = walkHomeSemitones(d, major);
      expect(w[0]).toBe(placedSemitones(d, major));
      expect(w.slice(-1)[0]).toBe(0);
      for (let i = 1; i < w.length; i++) expect(Math.abs(w[i] - w[i - 1])).toBeLessThanOrEqual(2);
    }
  });
});
