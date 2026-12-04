import { describe, expect, it } from 'vitest';
import {
  analyzeHold,
  analyzeNotes,
  createSmoother,
  firstVoiceAt,
  foldToward,
  nearTo,
  followShare,
  hzToMidi,
  midiName,
  midiToHz,
  sing,
  sustainedRange,
} from './trace';

describe('pitch arithmetic', () => {
  it('names notes and converts both ways', () => {
    expect(midiName(69)).toBe('A4');
    expect(midiName(60)).toBe('C4');
    expect(midiName(61, false)).toBe('C#');
    expect(hzToMidi(440)).toBeCloseTo(69);
    expect(midiToHz(57)).toBeCloseTo(220);
  });

  it('folds a note to the octave nearest the target', () => {
    expect(foldToward(72.3, 60)).toBeCloseTo(60.3);
    expect(foldToward(47.8, 60)).toBeCloseTo(59.8);
    expect(foldToward(55, 60)).toBe(55); // a fourth below stays below
    expect(foldToward(67, 60)).toBe(55); // a fifth above is nearer as a fourth below
  });
});

describe('createSmoother', () => {
  it('pulls a brief octave misreading back to the note', () => {
    const s = createSmoother();
    const out: Array<number | null> = [];
    for (let i = 0; i < 10; i++) out.push(s.push(220, i * 16));
    for (let i = 10; i < 13; i++) out.push(s.push(440, i * 16)); // three frames an octave up
    for (let i = 13; i < 20; i++) out.push(s.push(220, i * 16));
    for (const m of out) expect(m).toBeCloseTo(57, 1);
  });

  it('accepts an octave leap that lasts', () => {
    const s = createSmoother();
    let last: number | null = null;
    for (let i = 0; i < 10; i++) s.push(220, i * 16);
    for (let i = 10; i < 40; i++) last = s.push(440, i * 16);
    expect(last).toBeCloseTo(69, 1);
  });

  it('drops a single-frame spike', () => {
    const s = createSmoother();
    const out: Array<number | null> = [];
    for (let i = 0; i < 6; i++) out.push(s.push(220, i * 16));
    out.push(s.push(300, 6 * 16));
    out.push(s.push(220, 7 * 16));
    expect(out[6]).toBeCloseTo(57, 1);
    expect(out[7]).toBeCloseTo(57, 1);
  });

  it('gives silence as null', () => {
    const s = createSmoother();
    expect(s.push(null, 0)).toBeNull();
  });
});

describe('analyzeHold', () => {
  it('measures a note sung in tune from the start', () => {
    const h = analyzeHold(sing([{ midi: null, ms: 300 }, { midi: 60.1, ms: 2000 }]), 60, 50);
    expect(h.onsetCents).toBeCloseTo(10, 0);
    expect(h.settledCents).toBeCloseTo(10, 0);
    expect(h.lockMs).toBeLessThan(50);
    expect(h.inLaneShare).toBe(1);
    expect(h.wobbleCents).toBeLessThan(1);
    expect(Math.abs(h.driftCentsPerSec ?? 99)).toBeLessThan(1);
  });

  it('sees a scoop: starting under the note and sliding up to it', () => {
    const points = sing([{ midi: 59, ms: 250 }, { midi: 59, toMidi: 60, ms: 350 }, { midi: 60, ms: 1500 }]);
    const h = analyzeHold(points, 60, 50);
    expect(h.onsetCents).toBeLessThan(-80);
    expect(Math.abs(h.settledCents ?? 99)).toBeLessThan(5);
    expect(h.lockMs).toBeGreaterThan(350);
    expect(h.lockMs).toBeLessThan(650);
  });

  it('counts any octave of the note as the note', () => {
    const h = analyzeHold(sing([{ midi: 48.2, ms: 1500 }]), 60, 50);
    expect(h.settledCents).toBeCloseTo(20, 0);
  });

  it('measures drift and wobble apart', () => {
    // Falls 30 cents a second for 4 seconds, with a slow ±14-cent waver on top (once a second).
    const points = sing([{ midi: 60.3, toMidi: 59.1, ms: 4000 }]).map((p) => ({
      t: p.t,
      midi: (p.midi as number) + 0.14 * Math.sin((2 * Math.PI * p.t) / 1000),
    }));
    const h = analyzeHold(points, 60, 50);
    expect(h.driftCentsPerSec).toBeGreaterThan(-36);
    expect(h.driftCentsPerSec).toBeLessThan(-24);
    expect(h.wobbleCents).toBeGreaterThan(7);
    expect(h.wobbleCents).toBeLessThan(11);
  });

  it('does not call vibrato unsteady, or out of the band', () => {
    // A trained voice: ±60 cents, 5.5 times a second, centred 10 cents sharp.
    const vibrato = sing([{ midi: 60.1, ms: 4000 }]).map((p) => ({
      t: p.t,
      midi: (p.midi as number) + 0.6 * Math.sin((2 * Math.PI * 5.5 * p.t) / 1000),
    }));
    const h = analyzeHold(vibrato, 60, 50);
    expect(h.wobbleCents).toBeLessThan(12);
    expect(h.inLaneShare).toBeGreaterThan(0.95);
    expect(Math.abs((h.settledCents as number) - 10)).toBeLessThan(15);
  });

  it('measures the start on the first sixth of a second, so a scoop is not a clean start', () => {
    // 150 cents under, arriving in 300 ms.
    const scoop = sing([{ midi: 58.5, toMidi: 60, ms: 300 }, { midi: 60, ms: 1500 }]);
    expect(analyzeHold(scoop, 60, 50).onsetCents).toBeLessThan(-70);
  });

  it('reports nothing for silence, and ignores a click before the note', () => {
    expect(analyzeHold(sing([{ midi: null, ms: 1000 }]), 60, 50).settledCents).toBeNull();
    const points = sing([{ midi: 70, ms: 40 }, { midi: null, ms: 400 }, { midi: 60, ms: 1500 }]);
    expect(firstVoiceAt(points)).toBeGreaterThanOrEqual(430);
    expect(analyzeHold(points, 60, 50).onsetCents).toBeCloseTo(0, 0);
  });

  it('reports where the voice ended up, not the hunt on the way there', () => {
    // Two semitones low for a second, one low for half, then on the note.
    const hunt = sing([{ midi: 58, ms: 1000 }, { midi: 59, ms: 500 }, { midi: 60.05, ms: 1000 }]);
    const h = analyzeHold(hunt, 60, 50);
    expect(h.settledCents).toBeCloseTo(5, 0);
    expect(h.onsetCents).toBeCloseTo(-200, 0);
  });

  it('reads a note within a sixth where it was sung, and further out as another octave', () => {
    expect(nearTo(54, 60)).toBe(54); // a tritone low is low, not "a tritone high"
    expect(nearTo(52.97, 60)).toBe(52.97); // stayed put while the tune jumped a fifth
    expect(nearTo(51, 60)).toBe(51);
    expect(nearTo(50, 60)).toBe(62); // a minor seventh below: read as a step above
    expect(nearTo(48.3, 60)).toBeCloseTo(60.3);
    expect(analyzeHold(sing([{ midi: 54, ms: 1500 }]), 60, 50).settledCents).toBeCloseTo(-600, 0);
  });

  it('never locks when the note is never reached', () => {
    const h = analyzeHold(sing([{ midi: 58, ms: 2000 }]), 60, 50);
    expect(h.lockMs).toBeNull();
    expect(h.inLaneShare).toBe(0);
    expect(h.settledCents).toBeCloseTo(-200, 0);
  });
});

describe('analyzeNotes', () => {
  const notes = [
    { midi: 60, startMs: 0, endMs: 700 },
    { midi: 62, startMs: 700, endMs: 1400 },
    { midi: 64, startMs: 1400, endMs: 2100 },
  ];

  it('grades each note of a phrase sung in time', () => {
    const points = sing([{ midi: 60.05, ms: 820 }, { midi: 61.2, ms: 700 }, { midi: 64, ms: 700 }]);
    const r = analyzeNotes(points, notes, 50);
    expect(r[0].hit).toBe(true);
    expect(r[1].hit).toBe(false);
    expect(r[1].cents).toBeCloseTo(-80, 0);
    expect(r[2].hit).toBe(true);
  });

  it('forgives coming in late', () => {
    const points = sing([{ midi: null, ms: 300 }, { midi: 60, ms: 700 }, { midi: 62, ms: 700 }, { midi: 64, ms: 900 }]);
    expect(analyzeNotes(points, notes, 50).every((n) => n.hit)).toBe(true);
  });

  it('marks a silent note as missed and a passing note as ungraded', () => {
    const r = analyzeNotes(sing([{ midi: 60, ms: 820 }, { midi: null, ms: 1400 }]), notes, 50);
    expect(r[1]).toMatchObject({ cents: null, hit: false, graded: true });
    const quick = analyzeNotes([], [{ midi: 60, startMs: 0, endMs: 180 }], 50);
    expect(quick[0].graded).toBe(false);
  });
});

describe('followShare', () => {
  const line = (t: number) => (t < 0 || t > 4000 ? null : 55 + (t / 4000) * 8);

  it('is near 1 for a voice on the line and near 0 for a voice that stays put', () => {
    expect(followShare(sing([{ midi: 55, toMidi: 63, ms: 4000 }]), line, 1.5)).toBeGreaterThan(0.95);
    expect(followShare(sing([{ midi: 48, ms: 4000 }]), line, 1.5)).toBe(0);
  });

  it('counts silence against the singer', () => {
    const half = sing([{ midi: 55, toMidi: 59, ms: 2000 }, { midi: null, ms: 2000 }]);
    expect(followShare(half, line, 1.5)).toBeCloseTo(0.5, 1);
  });
});

describe('sustainedRange', () => {
  it('finds the ends of a slide, a little inside the extremes', () => {
    const r = sustainedRange(sing([{ midi: 57, toMidi: 45, ms: 3000 }, { midi: 45, ms: 500 }]));
    expect(r?.low).toBeCloseTo(45, 0);
    expect(r?.high).toBeGreaterThan(55.5);
  });

  it('ignores a squeak too short to be a sung note', () => {
    const r = sustainedRange(sing([{ midi: 57, ms: 1000 }, { midi: 80, ms: 60 }, { midi: 57, ms: 1000 }]));
    expect(r?.high).toBeCloseTo(57, 0);
  });

  it('is null when nothing was sung', () => {
    expect(sustainedRange(sing([{ midi: null, ms: 1000 }]))).toBeNull();
  });
});
