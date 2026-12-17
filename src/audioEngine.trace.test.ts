import { beforeEach, describe, expect, it, vi } from 'vitest';

// The music check: play every question kind the way the lessons do, through the real audio
// engine (with Tone stubbed), record what reaches the instruments (src/lib/soundLog.ts), and
// check it against the answer (checkTrace). A lesson that plays D major when it means
// C major fails here.

vi.mock('tone', () => {
  class Node {
    loaded = true;
    toDestination() { return this; }
    connect() { return this; }
    chain() { return this; }
    dispose() {}
    releaseAll() {}
    triggerAttackRelease() {}
    triggerAttack() {}
    triggerRelease() {}
    get() { return { envelope: { release: 0.5 } }; }
    set() {}
  }
  class PolySynth extends Node {}
  class Synth extends Node {}
  class Sampler extends Node {}
  class Limiter extends Node {}
  return {
    PolySynth, Synth, Sampler, Limiter, FMSynth: Synth, MembraneSynth: Synth,
    getDestination: () => ({ chain() {} }),
    start: async () => {},
    context: { state: 'running', resume: async () => {} },
    now: () => 0,
    Transport: { cancel() {} },
  };
});

import { audioEngine, INTERVALS, MODES, NOTES, SEVENTH_CHORDS, TRIADS } from './audioEngine';
import { checkTrace, traceSounds, type MusicTables, type QuestionTrace } from './lib/questionTrace';
import { openQuestionSounds, resetSounds, setSoundPhase, takeQuestionSounds } from './lib/soundLog';

const TABLES: MusicTables = { intervals: INTERVALS, triads: TRIADS, sevenths: SEVENTH_CHORDS, major: MODES.ionian, minor: MODES.aeolian };

function trace(type: string, item: string, opts: Partial<QuestionTrace['asked']> & { key?: QuestionTrace['key'] } = {}): QuestionTrace {
  const heard = traceSounds(takeQuestionSounds());
  return {
    v: 1, id: 's:1', session_id: 's', at: '', index: 1, mode: 'lesson', step: null,
    lesson: { id: 'x', name: 'x', type, course: 'ear' },
    key: opts.key ?? null,
    asked: { prompt: '', options: [], item, root: opts.root ?? '', correct: item, presentation: opts.presentation, direction: opts.direction },
    answer: { given: null, right: null, ms: null, replays: 0 },
    heard, settings: { instrument: 'sine', speed: 1, drone: false, notation: 'numbers' },
    check: { checked: false, problems: [] },
  };
}

beforeEach(async () => {
  await audioEngine.initialize();
  resetSounds();
});

describe('the music check', () => {
  it('plays every interval at its size, in every key, each way', async () => {
    for (const root of NOTES) {
      for (const item of Object.keys(INTERVALS) as (keyof typeof INTERVALS)[]) {
        for (const [direction, presentation, broken] of [['ascending', 'melodic', false], ['descending', 'melodic', false], ['ascending', 'harmonic', false], ['ascending', 'harmonic', true]] as const) {
          setSoundPhase('primer'); setSoundPhase('question');
          openQuestionSounds();
          await audioEngine.playInterval(root, item, direction, presentation, { broken });
          const t = trace('interval', item, { root, direction, presentation });
          const r = checkTrace(t, TABLES);
          expect(r.checked).toBe(true);
          expect(r.problems, `${root} ${item} ${direction} ${presentation}${broken ? ' broken' : ''}`).toEqual([]);
        }
      }
    }
  });

  it('plays every triad and seventh chord with the right notes', async () => {
    for (const root of NOTES) {
      for (const item of Object.keys(TRIADS) as (keyof typeof TRIADS)[]) {
        setSoundPhase('question'); openQuestionSounds();
        await audioEngine.playTriad(root, item);
        expect(checkTrace(trace('triad', item, { root }), TABLES).problems, `${root} ${item}`).toEqual([]);
      }
      for (const item of Object.keys(SEVENTH_CHORDS) as (keyof typeof SEVENTH_CHORDS)[]) {
        setSoundPhase('question'); openQuestionSounds();
        await audioEngine.playSeventhChord(root, item);
        expect(checkTrace(trace('seventh_chord', item, { root }), TABLES).problems, `${root} ${item}`).toEqual([]);
      }
    }
  });

  it('plays each note of the key, alone, as a tune and over the home chord', async () => {
    for (const tonic of NOTES) {
      for (const scale of ['major', 'natural_minor'] as const) {
        for (let degree = 1; degree <= 7; degree++) {
          for (const how of [{}, { overTonicChord: true, stabilityStep: 1 }, { overTonicChord: true, stabilityStep: 2 }, { overTonicChord: true, stabilityStep: 3 }] as const) {
            setSoundPhase('question'); openQuestionSounds();
            await audioEngine.playScaleDegree(tonic, degree - 1, scale, how);
            const r = checkTrace(trace('scale_degree', String(degree), { key: { tonic, scale } }), TABLES);
            expect(r.checked).toBe(true);
            expect(r.problems, `${tonic} ${scale} degree ${degree} ${JSON.stringify(how)}`).toEqual([]);
          }
        }
      }
    }
  });

  it('keeps the major-key primers in the key', async () => {
    for (const tonic of NOTES) {
      setSoundPhase('primer');
      audioEngine.stopAll(); // the scale reference won't start while it thinks one is still playing
      await audioEngine.playMajorScaleReference(tonic, 4);
      await audioEngine.playCadence(tonic, 'authentic', 'major');
      setSoundPhase('question');
      openQuestionSounds();
      const t = trace('scale_degree', '', { key: { tonic, scale: 'major' } });
      expect(t.heard.length).toBeGreaterThan(8);
      expect(checkTrace(t, TABLES).problems, tonic).toEqual([]);
    }
  });

  it('keeps the minor-key primers in the minor key', async () => {
    for (const tonic of NOTES) {
      setSoundPhase('primer');
      audioEngine.stopAll();
      await audioEngine.playMajorScaleReference(tonic, 4, true);
      await audioEngine.playCadence(tonic, 'authentic', 'minor');
      setSoundPhase('question');
      openQuestionSounds();
      const t = trace('scale_degree', '', { key: { tonic, scale: 'natural_minor' } });
      const root = NOTES.indexOf(tonic);
      // Natural minor, plus the raised 7th of the cadence's V chord.
      const allowed = new Set([...MODES.aeolian, 11].map((s) => NOTES[(root + s) % 12]));
      const played = new Set(t.heard.flatMap((h) => h.notes.map((n) => n.replace(/-?\d+$/, ''))));
      expect(played.size, tonic).toBeGreaterThan(5);
      expect([...played].filter((n) => !allowed.has(n)), tonic).toEqual([]);
      expect(checkTrace(t, TABLES).problems, tonic).toEqual([]);
    }
  });

  it('flags a major primer before a minor-key question', async () => {
    setSoundPhase('primer');
    audioEngine.stopAll();
    await audioEngine.playMajorScaleReference('C', 4);
    setSoundPhase('question');
    openQuestionSounds();
    expect(checkTrace(trace('scale_degree', '', { key: { tonic: 'C', scale: 'natural_minor' } }), TABLES).problems.join(' '))
      .toMatch(/primer played E4, A4, outside C natural_minor/);
  });

  it('catches a question played in the wrong key', async () => {
    setSoundPhase('question'); openQuestionSounds();
    await audioEngine.playScaleDegree('D', 0, 'major', { overTonicChord: true, stabilityStep: 3 });
    const r = checkTrace(trace('scale_degree', '1', { key: { tonic: 'C', scale: 'major' } }), TABLES);
    expect(r.problems.join(' ')).toMatch(/Asked degree 1 of C major \(C\) but the note was D/);
    expect(r.problems.join(' ')).toMatch(/home chord was .*not C major/);
  });
});
