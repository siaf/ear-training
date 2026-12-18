import { realizeDiatonicSequence } from './diatonic';
import { describe, expect, it, vi } from 'vitest';
import { noteNameToMidi } from './pitchDetect';
import {
  LADDER_CENTS,
  NEW_LADDER,
  DROPOUT_GRACE_MS,
  audibleNotes,
  findHomeTarget,
  singableHome,
  tuneForSinger,
  climbLadder,
  describeCents,
  holdCarriesOn,
  humToNote,
  ladderCents,
  ladderLine,
  liveHint,
  matchPitchTarget,
  resultLine,
  sungAnswer,
  sungAnswerLabel,
  type SingLadder,
} from './singCoach';
import { effectiveSingTolerance, homeNote } from '../routes/Settings';

// Settings pulls in the audio engine (Tone), which needs a browser.
vi.mock('../audioEngine', () => ({ SYNTH_CATALOG: {} }));

describe('the note a hum sets as home', () => {
  it('is the nearest semitone', () => {
    expect(humToNote(110)).toBe('A2');
    expect(humToNote(220 * 2 ** (0.4 / 12))).toBe('A3');
    expect(humToNote(185)).toBe('F#3');
  });

  it('stays singable when the reading is wild', () => {
    expect(humToNote(40)).toBe('E2');
    expect(humToNote(1500)).toBe('E5');
  });

  it('falls back to near the bottom of the chosen range', () => {
    expect(homeNote({ voiceNote: 'G3', voiceRange: 'higher' })).toBe('G3');
    expect(homeNote({ voiceRange: 'lower' })).toBe('G3');
    expect(homeNote({})).toBe('B3');
  });
});

describe('Match the Pitch questions', () => {
  const semis = (note: string, home: string) => noteNameToMidi(note) - noteNameToMidi(home);

  it('asks for the home note first', () => {
    for (let i = 0; i < 20; i++) expect(matchPitchTarget('A3', 0, null)).toBe('A3');
  });

  it('stays close to home, then widens', () => {
    const spread = (q: number) => {
      const seen = new Set<number>();
      for (let i = 0; i < 400; i++) seen.add(semis(matchPitchTarget('A3', q, null), 'A3'));
      return [Math.min(...seen), Math.max(...seen)];
    };
    expect(spread(1)).toEqual([-2, 2]);
    expect(spread(2)).toEqual([-2, 2]);
    expect(spread(4)).toEqual([-2, 4]);
    expect(spread(9)).toEqual([-2, 7]);
  });

  it('never asks for the same note twice in a row', () => {
    for (let i = 0; i < 200; i++) expect(matchPitchTarget('A3', 1, 'B3')).not.toBe('B3');
  });
});

describe('how far off, in words', () => {
  it('names the size and the direction', () => {
    expect(describeCents(4)).toBe('right on the note');
    expect(describeCents(-20)).toBe('a touch low');
    expect(describeCents(45)).toBe('a little high');
    expect(describeCents(-110)).toBe('about a semitone low');
    expect(describeCents(260)).toBe('about 3 semitones high');
  });

  it('tells a singer which way to slide', () => {
    expect(liveHint(-250, 100)).toBe('about 3 semitones low — slide up');
    expect(liveHint(120, 100)).toBe('about a semitone high — slide down');
    expect(liveHint(60, 100)).toBe('in tune — hold it');
  });

  it('sums up a question', () => {
    expect(resultLine({ matched: true, cents: 3 })).toBe('in tune — right on the note');
    expect(resultLine({ matched: true, cents: -24.6 })).toBe('in tune — 25¢ flat');
    expect(resultLine({ matched: false, cents: -210 })).toBe('you were about 2 semitones low');
    expect(resultLine({ matched: false, cents: null })).toBe('we didn’t hear you sing');
  });
});

describe("each learner's allowance", () => {
  const run = (results: Array<[boolean, number | null]>, start: SingLadder = NEW_LADDER) => {
    let ladder = start;
    const changes = [];
    for (const [matched, cents] of results) {
      const out = climbLadder(ladder, { matched, cents });
      ladder = out.ladder;
      if (out.change) changes.push(out.change);
    }
    return { ladder, changes };
  };

  it('starts at a semitone, and only ever widens a lesson', () => {
    expect(ladderCents(undefined)).toBe(100);
    expect(effectiveSingTolerance(50, 'standard', 100)).toBe(100);
    expect(effectiveSingTolerance(50, 'forgiving', null)).toBe(75);
    expect(effectiveSingTolerance(55, 'standard', 65)).toBe(65);
    expect(effectiveSingTolerance(50, 'strict', null)).toBe(30);
  });

  it('narrows after three close matches, one step at a time', () => {
    const { ladder, changes } = run([[true, 70], [true, -60], [true, 75]]);
    expect(ladder.step).toBe(1);
    expect(changes).toEqual([{ to: 80, tighter: true }]);
    expect(ladderLine(changes[0])).toBe('Closer now — in tune means within 80¢ from here.');
  });

  it("doesn't count matches that only just scraped in", () => {
    expect(run([[true, 95], [true, 90], [true, -85]]).ladder.step).toBe(0);
  });

  it('hands over to the lessons at the end', () => {
    const close: Array<[boolean, number]> = Array.from({ length: 9 }, () => [true, 20]);
    const { ladder, changes } = run(close);
    expect(ladder.step).toBe(LADDER_CENTS.length);
    expect(ladderCents(ladder)).toBeNull();
    expect(changes.map((c) => c.to)).toEqual([80, 65, null]);
    expect(ladderLine(changes[2])).toMatch(/half a semitone/);
  });

  it('widens one step after three misses in a row, and never below the start', () => {
    const { ladder, changes } = run([[false, 200], [false, null], [false, -300]], { step: 2, close: 1, misses: 0 });
    expect(ladder.step).toBe(1);
    expect(changes).toEqual([{ to: 80, tighter: false }]);
    expect(run([[false, 200], [false, 200], [false, 200]]).ladder.step).toBe(0);
  });

  it('a match in between resets the misses', () => {
    expect(run([[false, 200], [false, 200], [true, 90], [false, 200]], { step: 1, close: 0, misses: 0 }).ladder.step).toBe(1);
  });
});

describe('holding a note through detector dropouts', () => {
  it('carries on through a moment with no pitch, but not past the grace', () => {
    expect(holdCarriesOn(null, 50, true, 1000, 1000 + DROPOUT_GRACE_MS)).toBe(true);
    expect(holdCarriesOn(null, 50, true, 1000, 1001 + DROPOUT_GRACE_MS)).toBe(false);
  });
  it('never starts a hold on silence', () => {
    expect(holdCarriesOn(null, 50, false, 1000, 1010)).toBe(false);
    expect(holdCarriesOn(null, 50, true, null, 1010)).toBe(false);
  });
  it('ends at once when the voice leaves the note', () => {
    expect(holdCarriesOn(80, 50, true, 1000, 1010)).toBe(false);
    expect(holdCarriesOn(-30, 50, false, null, 1010)).toBe(true);
  });
});

describe('a sung tune with notes missed', () => {
  it('records which notes were hit, and says so in words', () => {
    expect(sungAnswer([true, true, false, true])).toBe('__sung__:1101');
    expect(sungAnswerLabel('__sung__:110111111')).toBe('Sang 8 of 9 notes, missed note 3');
    expect(sungAnswerLabel('__sung__:0110')).toBe('Sang 2 of 4 notes, missed notes 1 and 4');
    expect(sungAnswerLabel('__sung__:000')).toBe('Sang 0 of 3 notes, missed notes 1, 2 and 3');
  });
  it('leaves every other answer alone', () => {
    expect(sungAnswerLabel('__skip__')).toBeNull();
    expect(sungAnswerLabel('C4,D4,E4')).toBeNull();
  });
});

describe('the octave singing lessons play in', () => {
  const pentachord = (key: string) => (octave: number) =>
    realizeDiatonicSequence(key, 'major', 1, [0, 1, 2, 3, 4, 3, 2, 1, 0], octave);

  it('folds a hum heard too high back into a voice', () => {
    expect(singableHome('E5')).toBe('E4');
    expect(singableHome('B4')).toBe('B3');
    expect(singableHome('A3')).toBe('A3');
    expect(singableHome('A4')).toBe('A4');
  });

  it('plays notes where a speaker carries them', () => {
    expect(audibleNotes(['F#2', 'G#2', 'A#2'])).toEqual(['F#3', 'G#3', 'A#3']);
    expect(audibleNotes(['B2'])).toEqual(['B2']);
    expect(audibleNotes(['C6', 'D6'])).toEqual(['C5', 'D5']);
  });

  it('builds a tune around the hummed note, not two octaves under the key', () => {
    // A "lower" voice that hummed G3 used to get B major tunes from B2.
    expect(tuneForSinger(pentachord('B'), 'G3')[0]).toBe('B3');
    // A low hum keeps a low tune, as long as it can be heard.
    expect(tuneForSinger(pentachord('B'), 'A2')[0]).toBe('B2');
    expect(tuneForSinger(pentachord('F#'), 'E2')[0]).toBe('F#3');
    // A hum caught an octave too high doesn't send the tune up there.
    expect(tuneForSinger(pentachord('C'), 'A4')[0]).toBe('C4');
    expect(tuneForSinger(pentachord('C'), 'A3')[0]).toBe('C4');
  });
});

describe("Find Home's home note", () => {
  const all = (home: string, previous: string | null) =>
    new Set(Array.from({ length: 40 }, (_, i) => findHomeTarget(home, previous, () => i / 40)));

  it('sits near the hum, in a new key each question', () => {
    const notes = all('A3', 'C4');
    expect([...notes].sort()).toEqual(['A#3', 'A3', 'B3', 'C#4', 'D4', 'G#3', 'G3'].sort());
    expect(notes.has('C4')).toBe(false);
  });

  it('builds on a hum heard too high an octave down', () => {
    expect([...all('E5', null)].every((n) => /[34]$/.test(n))).toBe(true);
  });
});
