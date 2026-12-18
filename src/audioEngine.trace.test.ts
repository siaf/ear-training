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
    Frequency: () => ({ toFrequency: () => 440 }),
    Transport: { cancel() {} },
  };
});

import { audioEngine, CONSONANCE_SEMIS, INTERVALS, MODES, NOTES, SEVENTH_CHORDS, TRIADS } from './audioEngine';
import { checkTrace, traceSounds, type MusicTables, type QuestionTrace } from './lib/questionTrace';
import { openQuestionSounds, resetSounds, setSoundPhase, takeQuestionSounds } from './lib/soundLog';
import { CONSONANCE_CONTRAST } from './lib/feedbackSounds';

const midiOf = (n: string) => {
  const m = /^([A-G]#?)(-?\d+)$/.exec(n)!;
  return 12 * (Number(m[2]) + 1) + NOTES.indexOf(m[1]);
};

const TABLES: MusicTables = { intervals: INTERVALS, triads: TRIADS, sevenths: SEVENTH_CHORDS, major: MODES.ionian, minor: MODES.aeolian, consonance: CONSONANCE_SEMIS };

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
          for (const how of [
            {}, { overTonicChord: true, stabilityStep: 1 }, { overTonicChord: true, stabilityStep: 2 }, { overTonicChord: true, stabilityStep: 3 },
            { overTonicChord: true, clearOfChord: true }, { afterHalfCadence: true },
          ] as const) {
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

  it('never plays All Seven Notes\' note at a pitch the home chord already has', async () => {
    for (const tonic of NOTES) {
      for (const scale of ['major', 'natural_minor'] as const) {
        for (let degree = 1; degree <= 7; degree++) {
          setSoundPhase('question'); openQuestionSounds();
          await audioEngine.playScaleDegree(tonic, degree - 1, scale, { overTonicChord: true, clearOfChord: true });
          const heard = traceSounds(takeQuestionSounds());
          const chord = heard.find((h) => h.notes.length >= 3)!.notes.map(midiOf);
          const note = heard.filter((h) => h.notes.length === 1).slice(-1)[0]!.notes[0];
          expect(chord, `${tonic} ${scale} degree ${degree}: ${note}`).not.toContain(midiOf(note));
        }
      }
    }
    // Before (and still in Stable or Unstable), 1 and 5 were the chord's own top note and 5th.
    setSoundPhase('question'); openQuestionSounds();
    await audioEngine.playScaleDegree('E', 4, 'major', { overTonicChord: true });
    expect(traceSounds(takeQuestionSounds()).map((h) => h.notes.join('+'))).toEqual(['E3+G#3+B3+E4', 'B3']);
    setSoundPhase('question'); openQuestionSounds();
    await audioEngine.playScaleDegree('E', 4, 'major', { overTonicChord: true, clearOfChord: true });
    expect(traceSounds(takeQuestionSounds()).map((h) => h.notes.join('+'))).toEqual(['E3+G#3+B3+E4', 'B4']);
  });

  it('plays chords that stop on V, then the note, for Is It the Tonic?', async () => {
    setSoundPhase('question'); openQuestionSounds();
    await audioEngine.playScaleDegree('E', 1, 'major', { afterHalfCadence: true });
    const heard = traceSounds(takeQuestionSounds());
    // Voice-led (src/lib/voiceLeading.ts): the root in the bass, the upper notes moving by step.
    expect(heard.map((h) => h.notes.join('+'))).toEqual(['E3+E4+G#4+B4', 'A2+E4+A4+C#5', 'F#2+F#4+A4+C#5', 'B2+F#4+B4+D#5', 'F#4']);
    expect(heard[4].t).toBeGreaterThan(heard[3].t);
  });

  it('after a miss, plays only notes of the key, and lands where it should', async () => {
    const inKey = (tonic: string) => new Set(MODES.ionian.map((s) => (NOTES.indexOf(tonic) + s) % 12));
    for (const tonic of NOTES) {
      for (let degree = 1; degree <= 7; degree++) {
        // Is It the Tonic?: home, after the note walks there (or after V, for home itself).
        setSoundPhase('feedback'); openQuestionSounds();
        await audioEngine.playWayHome(tonic, degree);
        const home = traceSounds(takeQuestionSounds());
        const notes = home.flatMap((h) => h.notes);
        expect(notes.filter((n) => !inKey(tonic).has(midiOf(n) % 12)), `${tonic} ${degree}`).toEqual([]);
        expect(home.filter((h) => h.notes.length === 1).slice(-1)[0]!.notes[0], `${tonic} ${degree}`).toBe(`${tonic}4`);
        // The walk starts where the question played the note.
        setSoundPhase('question'); openQuestionSounds();
        await audioEngine.playScaleDegree(tonic, degree - 1, 'major', { afterHalfCadence: true });
        const asked = traceSounds(takeQuestionSounds()).slice(-1)[0]!.notes[0];
        if (degree > 1) expect(home.filter((h) => h.notes.length === 1)[0].notes[0], `${tonic} ${degree}`).toBe(asked);

        // All Seven Notes: an unstable note resolves; a stable one comes after the note leaning onto it.
        for (const clear of [false, true]) {
          setSoundPhase('question'); openQuestionSounds();
          await audioEngine.playScaleDegree(tonic, degree - 1, 'major', { overTonicChord: true, clearOfChord: clear });
          const question = traceSounds(takeQuestionSounds()).slice(-1)[0]!.notes[0];
          setSoundPhase('feedback'); openQuestionSounds();
          await audioEngine.playDegreeResolution(tonic, degree, 'major', { clear });
          const [first, second] = traceSounds(takeQuestionSounds()).filter((h) => h.notes.length === 1).map((h) => h.notes[0]);
          const stable = [1, 3, 5].includes(degree);
          expect(stable ? second : first, `${tonic} ${degree} clear=${clear}`).toBe(question);
          expect(Math.abs(midiOf(first) - midiOf(second)), `${tonic} ${degree}`).toBeLessThanOrEqual(2);
          expect([first, second].filter((n) => !inKey(tonic).has(midiOf(n) % 12))).toEqual([]);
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

  // Smooth or Rough on sine tones taught the wrong thing: a sine tritone isn't rough and a
  // sine minor 3rd around middle C is (Dec 2026). Its notes need harmonics.
  it('plays Smooth or Rough at the size asked, on notes with harmonics', async () => {
    for (const [synth, instrument] of [['sine', 'harmonic synth (smooth or rough)'], ['piano', 'piano']] as const) {
      audioEngine.setSynthType(synth);
      for (const root of NOTES) {
        for (const item of ['smooth', 'rough'] as const) {
          for (const semis of CONSONANCE_SEMIS[item]) {
            setSoundPhase('question'); openQuestionSounds();
            const played = await audioEngine.playAcoustic('consonance', item, root, semis);
            const t = trace('acoustic', item, { root });
            const r = checkTrace(t, TABLES);
            expect(r.checked, `${synth} ${root} ${item} ${semis}`).toBe(true);
            expect(r.problems, `${synth} ${root} ${item} ${semis}`).toEqual([]);
            expect(t.heard.map((h) => h.instrument), `${synth} ${root} ${item} ${semis}`).toEqual([instrument, instrument]);
            expect(t.heard.flatMap((h) => h.notes)).toEqual(played.notes);
          }
        }
      }
    }
    audioEngine.setSynthType('sine');
  });

  it('flags a Smooth or Rough question that played the other kind of interval', async () => {
    setSoundPhase('question'); openQuestionSounds();
    await audioEngine.playAcoustic('consonance', 'rough', 'C', 7);
    expect(checkTrace(trace('acoustic', 'rough', { root: 'C' }), TABLES).problems.join(' ')).toMatch(/Asked rough but played two notes 7 semitones apart/);
  });

  it('catches a question played in the wrong key', async () => {
    setSoundPhase('question'); openQuestionSounds();
    await audioEngine.playScaleDegree('D', 0, 'major', { overTonicChord: true, stabilityStep: 3 });
    const r = checkTrace(trace('scale_degree', '1', { key: { tonic: 'C', scale: 'major' } }), TABLES);
    expect(r.problems.join(' ')).toMatch(/Asked degree 1 of C major \(C\) but the note was D/);
    expect(r.problems.join(' ')).toMatch(/home chord was .*not C major/);
    expect(r.problems.join(' ')).toMatch(/The question played F#3, outside C major/);
  });

  // After a wrong answer (src/lib/feedbackSounds.ts): the right one and the one picked, in
  // the question's key or from its note, so only the difference changes.
  describe('after a wrong answer', () => {
    const feedback = () => traceSounds(takeQuestionSounds()).filter((h) => h.phase === 'feedback');

    it('plays the home chord, then each note where the question played it', async () => {
      for (const tonic of NOTES) {
        for (const scale of ['major', 'natural_minor'] as const) {
          for (let degree = 1; degree <= 7; degree++) {
            setSoundPhase('question'); openQuestionSounds();
            await audioEngine.playScaleDegree(tonic, degree - 1, scale);
            setSoundPhase('feedback');
            const sec = await audioEngine.playDegreeInKey(tonic, degree, scale);
            const t = trace('scale_degree', String(degree), { key: { tonic, scale } });
            const r = checkTrace(t, TABLES);
            expect(r.problems, `${tonic} ${scale} ${degree}`).toEqual([]);
            const asked = t.heard.find((h) => h.phase === 'question')!.notes[0];
            const [chord, note] = t.heard.filter((h) => h.phase === 'feedback');
            const third = scale === 'major' ? 4 : 3;
            const tonicMidi = midiOf(`${tonic}3`);
            expect(chord.notes.map(midiOf), `${tonic} ${scale}`).toEqual([0, third, 7, 12].map((x) => tonicMidi + x));
            expect(note.notes, `${tonic} ${scale} ${degree}`).toEqual([asked]);
            expect(note.t).toBeGreaterThan(chord.t);
            expect(sec).toBeCloseTo(1.9, 5);
          }
        }
      }
    });

    it('flags a sound after the answer that leaves the key', async () => {
      setSoundPhase('question'); openQuestionSounds();
      await audioEngine.playScaleDegree('C', 4, 'major');
      setSoundPhase('feedback');
      await audioEngine.playDegreeInKey('D', 3, 'major');
      expect(checkTrace(trace('scale_degree', '5', { key: { tonic: 'C', scale: 'major' } }), TABLES).problems.join(' '))
        .toMatch(/After the answer it played .*F#.*, outside C major/);
    });

    it('plays a chord on the question\'s root', async () => {
      for (const root of NOTES) {
        for (const item of Object.keys(TRIADS) as (keyof typeof TRIADS)[]) {
          setSoundPhase('feedback'); openQuestionSounds();
          expect(await audioEngine.playChordFeedback(root, TRIADS[item])).toBe(1);
          const [chord] = feedback();
          const rootMidi = midiOf(chord.notes[0]);
          expect(chord.notes.map((n) => midiOf(n) - rootMidi), `${root} ${item}`).toEqual(TRIADS[item]);
          expect(chord.notes[0].replace(/\d+$/, '')).toBe(root);
        }
      }
    });

    it('plays the last two chords of each cadence, in the key', async () => {
      const ending: Record<string, [number, number]> = { authentic: [7, 0], plagal: [5, 0], half: [2, 7], deceptive: [7, 9] };
      for (const tonic of NOTES) {
        for (const kind of ['authentic', 'plagal', 'half', 'deceptive'] as const) {
          setSoundPhase('question'); openQuestionSounds();
          await audioEngine.playCadence(tonic, kind, 'major');
          setSoundPhase('feedback');
          await audioEngine.playCadenceEnding(tonic, kind, 'major');
          const t = trace('cadence', kind, { key: { tonic, scale: 'major' } });
          const r = checkTrace(t, TABLES);
          expect(r.checked).toBe(true);
          expect(r.problems, `${tonic} ${kind}`).toEqual([]);
          const asked = t.heard.filter((h) => h.phase === 'question').slice(-2);
          const after = t.heard.filter((h) => h.phase === 'feedback');
          expect(after.map((h) => h.notes), `${tonic} ${kind}`).toEqual(asked.map((h) => h.notes));
          const roots = after.map((h) => (midiOf(h.notes[0]) - NOTES.indexOf(tonic) + 120) % 12);
          // Each chord's lowest note is its root, in close position.
          expect(roots, `${tonic} ${kind}`).toEqual(ending[kind]);
        }
      }
    });

    it('plays each mode going up from the question\'s root, over its low home note', async () => {
      for (const root of NOTES) {
        for (const mode of Object.keys(MODES) as (keyof typeof MODES)[]) {
          setSoundPhase('feedback'); openQuestionSounds();
          await audioEngine.playModeUp(root, mode);
          const heard = feedback();
          const low = midiOf(heard[0].notes[0]);
          const tonic = low + 12;
          expect(heard[0].notes[0], `${root} ${mode}`).toBe(`${root}3`);
          expect(heard.slice(1).map((h) => midiOf(h.notes[0]) - tonic), `${root} ${mode}`).toEqual([...MODES[mode], 12]);
        }
      }
    });

    it('plays Smooth or Rough\'s pair note by note, then a pair of the other kind on the same note', async () => {
      for (const [kind, other] of [['smooth', 'rough'], ['rough', 'smooth']] as const) {
        for (const semis of CONSONANCE_SEMIS[kind]) {
          expect(CONSONANCE_SEMIS[other], `${kind} ${semis}`).toContain(CONSONANCE_CONTRAST[semis]);
        }
      }
      audioEngine.setSynthType('sine');
      for (const root of NOTES) {
        for (const item of ['smooth', 'rough'] as const) {
          for (const semis of CONSONANCE_SEMIS[item]) {
            const contrast = CONSONANCE_CONTRAST[semis];
            setSoundPhase('question'); openQuestionSounds();
            await audioEngine.playAcoustic('consonance', item, root, semis);
            setSoundPhase('feedback');
            const first = await audioEngine.playAcousticFeedback('consonance', item, root, semis, { broken: true });
            await audioEngine.playAcousticFeedback('consonance', item === 'smooth' ? 'rough' : 'smooth', root, contrast);
            const t = trace('acoustic', item, { root });
            expect(checkTrace(t, TABLES).problems, `${root} ${item} ${semis}`).toEqual([]);
            expect(first).toBeCloseTo(2.4, 5);
            // One at a time (Tone's clock is stubbed at 0 here, so each call starts at 0).
            const r = midiOf(`${root}4`);
            const steps = () => feedback().map((h) => h.notes.map((n) => midiOf(n) - r));
            openQuestionSounds();
            await audioEngine.playAcousticFeedback('consonance', item, root, semis, { broken: true });
            expect(steps(), `${root} ${item} ${semis}`).toEqual([[0], [semis], [0, semis]]);
            await audioEngine.playAcousticFeedback('consonance', item === 'smooth' ? 'rough' : 'smooth', root, contrast);
            expect(steps(), `${root} ${item} ${semis}`).toEqual([[0], [contrast]]);
          }
        }
      }
    });

    it('flags a Smooth or Rough comparison that isn\'t on the question\'s note', async () => {
      setSoundPhase('question'); openQuestionSounds();
      await audioEngine.playAcoustic('consonance', 'smooth', 'C', 7);
      setSoundPhase('feedback');
      await audioEngine.playAcousticFeedback('consonance', 'rough', 'D', 6);
      expect(checkTrace(trace('acoustic', 'smooth', { root: 'C' }), TABLES).problems.join(' ')).toMatch(/After the answer it played .*G#4/);
    });
  });
});
