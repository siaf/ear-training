// The voice studio's bench: made-up singers (src/voice/sim/synth.ts) run through the app's
// own pitch detector and smoother, and scored against what was truly sung.
//
//   npx vite-node scripts/voice-bench.ts            every table
//   npx vite-node scripts/voice-bench.ts notes      only the tables whose name has "notes"
//
// It prints how often the detector hears a voice, how often it is wrong, and how far off,
// for each kind of voice, each part of the range and each microphone. Use it before and
// after changing src/lib/pitchDetect.ts or src/voice/trace.ts. The unit tests
// (src/voice/sim/*.test.ts) hold the numbers it settled on.

import { createPitchDetector } from '../src/lib/pitchDetect';
import { createVoiceDetector } from '../src/lib/voicePitch';
import { listen, pool, score, toTrace, type Detector, type Score } from '../src/voice/sim/listen';
import { homeOf, ladder, playRound, rangeOf } from '../src/voice/sim/play';
import { LAPTOP_MIC, PHONE_MIC, SINGERS, STUDIO_MIC, perform, type Mic, type Singer, type SungNote } from '../src/voice/sim/synth';
import { slideKeys } from '../src/voice/rounds';
import { fitKey, getSong, phraseNotes } from '../src/voice/songs';

const only = process.argv[2] ?? '';
// DET=old runs the detector the app had before (pitchfinder's YIN and AMDF), to compare.
const makeDetector: (sr: number) => Detector = process.env.DET === 'old' ? createPitchDetector : (sr) => createVoiceDetector(sr);
console.log(`detector: ${process.env.DET === 'old' ? 'old (YIN + AMDF)' : 'voice'}`);
const want = (name: string) => !only || name.includes(only);

const pct = (x: number) => `${(x * 100).toFixed(1).padStart(5)}%`;
const row = (label: string, s: Score) =>
  `${label.padEnd(34)} heard ${pct(s.recall)}  wrong ${pct(s.gross)}  octave ${pct(s.octave)}  off by ${s.fineCents.toFixed(1).padStart(4)}¢  false ${pct(s.falseAlarm)}`;

const MICS: Array<[string, Mic]> = [['studio mic', STUDIO_MIC], ['phone mic', PHONE_MIC], ['laptop mic', LAPTOP_MIC]];

function scoreLadder(singer: Singer, mic: Mic, opts: { detector?: (sr: number) => Detector; smoothed?: boolean; fps?: number; seed?: number } = {}): Score {
  const [low, high] = rangeOf(singer);
  const { notes, totalMs } = ladder(low, high);
  const perf = perform(notes, singer, mic, totalMs, opts.seed ?? 7);
  const heard = listen(perf.audio, perf.sampleRate, { fps: opts.fps, detector: (opts.detector ?? makeDetector)(perf.sampleRate) });
  return score(opts.smoothed === false ? heard : toTrace(heard), perf);
}

if (want('notes')) {
  for (const [micName, mic] of MICS) {
    console.log(`\n== held notes, every semitone of the range · ${micName} · raw detector ==`);
    const all: Score[] = [];
    for (const singer of SINGERS) {
      const s = scoreLadder(singer, mic, { smoothed: false });
      all.push(s);
      console.log(row(singer.name, s));
    }
    console.log(row('ALL', pool(all)));
  }
}

if (want('smooth')) {
  for (const [micName, mic] of MICS) {
    console.log(`\n== the same, after the studio's smoother · ${micName} ==`);
    const all: Score[] = [];
    for (const singer of SINGERS) {
      const s = scoreLadder(singer, mic);
      all.push(s);
      console.log(row(singer.name, s));
    }
    console.log(row('ALL', pool(all)));
  }
}

if (want('register')) {
  console.log('\n== by part of the range (a man\'s "ah", phone mic, raw detector) ==');
  const singer = SINGERS[0];
  for (const [low, high] of [[36, 40], [41, 45], [46, 50], [51, 57], [58, 64], [65, 69]] as Array<[number, number]>) {
    const { notes, totalMs } = ladder(low, high);
    const perf = perform(notes, singer, PHONE_MIC, totalMs, 3);
    const heard = listen(perf.audio, perf.sampleRate, { detector: makeDetector(perf.sampleRate) });
    console.log(row(`MIDI ${low}–${high}`, score(heard, perf)));
  }
}

if (want('quiet')) {
  console.log('\n== nobody singing: how often a pitch is "heard" anyway ==');
  const silentSinger = SINGERS[0];
  const rooms: Array<[string, Mic]> = [
    ['quiet room', { ...PHONE_MIC, noise: 0.001 }],
    ['noisy room', { ...PHONE_MIC, noise: 0.01 }],
    ['loud fan', { ...PHONE_MIC, noise: 0.03 }],
    ['mains hum, 100 Hz', { ...STUDIO_MIC, humHz: 100, hum: 0.01 }],
    ['mains hum, 120 Hz', { ...STUDIO_MIC, humHz: 120, hum: 0.02 }],
  ];
  for (const [name, mic] of rooms) {
    const perf = perform([], silentSinger, mic, 6000, 5);
    const heard = listen(perf.audio, perf.sampleRate, { detector: makeDetector(perf.sampleRate) });
    console.log(row(name, score(heard, perf)), '| smoothed', pct(score(toTrace(heard), perf).falseAlarm));
  }
}

if (want('rounds')) {
  // Whole rounds, as the session runs them. Each cell is how many of the singers passed.
  const cast = SINGERS;
  const tally = (label: string, passed: boolean[], note = '') =>
    console.log(`${label.padEnd(46)} ${String(passed.filter(Boolean).length).padStart(2)}/${passed.length} pass  ${note}`);
  const names = (xs: Singer[]) => xs.map((s) => s.name).join(', ');

  for (const [micName, mic] of [['phone mic', PHONE_MIC], ['laptop mic', LAPTOP_MIC]] as Array<[string, Mic]>) {
    console.log(`\n== echo: sing a note back (band ±50¢) · ${micName} ==`);
    for (const offset of [0, 20, -20, 40, -40, 65, -65, 90, 150]) {
      const failed: Singer[] = [];
      const errs: number[] = [];
      const passed = cast.map((singer) => {
        const target = homeOf(singer);
        const { result } = playRound({ kind: 'echo', target, lane: 50 }, [{ startMs: 500, endMs: 3600, midi: target + offset / 100 }], singer, mic);
        if (result.cents !== null) errs.push(Math.abs(result.cents - offset));
        if (!result.passed) failed.push(singer);
        return result.passed;
      });
      const want = Math.abs(offset) <= 50;
      tally(`sung ${offset >= 0 ? '+' : ''}${offset}¢ (should ${want ? 'pass' : 'miss'})`, passed, `reported within ${Math.max(0, ...errs).toFixed(0)}¢ of the truth${want && failed.length ? ` · missed: ${names(failed)}` : ''}`);
    }

    console.log(`\n== echo with a scoop: start 150¢ under, arrive in 300 ms · ${micName} ==`);
    tally('scoop then in tune (should pass)', cast.map((singer) => {
      const target = homeOf(singer);
      return playRound({ kind: 'echo', target, lane: 50 }, [{ startMs: 500, endMs: 3600, midi: target, scoopCents: -150, scoopMs: 300 }], singer, mic).result.passed;
    }));

    console.log(`\n== clean start (band ±50¢) · ${micName} ==`);
    for (const [label, scoop, want] of [['straight on', 0, true], ['scoop from 150¢ under', -150, false]] as Array<[string, number, boolean]>) {
      const onsets: number[] = [];
      const passed = cast.map((singer) => {
        const target = homeOf(singer);
        const { result } = playRound({ kind: 'landing', target, lane: 50 }, [{ startMs: 400, endMs: 2400, midi: target, scoopCents: scoop, scoopMs: 350 }], singer, mic);
        if (result.measures.onset !== undefined) onsets.push(result.measures.onset);
        return result.passed;
      });
      tally(`${label} (should ${want ? 'pass' : 'miss'})`, passed, `start measured ${Math.min(...onsets).toFixed(0)}–${Math.max(...onsets).toFixed(0)}¢ off`);
    }

    console.log(`\n== hold steady for 6 s (band ±50¢) · ${micName} ==`);
    for (const [label, drift, want] of [['held level', 0, true], ['sinking 60¢ over the note', -0.6, true], ['sinking 150¢ over the note', -1.5, false]] as Array<[string, number, boolean]>) {
      const wobbles: number[] = [];
      const failed: Singer[] = [];
      const passed = cast.map((singer) => {
        const target = homeOf(singer);
        const { result } = playRound({ kind: 'steady', target, lane: 50, holdMs: 6000 }, [{ startMs: 400, endMs: 7400, midi: target + (drift < 0 ? 0.2 : 0), toMidi: target + (drift < 0 ? 0.2 : 0) + drift }], singer, mic);
        if (result.measures.wobble !== undefined) wobbles.push(result.measures.wobble);
        if (!result.passed) failed.push(singer);
        return result.passed;
      });
      tally(`${label} (should ${want ? 'pass' : 'miss'})`, passed, `wobble measured ${Math.min(...wobbles).toFixed(0)}–${Math.max(...wobbles).toFixed(0)}¢${want && failed.length ? ` · missed: ${names(failed)}` : ''}`);
    }

    console.log(`\n== eyes closed: where were you? · ${micName} ==`);
    for (const [offset, truth] of [[0, 'on'], [30, 'on'], [-90, 'below'], [110, 'above']] as Array<[number, string]>) {
      tally(`sung ${offset >= 0 ? '+' : ''}${offset}¢ → “${truth}”`, cast.map((singer) => {
        const target = homeOf(singer);
        return playRound({ kind: 'blind', target, lane: 50 }, [{ startMs: 400, endMs: 3000, midi: target + offset / 100 }], singer, mic, { guess: truth as 'on' }).result.truth === truth;
      }));
    }

    console.log(`\n== siren: follow the line · ${micName} ==`);
    {
      const shares: number[] = [];
      const passed = cast.map((singer) => {
        const home = homeOf(singer);
        const spec = { kind: 'slide', low: home - 5, high: home + 5, home, shape: 'hill' } as const;
        const keys = slideKeys(spec);
        const notes: SungNote[] = [];
        for (let i = 0; i + 1 < keys.length; i++) notes.push({ startMs: keys[i].t, endMs: keys[i + 1].t, midi: keys[i].midi, toMidi: keys[i + 1].midi });
        const { result } = playRound(spec, notes, singer, mic);
        if (result.measures.follow !== undefined) shares.push(result.measures.follow);
        return result.passed;
      });
      tally('on the line throughout (should pass)', passed, `share on the line ${(Math.min(...shares) * 100).toFixed(0)}–${(Math.max(...shares) * 100).toFixed(0)}%`);
    }

    console.log(`\n== song line: Twinkle, first line (band ±50¢) · ${micName} ==`);
    const song = getSong('twinkle')!;
    for (const [label, offset, late, consonant, wantAll] of [
      ['in tune, on “la”', 0, 0, 70, true],
      ['in tune, legato', 0, 0, 0, true],
      ['in tune, 200 ms late', 0, 200, 70, true],
      ['25¢ flat throughout', -25, 0, 70, true],
      ['80¢ flat throughout', -80, 0, 70, false],
    ] as Array<[string, number, number, number, boolean]>) {
      const hits: number[] = [];
      const failed: Singer[] = [];
      const passed = cast.map((singer) => {
        const key = fitKey(song, { low: homeOf(singer) - 7, high: homeOf(singer) + 9, home: homeOf(singer), at: 0 });
        const timed = phraseNotes(song, 0, key);
        const notes: SungNote[] = timed.map((n) => ({ startMs: n.startMs + late, endMs: n.endMs + late - 40, midi: n.midi + offset / 100, consonantMs: consonant }));
        const { result } = playRound({ kind: 'phrase', songId: song.id, phrase: 0, key, lane: 50 }, notes, singer, mic);
        const graded = (result.notes ?? []).filter((n) => n.graded);
        hits.push(graded.filter((n) => n.hit).length / Math.max(1, graded.length));
        if (result.passed !== wantAll) failed.push(singer);
        return result.passed;
      });
      tally(`${label} (should ${wantAll ? 'pass' : 'miss'})`, passed, `notes hit ${(Math.min(...hits) * 100).toFixed(0)}–${(Math.max(...hits) * 100).toFixed(0)}%${failed.length ? ` · wrong for: ${names(failed)}` : ''}`);
    }
  }
}

if (only === 'sweep') {
  // Try the voice detector's two main settings against the hard cases: quiet and breathy
  // voices on small mics (should be heard), and rooms with nobody singing (should not).
  console.log('\n== sweep: voicedBelow × shortFavor ==');
  const hard = SINGERS.filter((s) => /oo|breathy|beginner|creaky|wide/.test(s.name));
  const rooms: Mic[] = [
    { ...PHONE_MIC, noise: 0.006 }, { ...PHONE_MIC, noise: 0.012 }, { ...PHONE_MIC, noise: 0.03 }, { ...LAPTOP_MIC, noise: 0.02 },
  ];
  // Hisses and taps: consonants with no vowel after them.
  const hiss: SungNote[] = Array.from({ length: 12 }, (_, i) => ({ startMs: 200 + i * 450, endMs: 200 + i * 450 + 180, midi: 60, consonantMs: 180 }));
  for (const minRms of [0.004, 0.0025, 0.0015]) for (const voicedBelow of [0.35, 0.45]) {
    for (const shortFavor of [0.08]) {
      const det = (sr: number) => createVoiceDetector(sr, { voicedBelow, shortFavor, minRms });
      const sung: Score[] = [];
      for (const mic of [PHONE_MIC, LAPTOP_MIC]) for (const singer of hard) sung.push(scoreLadder(singer, mic, { detector: det, smoothed: false }));
      const quiet: Score[] = [];
      for (const mic of rooms) {
        const perf = perform([], SINGERS[0], mic, 8000, 11);
        quiet.push(score(listen(perf.audio, perf.sampleRate, { detector: det(perf.sampleRate) }), perf));
      }
      const perf = perform(hiss, { ...SINGERS[0], level: 0.15 }, PHONE_MIC, 6000, 12);
      const hissed = listen(perf.audio, perf.sampleRate, { detector: det(perf.sampleRate) });
      const hissAlarm = hissed.filter((h) => h.midi !== null).length / hissed.length;
      const s = pool(sung);
      console.log(
        `minRms ${minRms}  voicedBelow ${voicedBelow}  shortFavor ${shortFavor}  hard voices: heard ${pct(s.recall)} wrong ${pct(s.gross)} octave ${pct(s.octave)}  | noise: false ${pct(pool(quiet).falseAlarm)}  hiss: ${pct(hissAlarm)}`,
      );
    }
  }
}
