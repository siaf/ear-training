import { noteNameToMidi } from '../lib/pitchDetect';
import { pickNote } from './coach';
import { comfort, makeRange, type VoiceRange } from './profile';
import type { RoundSpec, SlideShape } from './rounds';
import { fitKey, getSong } from './songs';

// The voice studio's rounds as lessons on the ear-training path. A lesson of this kind
// (acousticKind 'voice_round') asks one round per question: a siren, a held note, a clean
// start, a note sung with the line hidden, or a line of a song. The round does its own
// playing and listening on the lesson screen; passing it is a right answer.

/** What a path lesson asks for: which round, and which song for a lesson that sings one. */
export interface LessonVoiceRound {
  kind: 'slide' | 'steady' | 'landing' | 'blind' | 'phrase';
  songId?: string;
  /** steady: how long to hold, in ms. Defaults to 5 seconds. */
  holdMs?: number;
}

/**
 * The notes to ask of this learner: the studio's measured range when they have one, and
 * otherwise a small range around the note they hummed at the voice check (or their voice
 * setting's own note).
 */
export function lessonRange(measured: VoiceRange | null, homeNote: string): VoiceRange {
  if (measured) return measured;
  return makeRange(noteNameToMidi(homeNote), null, null, 0);
}

const SHAPES: SlideShape[] = ['hill', 'valley', 'wave'];

/**
 * The round for question number `index` (from 0) of a lesson. `previous` is the note the
 * question before asked for, so the same one doesn't come twice running.
 */
export function lessonRound(
  cfg: LessonVoiceRound,
  index: number,
  range: VoiceRange,
  lane: number,
  previous: number | null = null,
  rand: () => number = Math.random,
): RoundSpec {
  // Start on the learner's own note and move out from it as the lesson goes on.
  const note = () => (index === 0 ? range.home : pickNote(range, 2 + index, previous, rand));
  switch (cfg.kind) {
    case 'slide': {
      const { low, high } = comfort(range);
      return { kind: 'slide', low, high, home: range.home, shape: SHAPES[index % SHAPES.length] };
    }
    case 'steady':
      return { kind: 'steady', target: note(), lane, holdMs: cfg.holdMs ?? 5000 };
    case 'landing':
      return { kind: 'landing', target: note(), lane };
    case 'blind':
      return { kind: 'blind', target: note(), lane };
    case 'phrase': {
      const song = getSong(cfg.songId ?? '');
      if (!song) return { kind: 'steady', target: range.home, lane, holdMs: 5000 };
      return {
        kind: 'phrase',
        songId: song.id,
        phrase: index % song.phrases.length,
        key: fitKey(song, comfort(range)),
        // A tune's notes go by quickly: never tighter than a quarter tone either side.
        lane: Math.max(50, lane),
      };
    }
  }
}

/** The note a round asks for, to pass to the next question as `previous`. */
export function roundNote(spec: RoundSpec): number | null {
  return 'target' in spec ? spec.target : null;
}
