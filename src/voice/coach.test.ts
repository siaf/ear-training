import { describe, expect, it } from 'vitest';
import { advanceSong, drill, followUp, pickFocus, pickNote, planTuneUp, songRound, songRounds, todayCopy } from './coach';
import { comfort, makeRange, newProfile, record, setRange, type Measure, type VoiceProfile } from './profile';
import { createRun, roundExtent, type RoundResult, type RoundSpec } from './rounds';
import { SONGS } from './songs';

const T0 = new Date(2026, 11, 1, 12).getTime();
const range = makeRange(50, 43, 62, T0); // G2–D4, humming on D3

/** A learner with a range and these readings (five of each). */
function learner(measures: Partial<Record<Measure, number>> = {}): VoiceProfile {
  let p = setRange(newProfile(), range);
  for (let i = 0; i < 5; i++) p = record(p, measures, T0);
  return p;
}

/** A fixed sequence standing in for Math.random. */
const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]; };

describe('pickFocus', () => {
  it('starts with finding the note, and stays there until roughly in tune', () => {
    expect(pickFocus(newProfile())).toBe('pitch');
    expect(pickFocus(learner({ accuracy: 90, wobble: 40, onset: 120 }))).toBe('pitch');
  });

  it('then brings in skills that have never been measured', () => {
    expect(pickFocus(learner({ accuracy: 40 }))).toBe('steady');
    expect(pickFocus(learner({ accuracy: 40, wobble: 10 }))).toBe('start');
    expect(pickFocus(learner({ accuracy: 40, wobble: 10, onset: 30 }))).toBe('ear');
  });

  it('then works on whichever needs most', () => {
    expect(pickFocus(learner({ accuracy: 30, wobble: 10, onset: 110, self: 0.9 }))).toBe('start');
    expect(pickFocus(learner({ accuracy: 30, wobble: 40, onset: 40, self: 0.9 }))).toBe('steady');
    expect(pickFocus(learner({ accuracy: 30, wobble: 10, onset: 30, self: 0.4 }))).toBe('ear');
  });

  it('says what today is about', () => {
    expect(todayCopy(learner({ accuracy: 30, wobble: 10, onset: 110, self: 0.9 }))).toMatchObject({ focus: 'start', title: 'Clean starts' });
  });
});

describe('pickNote', () => {
  it('stays near home for a new singer and inside the comfortable range for everyone', () => {
    const { low, high } = comfort(range);
    for (let i = 0; i < 50; i++) {
      const near = pickNote(range, 2, null, Math.random);
      expect(Math.abs(near - 50)).toBeLessThanOrEqual(2);
      const anywhere = pickNote(range, 24, null, Math.random);
      expect(anywhere).toBeGreaterThanOrEqual(low);
      expect(anywhere).toBeLessThanOrEqual(high);
    }
  });

  it('never asks the same note twice running', () => {
    for (let i = 0; i < 50; i++) expect(pickNote(range, 1, 50, Math.random)).not.toBe(50);
  });
});

describe('planTuneUp', () => {
  it('is empty until the range is known', () => {
    expect(planTuneUp(newProfile())).toEqual([]);
  });

  it('warms up, starts on the home note, works the focus, and ends on a song line', () => {
    const plan = planTuneUp(learner({ accuracy: 40 }), seq(0.1, 0.9, 0.5));
    expect(plan[0].kind).toBe('slide');
    expect(plan[1]).toMatchObject({ kind: 'echo', target: 50 });
    expect(plan.slice(2, 5).map((r) => r.kind)).toEqual(['steady', 'steady', 'steady']);
    expect(plan[5].kind).toBe('blind');
    expect(plan[6]).toMatchObject({ kind: 'phrase', songId: 'ode_to_joy', phrase: 0 });
  });

  it('keeps a new singer on note-matching, near home', () => {
    const plan = planTuneUp(learner(), Math.random);
    expect(plan.slice(1, 6).every((r) => r.kind === 'echo')).toBe(true);
    for (const r of plan.slice(1, 6)) {
      if (r.kind === 'echo') expect(Math.abs(r.target - 50)).toBeLessThanOrEqual(2);
    }
  });

  it('asks only for notes the learner can sing, and every round can be built', () => {
    const { low, high } = comfort(range);
    for (const p of [learner(), learner({ accuracy: 30, wobble: 10, onset: 110, self: 0.9 })]) {
      for (let i = 0; i < 20; i++) {
        for (const spec of planTuneUp(p, Math.random)) {
          const [lo, hi] = roundExtent(spec);
          expect(lo).toBeGreaterThanOrEqual(low);
          expect(hi).toBeLessThanOrEqual(high);
          expect(() => createRun(spec).view(0)).not.toThrow();
        }
      }
    }
  });

  it('uses the learner’s own lane', () => {
    const p = { ...learner({ accuracy: 30 }), lane: 3 };
    const echo = planTuneUp(p)[1];
    expect(echo.kind === 'echo' && echo.lane).toBe(50);
  });
});

describe('songs', () => {
  it('walks the songbook a line at a time, then on to the next song', () => {
    let p = learner();
    const lines = SONGS[0].phrases.length;
    for (let i = 0; i < lines - 1; i++) p = advanceSong(p);
    expect(p.song).toEqual({ id: SONGS[0].id, phrase: lines - 1 });
    p = advanceSong(p);
    expect(p.song).toEqual({ id: SONGS[1].id, phrase: 0 });
  });

  it('puts each song in the learner’s key, the same for every line', () => {
    for (const song of SONGS) {
      const rounds = songRounds(song.id, learner());
      expect(rounds).toHaveLength(song.phrases.length);
      const keys = new Set(rounds.map((r) => (r.kind === 'phrase' ? r.key : null)));
      expect(keys.size).toBe(1);
    }
    expect(songRound(newProfile())).toBeNull();
  });

  it('never grades a song more tightly than half a semitone', () => {
    const r = songRound({ ...learner(), lane: 5 });
    expect(r?.kind === 'phrase' && r.lane).toBe(50);
  });
});

describe('drill', () => {
  it('builds a set for every kind of round', () => {
    const p = learner({ accuracy: 30 });
    for (const kind of ['echo', 'blind', 'landing', 'steady', 'slide', 'steps', 'phrase'] as const) {
      const set = drill(kind, p);
      expect(set.length, kind).toBeGreaterThan(0);
      expect(set.every((r) => r.kind === kind)).toBe(true);
    }
    expect(drill('echo', p)[0]).toMatchObject({ target: 50 });
    expect(drill('steps', p)[0]).toMatchObject({ notes: [50, 52] });
  });
});

describe('followUp: teaching where it went wrong', () => {
  const miss = (over: Partial<RoundResult>): RoundResult => ({
    kind: 'echo', heard: true, passed: false, score: 0, headline: '', detail: null, measures: {}, cents: -200, ...over,
  });

  it('brings a missed note back once, wider, with coaching to slide', () => {
    const spec: RoundSpec = { kind: 'echo', target: 52, lane: 50 };
    const next = followUp(spec, miss({}));
    expect(next).toEqual([{ kind: 'echo', target: 52, lane: 100, assist: true }]);
    expect(followUp(next[0], miss({}))).toEqual([]);
    expect(followUp(spec, miss({ passed: true }))).toEqual([]);
  });

  it('does nothing when the mic heard no singing: that is not a pitch problem', () => {
    expect(followUp({ kind: 'echo', target: 52, lane: 50 }, miss({ heard: false }))).toEqual([]);
  });

  it('turns a slipped note in a song into its own jump, then the line again', () => {
    const spec: RoundSpec = { kind: 'phrase', songId: 'twinkle', phrase: 0, key: 50, lane: 50 };
    const next = followUp(spec, miss({ kind: 'phrase', trouble: 2 }));
    expect(next[0]).toEqual({ kind: 'steps', notes: [50, 57], lane: 50, from: 'twin' });
    expect(next[1]).toEqual({ ...spec, again: true });
    // The second go at the line doesn't loop.
    expect(followUp(next[1], miss({ kind: 'phrase', trouble: 2 }))).toEqual([]);
    expect(followUp(spec, miss({ kind: 'phrase', trouble: null }))).toEqual([]);
  });
});
