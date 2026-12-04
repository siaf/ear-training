import { describe, expect, it } from 'vitest';
import { createVoiceDetector } from '../../lib/voicePitch';
import { slideKeys, type RoundSpec } from '../rounds';
import { fitKey, getSong, phraseNotes } from '../songs';
import { listen, pool, score, toTrace } from './listen';
import { homeOf, ladder, playRound, rangeOf } from './play';
import { LAPTOP_MIC, PHONE_MIC, SINGERS, STUDIO_MIC, perform, type Singer, type SungNote } from './synth';

// Made-up singers through the app's own pitch detector, smoother and rounds. These hold the
// numbers scripts/voice-bench.ts settled on; run the bench for the full tables. They are
// not a real voice: docs/voice-studio.md says what that leaves untested.

const by = (name: string): Singer => SINGERS.find((s) => s.name === name) as Singer;
const plain = by('steady "ah"');
const vibrato = by('vibrato');
const wide = by('wide slow vibrato');
const beginner = by('unsteady beginner');
const woman = by('woman, vibrato "oh"');
const child = by('child');

function ladderScore(singer: Singer, mic = PHONE_MIC, smoothed = true) {
  const [low, high] = rangeOf(singer);
  const { notes, totalMs } = ladder(low, high, 650, 250, 3);
  const perf = perform(notes, singer, mic, totalMs, 7);
  const heard = listen(perf.audio, perf.sampleRate, { detector: createVoiceDetector(perf.sampleRate) });
  return score(smoothed ? toTrace(heard) : heard, perf);
}

describe('the pitch detector, on made-up singers', () => {
  it('hears a clear voice across its whole range through a phone mic, and gets the note right', () => {
    for (const singer of [plain, woman]) {
      const s = ladderScore(singer, PHONE_MIC, false);
      expect(s.recall, singer.name).toBeGreaterThan(0.97);
      expect(s.gross, singer.name).toBeLessThan(0.02);
      expect(s.octave, singer.name).toBeLessThan(0.005);
      expect(s.fineCents, singer.name).toBeLessThan(8);
    }
  });

  it('hears a low man’s voice, down to E2, which the first detector could not', () => {
    const { notes, totalMs } = ladder(40, 47, 700, 250);
    for (const mic of [PHONE_MIC, LAPTOP_MIC]) {
      const perf = perform(notes, plain, mic, totalMs, 3);
      const s = score(listen(perf.audio, perf.sampleRate, { detector: createVoiceDetector(perf.sampleRate) }), perf);
      expect(s.recall).toBeGreaterThan(0.97);
      expect(s.gross).toBeLessThan(0.02);
    }
  });

  it('keeps a creaky start and a wavering beginner on the right octave', () => {
    const scores = [by('creaky start'), beginner, vibrato].map((s) => ladderScore(s, LAPTOP_MIC));
    expect(pool(scores).octave).toBeLessThan(0.005);
    expect(pool(scores).gross).toBeLessThan(0.03);
    expect(pool(scores).recall).toBeGreaterThan(0.95);
  });

  it('hears nothing in a noisy room with nobody singing', () => {
    for (const noise of [0.003, 0.012, 0.03]) {
      const perf = perform([], plain, { ...PHONE_MIC, noise }, 4000, 5);
      const heard = listen(perf.audio, perf.sampleRate, { detector: createVoiceDetector(perf.sampleRate) });
      expect(heard.filter((h) => h.midi !== null).length / heard.length).toBeLessThan(0.01);
    }
  });

  it('gives no pitch to a consonant with no note after it', () => {
    const hiss: SungNote[] = Array.from({ length: 6 }, (_, i) => ({ startMs: 200 + i * 450, endMs: 380 + i * 450, midi: 60, consonantMs: 180 }));
    const perf = perform(hiss, { ...plain, level: 0.15 }, PHONE_MIC, 3200, 12);
    const heard = listen(perf.audio, perf.sampleRate, { detector: createVoiceDetector(perf.sampleRate) });
    expect(heard.filter((h) => h.midi !== null).length / heard.length).toBeLessThan(0.02);
  });

  it('works at 44.1 kHz and at half the usual frame rate', () => {
    const { notes, totalMs } = ladder(48, 60, 650, 250, 4);
    const perf = perform(notes, plain, LAPTOP_MIC, totalMs, 9);
    const s = score(listen(perf.audio, perf.sampleRate, { fps: 30, detector: createVoiceDetector(perf.sampleRate) }), perf);
    expect(s.recall).toBeGreaterThan(0.97);
    expect(s.gross).toBeLessThan(0.02);
  });
});

describe('rounds, sung by made-up singers', () => {
  const echo = (singer: Singer, offset: number, extra: Partial<SungNote> = {}) => {
    const target = homeOf(singer);
    return playRound({ kind: 'echo', target, lane: 50 }, [{ startMs: 300, endMs: 2300, midi: target + offset / 100, ...extra }], singer, PHONE_MIC, { totalMs: 2500 }).result;
  };

  it('echo: a note inside the band matches for every kind of voice, vibrato included', () => {
    for (const singer of [vibrato, wide, beginner, woman]) {
      for (const offset of [35, -35]) {
        const r = echo(singer, offset);
        expect(r.passed, `${singer.name} at ${offset}¢`).toBe(true);
        expect(Math.abs((r.cents as number) - offset), `${singer.name} at ${offset}¢`).toBeLessThan(22);
      }
    }
  });

  it('echo: a note outside the band does not, and the miss is measured right', () => {
    for (const singer of [plain, vibrato, child]) {
      for (const offset of [-70, 150]) {
        const r = echo(singer, offset);
        expect(r.passed, `${singer.name} at ${offset}¢`).toBe(false);
        expect(Math.abs((r.cents as number) - offset), `${singer.name} at ${offset}¢`).toBeLessThan(15);
      }
    }
  });

  it('echo: sliding up into the note still matches', () => {
    for (const singer of [plain, woman]) expect(echo(singer, 0, { scoopCents: -150, scoopMs: 300 }).passed, singer.name).toBe(true);
  });

  it('clean start: straight on passes, a scoop does not', () => {
    for (const singer of [plain, woman]) {
      const target = homeOf(singer);
      const spec: RoundSpec = { kind: 'landing', target, lane: 50 };
      expect(playRound(spec, [{ startMs: 300, endMs: 1700, midi: target }], singer, LAPTOP_MIC, { totalMs: 1800 }).result.passed, singer.name).toBe(true);
      const scooped = playRound(spec, [{ startMs: 300, endMs: 1700, midi: target, scoopCents: -150, scoopMs: 350 }], singer, LAPTOP_MIC, { totalMs: 1800 }).result;
      expect(scooped.passed, singer.name).toBe(false);
      expect(scooped.measures.onset, singer.name).toBeGreaterThan(60);
    }
  });

  it('hold steady: vibrato is steady, and a note that sinks out of the band is not', () => {
    for (const singer of [vibrato, wide]) {
      const target = homeOf(singer);
      const spec: RoundSpec = { kind: 'steady', target, lane: 50, holdMs: 3000 };
      const level = playRound(spec, [{ startMs: 300, endMs: 3900, midi: target }], singer, PHONE_MIC, { totalMs: 4000 }).result;
      expect(level.passed, singer.name).toBe(true);
      expect(level.measures.wobble, singer.name).toBeLessThan(20);
      const sinking = playRound(spec, [{ startMs: 300, endMs: 3900, midi: target + 0.2, toMidi: target - 1.4 }], singer, PHONE_MIC, { totalMs: 4000 }).result;
      expect(sinking.passed, singer.name).toBe(false);
    }
  });

  it('siren: a voice on the line follows it', () => {
    for (const singer of [woman]) {
      const home = homeOf(singer);
      const spec = { kind: 'slide', low: home - 5, high: home + 5, home, shape: 'hill' } as const;
      const keys = slideKeys(spec);
      const notes: SungNote[] = [];
      for (let i = 0; i + 1 < keys.length; i++) notes.push({ startMs: keys[i].t, endMs: keys[i + 1].t, midi: keys[i].midi, toMidi: keys[i + 1].midi });
      const r = playRound(spec, notes, singer, STUDIO_MIC).result;
      expect(r.passed, singer.name).toBe(true);
      expect(r.measures.follow, singer.name).toBeGreaterThan(0.9);
    }
  });

  it('song line: sung in tune on “la”, late or a little flat, it passes; a semitone flat, it does not', () => {
    const song = getSong('twinkle')!;
    for (const singer of [plain, woman]) {
      const home = homeOf(singer);
      const key = fitKey(song, { low: home - 7, high: home + 9 });
      const timed = phraseNotes(song, 0, key);
      const line = (offset: number, late: number): SungNote[] =>
        timed.map((n) => ({ startMs: n.startMs + late, endMs: n.endMs + late - 40, midi: n.midi + offset / 100, consonantMs: 70 }));
      const spec: RoundSpec = { kind: 'phrase', songId: song.id, phrase: 0, key, lane: 50 };
      expect(playRound(spec, line(0, 0), singer, LAPTOP_MIC).result.score, singer.name).toBe(1);
      expect(playRound(spec, line(-25, 200), singer, LAPTOP_MIC).result.passed, singer.name).toBe(true);
      expect(playRound(spec, line(-100, 0), singer, LAPTOP_MIC).result.passed, singer.name).toBe(false);
    }
  });
});
