import { describe, expect, it } from 'vitest';
import { CURRICULUM } from '../curriculum';
import { lessonRange, lessonRound, roundNote } from './lessonRounds';
import { comfort, makeRange } from './profile';
import { createRun, roundExtent } from './rounds';
import { getSong, songSpan } from './songs';

const measured = makeRange(52, 45, 64, 1); // A2–E4, humming on E3
const fromHum = lessonRange(null, 'A3');
const first = () => 0;

describe('the range a lesson sings in', () => {
  it('is the studio’s measured range when there is one', () => {
    expect(lessonRange(measured, 'A3')).toBe(measured);
  });

  it('is a few notes around the hummed note otherwise', () => {
    expect(fromHum.home).toBe(57);
    expect(fromHum.low).toBe(55);
    expect(fromHum.high).toBe(62);
  });
});

describe('the round each question asks', () => {
  it('sirens take a new shape each time, inside the comfortable range', () => {
    const shapes = [0, 1, 2, 3].map((i) => lessonRound({ kind: 'slide' }, i, measured, 50));
    expect(shapes.map((s) => (s.kind === 'slide' ? s.shape : null))).toEqual(['hill', 'valley', 'wave', 'hill']);
    const { low, high } = comfort(measured);
    expect(shapes[0]).toMatchObject({ low, high, home: 52 });
  });

  it('single-note rounds start on the learner’s own note and move out from it', () => {
    for (const kind of ['steady', 'landing', 'blind'] as const) {
      const spec = lessonRound({ kind }, 0, measured, 65);
      expect(spec).toMatchObject({ kind, target: 52, lane: 65 });
      const later = lessonRound({ kind }, 3, measured, 65, 52, first);
      const note = roundNote(later) as number;
      expect(note).not.toBe(52);
      expect(Math.abs(note - 52)).toBeLessThanOrEqual(5);
      expect(note).toBeGreaterThanOrEqual(comfort(measured).low);
    }
    expect(lessonRound({ kind: 'steady', holdMs: 4000 }, 0, measured, 50)).toMatchObject({ holdMs: 4000 });
  });

  it('a song lesson asks its lines in order, in a key that fits the voice, never tighter than a quarter tone', () => {
    const song = getSong('twinkle')!;
    const lines = song.phrases.map((_, i) => lessonRound({ kind: 'phrase', songId: 'twinkle' }, i, measured, 30));
    expect(lines.map((l) => (l.kind === 'phrase' ? l.phrase : -1))).toEqual([0, 1, 2, 3, 4, 5]);
    const span = songSpan(song);
    for (const line of lines) {
      if (line.kind !== 'phrase') throw new Error('not a phrase');
      expect(line.lane).toBe(50);
      expect(line.key + span.low).toBeGreaterThanOrEqual(measured.low);
      expect(line.key + span.high).toBeLessThanOrEqual(measured.high);
    }
  });

  it('every voice-round lesson on the path builds a round that runs, with or without a measured range', () => {
    const lessons = CURRICULUM.filter((l) => l.acousticKind === 'voice_round');
    expect(lessons.length).toBeGreaterThanOrEqual(6);
    for (const lesson of lessons) {
      for (const range of [measured, fromHum]) {
        for (let i = 0; i < (lesson.maxQuestions ?? 5); i++) {
          const spec = lessonRound(lesson.voiceRound!, i, range, 50);
          const run = createRun(spec);
          expect(run.view(0).done, `${lesson.id} #${i}`).toBe(false);
          const [low, high] = roundExtent(spec);
          expect(high, lesson.id).toBeGreaterThanOrEqual(low);
        }
      }
      if (lesson.voiceRound?.kind === 'phrase') {
        // One question per line of the song.
        expect(lesson.maxQuestions, lesson.id).toBe(getSong(lesson.voiceRound.songId ?? '')?.phrases.length);
      }
    }
  });
});
