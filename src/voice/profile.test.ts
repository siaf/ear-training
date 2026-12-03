import { describe, expect, it } from 'vitest';
import {
  LANES,
  comfort,
  dayKey,
  finishTuneUp,
  laneCents,
  makeRange,
  measureNow,
  measureThen,
  need,
  newProfile,
  record,
  recordSong,
  setRange,
  singingStreak,
  skillViews,
  stepLane,
  tendency,
  tunedUpToday,
  type VoiceProfile,
} from './profile';

const DAY = 86_400_000;
const T0 = new Date(2026, 11, 1, 12).getTime();

/** `n` readings of one measure on day `d`. */
function readings(p: VoiceProfile, d: number, measure: 'accuracy' | 'bias' | 'self', value: number, n = 5): VoiceProfile {
  for (let i = 0; i < n; i++) p = record(p, { [measure]: value }, T0 + d * DAY);
  return p;
}

describe('range', () => {
  it('rounds a measured range to whole notes and keeps home inside it', () => {
    const r = makeRange(50.2, 43.4, 62.8, T0);
    expect(r).toMatchObject({ low: 43, high: 63, home: 50 });
    expect(makeRange(40, 44, 60, T0).home).toBe(40); // a hum below the slide still counts as sung
  });

  it('falls back to the notes around the hum when the slides found too little', () => {
    const r = makeRange(57, 56.5, 57.5, T0);
    expect(r.low).toBe(55);
    expect(r.high).toBe(62);
    expect(r.home).toBe(57);
  });

  it('leaves the very ends of a wide range out of the exercises', () => {
    expect(comfort(makeRange(50, 43, 62, T0))).toEqual({ low: 44, high: 61 });
    expect(comfort(makeRange(57, null, null, T0))).toEqual({ low: 55, high: 62 });
  });

  it('remembers the first range measured', () => {
    let p = setRange(newProfile(), makeRange(50, 45, 60, T0));
    p = setRange(p, makeRange(50, 43, 64, T0 + DAY));
    expect(p.firstRange).toEqual({ low: 45, high: 60 });
    expect(p.range?.high).toBe(64);
  });
});

describe('record and the measures', () => {
  it('keeps one log per day', () => {
    let p = record(newProfile(), { accuracy: 40 }, T0);
    p = record(p, { accuracy: 60 }, T0 + 1000);
    p = record(p, { accuracy: 20 }, T0 + DAY);
    expect(p.days.map((d) => d.day)).toEqual([dayKey(T0), dayKey(T0 + DAY)]);
    expect(p.days[0].rounds).toBe(2);
    expect(p.days[0].m.accuracy).toEqual([100, 2]);
  });

  it('does not change the profile it was given', () => {
    const before = record(newProfile(), { accuracy: 40 }, T0);
    const copy = JSON.stringify(before);
    record(before, { accuracy: 90 }, T0 + 5);
    expect(JSON.stringify(before)).toBe(copy);
  });

  it('shows no number until there are enough readings', () => {
    const p = readings(newProfile(), 0, 'accuracy', 50, 3);
    expect(measureNow(p, 'accuracy')).toBeNull();
    expect(measureNow(readings(p, 0, 'accuracy', 50, 1), 'accuracy')).toBe(50);
  });

  it('compares the latest days with the first, and only when they are different days', () => {
    let p = readings(newProfile(), 0, 'accuracy', 80);
    expect(measureThen(p, 'accuracy')).toBeNull(); // one day: nothing to compare
    p = readings(p, 3, 'accuracy', 60);
    p = readings(p, 9, 'accuracy', 30);
    expect(measureNow(p, 'accuracy')).toBe(30);
    expect(measureThen(p, 'accuracy')).toBe(80);
  });

  it('reads out skills in words, with where they started', () => {
    let p = readings(newProfile(), 0, 'accuracy', 80);
    p = readings(p, 5, 'accuracy', 28);
    const pitch = skillViews(p).find((s) => s.key === 'pitch');
    expect(pitch).toMatchObject({ level: 'solid', text: 'within 28¢', was: 'was within 80¢' });
    expect(skillViews(p).find((s) => s.key === 'steady')).toMatchObject({ level: 'unknown', text: 'not measured yet' });
  });

  it('ranks need: a beginner reading needs more than a strong one, unmeasured sits between', () => {
    const weak = readings(newProfile(), 0, 'accuracy', 100);
    const strong = readings(newProfile(), 0, 'accuracy', 15);
    expect(need(weak, 'pitch')).toBeGreaterThan(need(newProfile(), 'pitch'));
    expect(need(newProfile(), 'pitch')).toBeGreaterThan(need(strong, 'pitch'));
    expect(need(strong, 'pitch')).toBe(0);
  });

  it('says which way a voice leans', () => {
    expect(tendency(newProfile())).toBeNull();
    expect(tendency(readings(newProfile(), 0, 'bias', -3))).toBe('no lean either way');
    expect(tendency(readings(newProfile(), 0, 'bias', -24))).toBe('a little flat (24¢)');
    expect(tendency(readings(newProfile(), 0, 'bias', 12))).toBe('a touch sharp (12¢)');
  });
});

describe('the lane', () => {
  it('narrows after three matches already inside the next lane', () => {
    let p = newProfile();
    expect(laneCents(p)).toBe(100);
    let changed: number | null = null;
    for (let i = 0; i < 3; i++) ({ profile: p, changedTo: changed } = stepLane(p, true, 30));
    expect(changed).toBe(80);
    expect(laneCents(p)).toBe(80);
  });

  it('does not narrow on matches that only just made it', () => {
    let p = newProfile();
    for (let i = 0; i < 6; i++) p = stepLane(p, true, 95).profile;
    expect(laneCents(p)).toBe(100);
  });

  it('widens after three misses in a row, and never past the widest', () => {
    let p = { ...newProfile(), lane: 2 };
    for (let i = 0; i < 3; i++) p = stepLane(p, false, 120).profile;
    expect(laneCents(p)).toBe(LANES[1]);
    let q = newProfile();
    for (let i = 0; i < 9; i++) q = stepLane(q, false, 300).profile;
    expect(laneCents(q)).toBe(100);
  });

  it('stops at the narrowest', () => {
    let p = { ...newProfile(), lane: LANES.length - 1 };
    for (let i = 0; i < 5; i++) p = stepLane(p, true, 2).profile;
    expect(laneCents(p)).toBe(30);
  });
});

describe('days', () => {
  it('counts a tune-up once a day', () => {
    let p = finishTuneUp(newProfile(), T0);
    p = finishTuneUp(p, T0 + 60_000);
    expect(p.tuneUps).toHaveLength(1);
    expect(tunedUpToday(p, T0 + 3_600_000)).toBe(true);
    expect(tunedUpToday(p, T0 + DAY)).toBe(false);
  });

  it('counts days in a row, allowing for today not sung yet', () => {
    let p = record(newProfile(), { accuracy: 1 }, T0);
    p = record(p, { accuracy: 1 }, T0 + DAY);
    p = record(p, { accuracy: 1 }, T0 + 2 * DAY);
    expect(singingStreak(p, T0 + 2 * DAY)).toBe(3);
    expect(singingStreak(p, T0 + 3 * DAY)).toBe(3);
    expect(singingStreak(p, T0 + 4 * DAY)).toBe(0);
  });

  it('keeps the best score for a song', () => {
    let p = recordSong(newProfile(), 'twinkle', 0.6);
    p = recordSong(p, 'twinkle', 0.5);
    expect(p.songs.twinkle).toEqual({ best: 0.6, plays: 2 });
  });
});
