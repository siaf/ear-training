import { describe, expect, it } from 'vitest';
import { checkTrace, renderTrace, traceSounds, type MusicTables, type QuestionTrace } from './questionTrace';

const TABLES: MusicTables = {
  intervals: { perfect_4th: 5, perfect_5th: 7, octave: 12 },
  triads: { major: [0, 4, 7], minor: [0, 3, 7] },
  sevenths: {},
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
};

function stableTrace(chordRoot = 'C'): QuestionTrace {
  const heard = traceSounds([
    { at: 10, notes: ['C3', 'E3', 'G3', 'C4'], dur: 0.7, instrument: 'piano', phase: 'primer' },
    { at: 10.75, notes: ['F3', 'A3', 'C4', 'F4'], dur: 0.7, instrument: 'piano', phase: 'primer' },
    { at: 14, notes: [`${chordRoot}3`, chordRoot === 'C' ? 'E3' : 'F#3', chordRoot === 'C' ? 'G3' : 'A3', `${chordRoot}4`], dur: 2.2, instrument: 'piano', phase: 'question' },
    { at: 14.4, notes: ['B3'], dur: 1.8, instrument: 'piano', phase: 'question' },
    { at: 19, notes: ['C5', 'E5'], dur: 0.2, instrument: 'chime', phase: 'feedback' },
    { at: 19.6, notes: ['B3'], dur: 1.1, instrument: 'piano', phase: 'feedback' },
    { at: 20.7, notes: ['C4'], dur: 1.6, instrument: 'piano', phase: 'feedback' },
  ]);
  return {
    v: 1, id: 'abc:3', session_id: 'abc', at: '2026-12-13T18:00:00.000Z', index: 3, mode: 'lesson',
    lesson: { id: 'ton_stable_unstable', name: 'Stable or Unstable', type: 'scale_degree', course: 'ear' },
    key: { tonic: 'C', scale: 'major' }, step: { at: 3, of: 3 },
    asked: { prompt: 'Does the note rest or lean?', options: ['Stable', 'Unstable'], item: '7', root: 'C', correct: 'Unstable' },
    answer: { given: 'Stable', right: false, ms: 4100, replays: 0 },
    heard, settings: { instrument: 'piano', speed: 1, drone: false, notation: 'numbers' },
    check: { checked: false, problems: [] },
  };
}

describe('question traces', () => {
  it('reads as one paragraph: key, primer, question, answer and what came after', () => {
    const t = stableTrace();
    t.check = checkTrace(t, TABLES);
    expect(t.check).toEqual({ checked: true, problems: [] });
    const text = renderTrace(t);
    expect(text).toContain('Stable or Unstable (ton_stable_unstable, ear course, lesson), question 3, step 3 of 3.');
    expect(text).toContain('Key: C major.');
    expect(text).toContain('Before the question, to set the key: 0 s C3+E3+G3+C4 (0.7 s); 0.75 s F3+A3+C4+F4 (0.7 s).');
    expect(text).toContain('The question played: 0 s C3+E3+G3+C4 (2.2 s); 0.4 s B3 (1.8 s) (on piano).');
    expect(text).toContain('Asked: "Does the note rest or lean?" Options: Stable, Unstable. Right answer: Unstable.');
    expect(text).toContain('Answered: Stable, wrong, after 4.1 s.');
    expect(text).toContain('After answering, heard: 0 s B3 (1.1 s); 1.1 s C4 (1.6 s).');
    expect(text).not.toContain('C5+E5'); // the chime isn't music
  });

  it('flags a home chord in the wrong key', () => {
    const t = stableTrace('D');
    expect(checkTrace(t, TABLES).problems.join(' ')).toMatch(/home chord was D3\+F#3\+A3\+D4, not C major/);
  });

  it('flags a primer outside the key, and an interval of the wrong size', () => {
    const t = stableTrace();
    t.heard[1] = { ...t.heard[1], notes: ['F#3', 'A3', 'C#4'] };
    expect(checkTrace(t, TABLES).problems.join(' ')).toMatch(/primer played F#3, C#4, outside C major/);
    const iv: QuestionTrace = {
      ...stableTrace(), key: null,
      lesson: { id: 'int', name: 'Intervals', type: 'interval', course: 'ear' },
      asked: { prompt: '', options: [], item: 'octave', root: 'C', correct: 'Octave', presentation: 'harmonic' },
      heard: traceSounds([{ at: 0, notes: ['C4', 'C4'], dur: 1, instrument: 'piano', phase: 'question' }]),
    };
    expect(checkTrace(iv, TABLES).problems.join(' ')).toMatch(/played 1 different pitches/);
  });

  it('says when the learner left without answering', () => {
    const t = stableTrace();
    t.answer = { given: null, right: null, ms: null, replays: 2 };
    expect(renderTrace(t)).toContain('The learner left without answering. Replayed 2 times');
  });
});
