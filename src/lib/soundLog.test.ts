import { beforeEach, describe, expect, it } from 'vitest';
import { recordCut, recordSound, resetSounds, setSoundPhase, takeQuestionSounds } from './soundLog';

describe('recordCut', () => {
  beforeEach(() => resetSounds());

  it('drops notes that never started and shortens ones cut while sounding, leaving the drone', () => {
    setSoundPhase('feedback');
    recordSound({ at: 10, notes: ['C4'], dur: 2, instrument: 'piano' });
    recordSound({ at: 10.5, notes: ['G4'], dur: 2, instrument: 'piano' });
    recordSound({ at: 9, notes: ['C3'], dur: null, instrument: 'drone' });
    recordSound({ at: 8, notes: ['E4'], dur: 1, instrument: 'piano' }); // over before the cut
    recordCut(10.25, (i) => i === 'drone');
    expect(takeQuestionSounds().map((e) => [e.notes[0], e.dur])).toEqual([['C4', 0.25], ['C3', null], ['E4', 1]]);
  });
});
