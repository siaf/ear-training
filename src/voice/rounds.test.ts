import { describe, expect, it } from 'vitest';
import { createRun, curveAt, intervalWords, referenceNotes, roundExtent, slideKeys, type Guess, type RoundSpec, type Run } from './rounds';
import { SONGS, phraseNotes } from './songs';
import { sing, type TracePoint } from './trace';

/** Feeds a run its frames as the player does: each frame, then a look at the clock. */
function play(run: Run, points: TracePoint[], guess?: Guess) {
  let doneAt: number | null = null;
  for (const p of points) {
    run.push(p);
    if (run.view(p.t).done) { doneAt = p.t; break; }
  }
  const end = doneAt ?? points[points.length - 1].t;
  return { doneAt, result: run.finish(end, guess), view: run.view(end) };
}

describe('echo', () => {
  const spec: RoundSpec = { kind: 'echo', target: 57, lane: 50 };

  it('ends as soon as the note has been held in the band', () => {
    const { doneAt, result } = play(createRun(spec), sing([{ midi: null, ms: 400 }, { midi: 57.1, ms: 3000 }]));
    expect(doneAt).toBeGreaterThan(1250);
    expect(doneAt).toBeLessThan(1400);
    expect(result).toMatchObject({ passed: true, heard: true, headline: 'In tune — 10¢ sharp' });
    expect(result.measures.accuracy).toBeCloseTo(10, 0);
    expect(result.measures.bias).toBeCloseTo(10, 0);
  });

  it('takes the note in any octave', () => {
    expect(play(createRun(spec), sing([{ midi: 45, ms: 2000 }])).result.passed).toBe(true);
  });

  it('a short dropout does not break the hold, a wrong note does', () => {
    const dropout = sing([{ midi: 57, ms: 500 }, { midi: null, ms: 80 }, { midi: 57, ms: 600 }]);
    expect(play(createRun(spec), dropout).result.passed).toBe(true);
    const slip = sing([{ midi: 57, ms: 500 }, { midi: 59, ms: 80 }, { midi: 57, ms: 600 }]);
    expect(play(createRun(spec), slip).result.passed).toBe(false);
  });

  it('describes a scoop into the note', () => {
    const { result } = play(createRun(spec), sing([{ midi: 55.8, ms: 300 }, { midi: 55.8, toMidi: 57, ms: 400 }, { midi: 57, ms: 1500 }]));
    expect(result.passed).toBe(true);
    expect(result.detail).toMatch(/came in about a semitone low and slid up/);
    expect(result.measures.onset).toBeGreaterThan(100);
  });

  it('reports the note as held, however long it took to find', () => {
    const hunt = sing([{ midi: 55, ms: 900 }, { midi: 56, ms: 500 }, { midi: 57.1, ms: 1500 }]);
    const { result } = play(createRun(spec), hunt);
    expect(result).toMatchObject({ passed: true, headline: 'In tune — 10¢ sharp' });
    expect(result.measures.accuracy).toBeCloseTo(10, 0);
  });

  it('says how far off and which way to slide after a miss', () => {
    const { result, doneAt } = play(createRun(spec), sing([{ midi: 54, ms: 17_000 }]));
    expect(doneAt).toBeGreaterThan(16_000);
    expect(result).toMatchObject({ passed: false, headline: 'You were about 3 semitones low' });
    expect(result.detail).toMatch(/Slide up slowly/);
    // Three semitones off is a wrong note, not a tuning lean.
    expect(result.measures.bias).toBeUndefined();
    expect(result.measures.accuracy).toBe(300);
  });

  it('gives up on silence and says it did not hear', () => {
    const { result, doneAt } = play(createRun(spec), sing([{ midi: null, ms: 13_000 }]));
    expect(doneAt).toBeGreaterThan(12_000);
    expect(result).toMatchObject({ heard: false, passed: false, headline: 'We didn’t hear you' });
    expect(result.measures).toEqual({});
  });

  it('shows live which way to move', () => {
    const run = createRun(spec);
    for (const p of sing([{ midi: 56, ms: 300 }])) run.push(p);
    expect(run.view(300).hint).toBe('about a semitone low — slide up');
    expect(run.view(300).foldTo).toBe(57);
  });
});

describe('blind', () => {
  const spec: RoundSpec = { kind: 'blind', target: 60, lane: 50 };

  it('hides the line and the band while singing', () => {
    const run = createRun(spec);
    for (const p of sing([{ midi: 60, ms: 500 }])) run.push(p);
    expect(run.view(500)).toMatchObject({ showTrace: false, targets: [], done: false });
  });

  it('passes when the learner says correctly where they were', () => {
    const flat = sing([{ midi: 59.2, ms: 2000 }]);
    const right = play(createRun(spec), flat, 'below').result;
    expect(right).toMatchObject({ truth: 'below', passed: true, headline: 'You were about a semitone low' });
    expect(right.measures.self).toBe(1);
    const wrong = play(createRun(spec), flat, 'on').result;
    expect(wrong.passed).toBe(false);
    expect(wrong.measures.self).toBe(0);
    expect(wrong.detail).toMatch(/You said “on it”/);
  });

  it('counts inside the band as on the note', () => {
    expect(play(createRun(spec), sing([{ midi: 60.3, ms: 2000 }]), 'on').result).toMatchObject({ truth: 'on', passed: true });
  });
});

describe('landing', () => {
  const spec: RoundSpec = { kind: 'landing', target: 60, lane: 50 };

  it('judges the first instant, not where the note ended up', () => {
    const scoop = sing([{ midi: 58.8, ms: 350 }, { midi: 60, ms: 1000 }]);
    const r = play(createRun(spec), scoop).result;
    expect(r.passed).toBe(false);
    expect(r.headline).toBe('You came in about a semitone low');
    expect(r.detail).toMatch(/slid up to it/);
    expect(play(createRun(spec), sing([{ midi: 60.1, ms: 1500 }])).result).toMatchObject({ passed: true });
  });
});

describe('steady', () => {
  const spec: RoundSpec = { kind: 'steady', target: 60, lane: 50, holdMs: 5000 };

  it('passes a note that stays in the band', () => {
    const { result, doneAt } = play(createRun(spec), sing([{ midi: 60.05, ms: 6000 }]));
    expect(doneAt).toBeGreaterThan(4900);
    expect(result.passed).toBe(true);
    expect(result.headline).toMatch(/^Steady — 100%/);
  });

  it('names a note that sinks', () => {
    const r = play(createRun(spec), sing([{ midi: 60.3, toMidi: 59.2, ms: 5500 }])).result;
    expect(r.passed).toBe(false);
    expect(r.detail).toMatch(/You sank about/);
    expect(r.measures.drift).toBeGreaterThan(15);
  });

  it('ends when the singer runs out of breath', () => {
    const { result, doneAt } = play(createRun(spec), sing([{ midi: 60, ms: 2000 }, { midi: null, ms: 3000 }]));
    expect(doneAt).toBeLessThan(3200);
    expect(result).toMatchObject({ passed: false, headline: 'That one stopped early' });
  });
});

describe('slide', () => {
  const spec: RoundSpec = { kind: 'slide', low: 48, high: 60, home: 52, shape: 'hill' };

  it('draws a line that starts and ends at home and reaches both ends of the range', () => {
    const keys = slideKeys(spec);
    const total = keys[keys.length - 1].t;
    const ys: number[] = [];
    for (let t = 0; t <= total; t += 50) ys.push(curveAt(keys, t) as number);
    expect(ys[0]).toBe(52);
    expect(ys[ys.length - 1]).toBeCloseTo(52, 1);
    expect(Math.max(...ys)).toBeCloseTo(60, 0);
    expect(Math.min(...ys)).toBeCloseTo(48, 0);
    // Never faster than a voice can follow: under 7 semitones a second.
    for (let i = 1; i < ys.length; i++) expect(Math.abs(ys[i] - ys[i - 1]) / 0.05).toBeLessThan(7);
    expect(curveAt(keys, total + 1)).toBeNull();
  });

  it('scores how much of the line was followed', () => {
    const run = createRun(spec);
    const keys = slideKeys(spec);
    const total = run.totalMs as number;
    const on: TracePoint[] = [];
    for (let t = 0; t <= total; t += 16) on.push({ t, midi: (curveAt(keys, t) as number) + 0.4 });
    const good = play(run, on);
    expect(good.result.passed).toBe(true);
    expect(good.result.measures.follow).toBeGreaterThan(0.95);

    const flatLine = play(createRun(spec), sing([{ midi: 52, ms: total + 20 }])).result;
    expect(flatLine.passed).toBe(false);
    expect(flatLine.measures.follow).toBeLessThan(0.6);
  });

  it('draws the voice where it is: no octave folding', () => {
    expect(createRun(spec).view(0).foldTo).toBeNull();
  });
});

describe('steps', () => {
  const spec: RoundSpec = { kind: 'steps', notes: [55, 60], lane: 50 };

  it('waits for each note in turn', () => {
    const { result, doneAt } = play(createRun(spec), sing([{ midi: 55, ms: 1200 }, { midi: 60.1, ms: 1200 }]));
    expect(doneAt).toBeGreaterThan(1500);
    expect(result).toMatchObject({ passed: true, headline: 'Both notes in tune' });
    expect(result.detail).toMatch(/a fourth up/);
  });

  it('says whether a missed jump went too far or not far enough', () => {
    const short = play(createRun(spec), sing([{ midi: 55, ms: 800 }, { midi: 58.8, ms: 8000 }])).result;
    expect(short.passed).toBe(false);
    expect(short.headline).toBe('The second note was about a semitone low');
    expect(short.detail).toMatch(/a fourth up\. You didn’t go far enough/);
    const far = play(createRun(spec), sing([{ midi: 55, ms: 800 }, { midi: 61.2, ms: 8000 }])).result;
    expect(far.detail).toMatch(/went too far/);
  });

  it('shows finished notes as blocks and the current one as a band', () => {
    const run = createRun(spec);
    for (const p of sing([{ midi: 55, ms: 600 }])) run.push(p);
    const targets = run.view(600).targets;
    expect(targets[0]).toMatchObject({ midi: 55, state: 'hit' });
    expect(targets[1]).toMatchObject({ midi: 60, state: 'now', endMs: Infinity });
  });
});

describe('phrase', () => {
  const twinkle = SONGS.find((s) => s.id === 'twinkle') as (typeof SONGS)[number];
  const spec: RoundSpec = { kind: 'phrase', songId: 'twinkle', phrase: 0, key: 50, lane: 50 };
  const notes = phraseNotes(twinkle, 0, 50);
  const sungAs = (shift: (i: number) => number) =>
    sing(notes.map((n, i) => ({ midi: n.midi + shift(i), ms: n.endMs - n.startMs })).concat([{ midi: null as unknown as number, ms: 600 }]))
      .map((p) => ({ t: p.t + 130, midi: p.midi }));

  it('grades a line sung in time, note by note', () => {
    const run = createRun(spec);
    const { result, doneAt } = play(run, sungAs(() => 0.05));
    expect(doneAt).toBeGreaterThanOrEqual(run.totalMs as number);
    expect(result).toMatchObject({ passed: true, headline: 'All 7 notes in tune', trouble: null });
    expect(result.measures.phrase).toBe(1);
  });

  it('finds the jump that slipped', () => {
    // The leap of a fifth to the second "twin-" lands a semitone short.
    const r = play(createRun(spec), sungAs((i) => (i === 2 ? -1.1 : 0))).result;
    expect(r.headline).toBe('6 of 7 notes in tune');
    expect(r.trouble).toBe(2);
    expect(r.detail).toBe('“twin” was about a semitone low. It’s a fifth up from the note before.');
  });

  it('names where the line went wrong, not the note that ended up furthest out', () => {
    // Stays on the first note all the way: the slip is the jump at "twin", though "lit"
    // (two notes later) is further from where it should be.
    const stuck = sing([{ midi: 50, ms: (createRun(spec).totalMs as number) + 100 }]);
    const r = play(createRun(spec), stuck).result;
    expect(r.headline).toBe('2 of 7 notes in tune');
    expect(r.trouble).toBe(2);
    expect(r.detail).toBe('“twin” was about 7 semitones low. It’s a fifth up from the note before.');
  });

  it('lays the notes out as bars with their words', () => {
    const targets = createRun(spec).view(0).targets;
    expect(targets).toHaveLength(7);
    expect(targets[0]).toMatchObject({ midi: 50, label: 'Twin', startMs: 0 });
    expect(targets[2].midi).toBe(57);
  });
});

describe('what a round needs from the screen', () => {
  it('plays the note or notes first, except for a song line (the player plays that in time)', () => {
    expect(referenceNotes({ kind: 'echo', target: 57, lane: 50 })).toEqual([57]);
    expect(referenceNotes({ kind: 'steps', notes: [55, 60], lane: 50 })).toEqual([55, 60]);
    expect(referenceNotes({ kind: 'phrase', songId: 'twinkle', phrase: 0, key: 50, lane: 50 })).toEqual([]);
  });

  it('knows the pitches its picture must fit', () => {
    expect(roundExtent({ kind: 'slide', low: 48, high: 60, home: 52, shape: 'wave' })).toEqual([48, 60]);
    expect(roundExtent({ kind: 'phrase', songId: 'twinkle', phrase: 0, key: 50, lane: 50 })).toEqual([50, 59]);
  });

  it('names jumps', () => {
    expect(intervalWords(60, 67)).toBe('a fifth up');
    expect(intervalWords(60, 58)).toBe('a whole step down');
    expect(intervalWords(60, 60)).toBe('the same note');
    expect(intervalWords(55, 67)).toBe('an octave up');
  });
});
