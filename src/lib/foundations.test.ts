import { describe, expect, it } from 'vitest';
import { higherLowerSemis, sameDiffSemis } from './foundations';

const sizes = (f: (i: number, r: () => number) => number, from: number, to: number) => {
  const out = new Set<number>();
  // Every pair of draws (the size, then the direction), so they vary independently.
  for (let i = from; i <= to; i++) for (let a = 0; a < 1; a += 0.1) for (let b = 0; b < 1; b += 0.1) {
    const draws = [a, b];
    out.add(f(i, () => draws.shift() ?? 0));
  }
  return [...out].sort((a, b) => a - b);
};

describe('the Foundations gaps', () => {
  it('Same or Different narrows from a whole tone to half a semitone, either way', () => {
    expect(sameDiffSemis('same', 9, 12)).toBe(0);
    expect(sizes((i, r) => sameDiffSemis('different', i, 12, r), 0, 3)).toEqual([-2, 2]);
    expect(sizes((i, r) => sameDiffSemis('different', i, 12, r), 4, 7)).toEqual([-1, 1]);
    expect(sizes((i, r) => sameDiffSemis('different', i, 12, r), 8, 11)).toEqual([-1, -0.5, 0.5, 1]);
  });

  it('narrows by thirds of the lesson, however long it is', () => {
    expect(sizes((i, r) => higherLowerSemis('higher', i, 8, r), 0, 2)).toEqual([4, 5, 6, 7]);
    expect(sizes((i, r) => higherLowerSemis('higher', i, 8, r), 3, 5)).toEqual([2, 3]);
    expect(sizes((i, r) => higherLowerSemis('higher', i, 8, r), 6, 7)).toEqual([1, 2]);
  });

  it('Higher or Lower goes from wide leaps down to a semitone, signed by the answer', () => {
    expect(sizes((i, r) => higherLowerSemis('higher', i, 12, r), 0, 3)).toEqual([4, 5, 6, 7]);
    expect(sizes((i, r) => higherLowerSemis('lower', i, 12, r), 4, 7)).toEqual([-3, -2]);
    expect(sizes((i, r) => higherLowerSemis('higher', i, 12, r), 8, 11)).toEqual([1, 2]);
  });
});
