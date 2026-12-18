import { describe, expect, it } from 'vitest';
import { CURRICULUM } from '../curriculum';
import { pickDetour } from './detour';

const level = CURRICULUM.find((l) => l.id === 'ton_stable_unstable')!;
const BEFORE = ['found_higher_lower', 'found_same_diff', 'found_beating', 'found_consonance'];

describe('pickDetour', () => {
  it('offers Harmonic 5ths & Octaves after a second failed attempt at Stable or Unstable', () => {
    expect(pickDetour(level, CURRICULUM, BEFORE, 2, false)?.id).toBe('int_harmonic_5ths_octaves');
  });

  it('offers nothing on a first attempt, after a pass, or once the lesson is done', () => {
    expect(pickDetour(level, CURRICULUM, BEFORE, 1, false)).toBeNull();
    expect(pickDetour(level, CURRICULUM, BEFORE, 3, true)).toBeNull();
    expect(pickDetour(level, CURRICULUM, [...BEFORE, 'ton_stable_unstable'], 3, false)).toBeNull();
  });

  it('offers a missing prerequisite of the detour first', () => {
    expect(pickDetour(level, CURRICULUM, ['found_higher_lower'], 2, false)?.id).toBe('found_consonance');
  });

  it('sends a learner stuck on All Seven Notes back to the stepped Stable or Unstable', () => {
    const all = CURRICULUM.find((l) => l.id === 'ton_stable_unstable_all')!;
    const done = [...BEFORE, 'ton_stable_unstable'];
    expect(pickDetour(all, CURRICULUM, done, 2, false)?.id).toBe('ton_stable_unstable');
    expect(pickDetour(all, CURRICULUM, done, 1, false)).toBeNull();
    expect(pickDetour(all, CURRICULUM, [...done, 'ton_stable_unstable_all'], 3, false)).toBeNull();
  });

  it('offers a lesson already done only if this one builds on it', () => {
    expect(pickDetour(level, CURRICULUM, [...BEFORE, 'int_harmonic_5ths_octaves'], 2, false)).toBeNull();
  });

  it('names only lessons that exist and are free', () => {
    for (const l of CURRICULUM.filter((x) => x.detour)) {
      const d = CURRICULUM.find((x) => x.id === l.detour);
      expect(d, l.id).toBeDefined();
      expect(d!.tier, l.id).not.toBe('pro');
      expect(d!.prerequisites ?? [], l.id).not.toContain(l.id);
    }
  });
});
