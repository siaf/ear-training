import { describe, expect, it } from 'vitest';
import { resolutionDegree } from './stability';
import {
  nextRamp, placedSemitones, resolutionSemitones, stabilityAnswerLabel, startRamp, tuneSemitones,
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
