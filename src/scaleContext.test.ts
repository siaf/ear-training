import { describe, expect, it } from 'vitest';
import {
  filterDiatonicItems,
  getDiatonicIntervals,
  getDiatonicSevenths,
  getDiatonicTriads,
} from './scaleContext';

describe('getDiatonicIntervals', () => {
  it('includes the common intervals found in the major scale', () => {
    const intervals = getDiatonicIntervals();
    expect(intervals).toContain('perfect_5th');
    expect(intervals).toContain('major_3rd');
    expect(intervals).toContain('minor_7th');
    expect(intervals).toContain('tritone'); // 4 to 7. The tritone lessons need it.
  });
});

describe('getDiatonicTriads', () => {
  it('produces C-major diatonic triads for root C', () => {
    const triads = getDiatonicTriads('C');
    expect(triads).toEqual([
      { root: 'C', type: 'major' },
      { root: 'D', type: 'minor' },
      { root: 'E', type: 'minor' },
      { root: 'F', type: 'major' },
      { root: 'G', type: 'major' },
      { root: 'A', type: 'minor' },
      { root: 'B', type: 'diminished' },
    ]);
  });

  it('transposes correctly for root G', () => {
    const triads = getDiatonicTriads('G');
    expect(triads[0]).toEqual({ root: 'G', type: 'major' }); // I
    expect(triads[4]).toEqual({ root: 'D', type: 'major' }); // V
    expect(triads[6]).toEqual({ root: 'F#', type: 'diminished' }); // vii°
  });
});

describe('getDiatonicSevenths', () => {
  it('produces C-major diatonic seventh chords', () => {
    const chords = getDiatonicSevenths('C');
    expect(chords[0]).toEqual({ root: 'C', type: 'major_7' });   // Imaj7
    expect(chords[4]).toEqual({ root: 'G', type: 'dominant_7' }); // V7
    expect(chords[6]).toEqual({ root: 'B', type: 'half_diminished_7' });
  });
});

describe('filterDiatonicItems', () => {
  it('filters triads by type AND scale degree', () => {
    const items = ['major', 'minor'];
    const result = filterDiatonicItems(items, 'triad', 'C', [0, 4]);
    // I (C major) and V (G major) — both major in C
    expect(result).toEqual([
      { root: 'C', type: 'major' },
      { root: 'G', type: 'major' },
    ]);
  });

  it('filters seventh chords by type AND scale degree', () => {
    const items = ['dominant_7'];
    const result = filterDiatonicItems(items, 'seventh_chord', 'C', [4]);
    expect(result).toEqual([{ root: 'G', type: 'dominant_7' }]);
  });

  it('returns empty when no degree matches the item type', () => {
    const items = ['major'];
    // ii (D minor) — no major chord on degree 1
    const result = filterDiatonicItems(items, 'triad', 'C', [1]);
    expect(result).toEqual([]);
  });

  it('for intervals, generates roots limited to allowed degrees', () => {
    const items = ['perfect_5th'];
    const result = filterDiatonicItems(items, 'interval', 'C', [0]);
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('perfect_5th');
    expect(result[0].root).toBe('C');
  });

  it('returns modes as-is with the scale root', () => {
    const items = ['ionian', 'dorian'];
    const result = filterDiatonicItems(items, 'mode', 'D');
    expect(result).toEqual([
      { root: 'D', type: 'ionian' },
      { root: 'D', type: 'dorian' },
    ]);
  });
});

describe('interval lessons', () => {
  it('can ask every interval they offer, including the tritone', () => {
    const all = ['minor_2nd', 'major_2nd', 'minor_3rd', 'major_3rd', 'perfect_4th', 'tritone', 'perfect_5th', 'minor_6th', 'major_6th', 'minor_7th', 'major_7th', 'octave'];
    const asked = filterDiatonicItems(all, 'interval', 'C').map((x) => x.type);
    expect(asked.sort()).toEqual(all.slice().sort());
  });

  it('picks interval roots whose other note is in the key too, up and down', () => {
    const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const SEMIS: Record<string, number> = { minor_2nd: 1, major_2nd: 2, minor_3rd: 3, major_3rd: 4, perfect_4th: 5, tritone: 6, perfect_5th: 7, minor_6th: 8, major_6th: 9, minor_7th: 10, major_7th: 11, octave: 12 };
    for (const key of NOTES) {
      const inKey = new Set([0, 2, 4, 5, 7, 9, 11].map((s) => (NOTES.indexOf(key) + s) % 12));
      for (const dir of ['ascending', 'descending'] as const) {
        for (let i = 0; i < 20; i++) {
          for (const { root, type } of filterDiatonicItems(Object.keys(SEMIS), 'interval', key, undefined, dir)) {
            const other = (((NOTES.indexOf(root) + (dir === 'descending' ? -SEMIS[type] : SEMIS[type])) % 12) + 12) % 12;
            expect(inKey.has(NOTES.indexOf(root)), `${key} ${type} ${dir} root ${root}`).toBe(true);
            expect(inKey.has(other), `${key} ${type} ${dir} from ${root}`).toBe(true);
          }
        }
      }
    }
  });
});
