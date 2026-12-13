import { describe, expect, it } from 'vitest';
import { answerAfterSound, checkTrace, renderTrace, traceSounds, type MusicTables, type QuestionTrace } from './questionTrace';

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
    const text = renderTrace(t, TABLES);
    expect(text).toContain('[2026-12-13 18:00 UTC, session abc] Stable or Unstable (ton_stable_unstable, ear course, lesson), question 3, step 3 of 3.');
    expect(text).toContain('Right answer: Unstable (it was degree 7 of C major (B), the 7th (leading tone in major)).');
    expect(text).toContain('Key: C major.');
    expect(text).toContain('Before the question, to set the key: 0 s C3+E3+G3+C4 (0.7 s); 0.75 s F3+A3+C4+F4 (0.7 s).');
    expect(text).toContain('The question played: 0 s C3+E3+G3+C4 (2.2 s); 0.4 s B3 (1.8 s) (on piano).');
    expect(text).toContain('Asked: "Does the note rest or lean?" Options: Stable, Unstable. Right answer: Unstable (');
    expect(text).toContain('Answered: Stable, wrong, 4.1 s after the question appeared.');
    expect(text).toContain('After answering, heard: 0 s B3 (1.1 s); 1.1 s C4 (1.6 s).');
    expect(text).not.toContain('C5+E5'); // the chime isn't music
    expect(text).toContain('drone setting off');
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

  it('names pitches given in Hz, and says when nothing played after a miss', () => {
    const t: QuestionTrace = {
      ...stableTrace(), key: null, step: null,
      lesson: { id: 'found_higher_lower', name: 'Higher or Lower', type: 'acoustic', course: 'ear' },
      asked: { prompt: 'What did you hear?', options: ['Higher', 'Lower'], item: 'higher', root: 'D#', correct: 'Higher', detail: { acoustic: { kind: 'higher_lower', semis: 5 } } },
      answer: { given: 'Lower', right: false, ms: 2000, replays: 0 },
      heard: traceSounds([{ at: 0, notes: ['311Hz'], dur: 0.5, instrument: 'sine', phase: 'question' }, { at: 0.6, notes: ['415Hz'], dur: 0.5, instrument: 'sine', phase: 'question' }]),
    };
    const text = renderTrace(t, TABLES);
    expect(text).toContain('0 s D#4 (311 Hz) (0.5 s); 0.6 s G#4 (415 Hz) (0.5 s)');
    expect(text).toContain('(it was second note 5 semitones from the first)');
    expect(text).toContain('Nothing was played after the wrong answer.');
  });

  it('times an answer against the end of the sound, before or after', () => {
    const ev = (at: number, dur: number, phase: 'question' | 'replay' | 'feedback') => ({ at, notes: ['C4'], dur, instrument: 'piano', phase });
    expect(answerAfterSound([ev(10, 2, 'question')], 11.5)).toBe(-500);
    expect(answerAfterSound([ev(10, 2, 'question'), ev(13, 2, 'replay')], 16.2)).toBe(1200);
    expect(answerAfterSound([ev(10, 2, 'question'), ev(20, 1, 'feedback')], 14)).toBe(2000);
    const t = stableTrace();
    t.answer = { ...t.answer, after_sound_ms: -400 };
    expect(renderTrace(t, TABLES)).toContain('4.1 s after the question appeared, 0.4 s before the sound finished.');
  });

  it('says when the learner left without answering', () => {
    const t = stableTrace();
    t.answer = { given: null, right: null, ms: null, replays: 2 };
    expect(renderTrace(t)).toContain('The learner left without answering. Replayed 2 times');
  });
});
