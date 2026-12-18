import { describe, expect, it } from 'vitest';
import { voiceLead } from './voiceLeading';

const triad = (root: number, third = 4) => [root % 12, (root + third) % 12, (root + 7) % 12];
const halfCadence = (key: number) => [triad(key), triad(key + 5), triad(key + 2, 3), triad(key + 7)]; // I IV ii V

describe('voice leading', () => {
  it('keeps every chord its own notes, with the root in the bass', () => {
    const chords = halfCadence(7); // G
    voiceLead(chords).forEach((v, i) => {
      expect(v[0] % 12).toBe(chords[i][0]);
      expect(new Set(v.map((m) => m % 12))).toEqual(new Set(chords[i]));
    });
  });

  it('never jumps: upper voices move at most a few semitones, in every key', () => {
    for (let key = 0; key < 12; key++) {
      const v = voiceLead(halfCadence(key));
      for (let i = 1; i < v.length; i++) {
        for (let n = 1; n < 4; n++) expect(Math.abs(v[i][n] - v[i - 1][n])).toBeLessThanOrEqual(5);
        expect(Math.abs(v[i][0] - v[i - 1][0])).toBeLessThanOrEqual(7);
      }
      // Around E4 throughout: no voice above A5 or below E2.
      expect(Math.max(...v.flat())).toBeLessThanOrEqual(81);
      expect(Math.min(...v.flat())).toBeGreaterThanOrEqual(40);
    }
  });
});
