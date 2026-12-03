// The coach: what a learner should sing next, chosen from their voice profile.
//
// It does three jobs. It picks the day's focus (the skill that most needs work). It builds
// the daily tune-up around that focus, in the notes that learner can sing. And inside a
// session it reacts to what just happened: a missed note is taught, not just asked again.
// Pure, so the choices are unit-tested.

import {
  comfort,
  laneCents,
  need,
  measureNow,
  type SkillKey,
  type VoiceProfile,
  type VoiceRange,
} from './profile';
import type { RoundKind, RoundResult, RoundSpec, SlideShape } from './rounds';
import { SONGS, fitKey, getSong, phraseNotes } from './songs';

export type Focus = 'pitch' | 'start' | 'steady' | 'ear';

const FOCUS_ORDER: Focus[] = ['pitch', 'steady', 'start', 'ear'];

/**
 * The skill to work on today. Matching a note comes before everything: until a learner is
 * roughly in tune, the other skills have nothing to stand on. After that it's whichever
 * needs most, with skills never yet measured getting their turn.
 */
export function pickFocus(p: VoiceProfile): Focus {
  const accuracy = measureNow(p, 'accuracy');
  if (accuracy === null || accuracy > 60) return 'pitch';
  let best: Focus = 'pitch';
  let most = -1;
  for (const f of FOCUS_ORDER) {
    const n = need(p, f as SkillKey);
    if (n > most + 1e-9) { most = n; best = f; }
  }
  return best;
}

const FOCUS_COPY: Record<Focus, { title: string; why: string }> = {
  pitch: { title: 'Finding the note', why: 'Hear a note, sing it back, and watch your line meet it.' },
  steady: { title: 'Holding steady', why: 'Keep a note still from its first second to its last.' },
  start: { title: 'Clean starts', why: 'Land on a note at once, without sliding up to it.' },
  ear: { title: 'Hearing yourself', why: 'Sing with the line hidden, and learn to tell where you are.' },
};

/** What the tune-up card says about today. */
export function todayCopy(p: VoiceProfile): { focus: Focus; title: string; why: string } {
  const focus = pickFocus(p);
  return { focus, ...FOCUS_COPY[focus] };
}

type Rand = () => number;

function pick<T>(xs: T[], rand: Rand): T {
  return xs[Math.min(xs.length - 1, Math.floor(rand() * xs.length))];
}

/**
 * A note to sing: within `reach` semitones of home (and always inside the comfortable
 * range), never the one just asked.
 */
export function pickNote(range: VoiceRange, reach: number, avoid: number | null, rand: Rand): number {
  const { low, high } = comfort(range);
  const choices: number[] = [];
  for (let m = Math.max(low, range.home - reach); m <= Math.min(high, range.home + reach); m++) {
    if (m !== avoid) choices.push(m);
  }
  return choices.length ? pick(choices, rand) : range.home;
}

/** How far from home notes may be: close while matching is new, the whole range once it's secure. */
function reachFor(p: VoiceProfile): number {
  const accuracy = measureNow(p, 'accuracy');
  if (accuracy === null) return 2;
  if (accuracy > 60) return 3;
  if (accuracy > 35) return 5;
  return 24;
}

function slide(range: VoiceRange, shape: SlideShape): RoundSpec {
  const { low, high } = comfort(range);
  return { kind: 'slide', low, high, home: range.home, shape };
}

function focusRound(focus: Focus, p: VoiceProfile, range: VoiceRange, avoid: number | null, rand: Rand): RoundSpec {
  const lane = laneCents(p);
  const target = pickNote(range, reachFor(p), avoid, rand);
  switch (focus) {
    case 'pitch': return { kind: 'echo', target, lane };
    case 'steady': return { kind: 'steady', target, lane, holdMs: 5000 };
    case 'start': return { kind: 'landing', target, lane };
    case 'ear': return { kind: 'blind', target, lane };
  }
}

/** The next line of the songbook for this learner, in their key. Null without a range. */
export function songRound(p: VoiceProfile): RoundSpec | null {
  if (!p.range) return null;
  const song = getSong(p.song.id) ?? SONGS[0];
  const phrase = Math.min(p.song.phrase, song.phrases.length - 1);
  return { kind: 'phrase', songId: song.id, phrase, key: fitKey(song, comfort(p.range)), lane: Math.max(50, laneCents(p)) };
}

/** Moves the tune-up's place in the songbook on by one line, and to the next song after the last. */
export function advanceSong(p: VoiceProfile): VoiceProfile {
  const song = getSong(p.song.id) ?? SONGS[0];
  if (p.song.phrase + 1 < song.phrases.length) return { ...p, song: { id: song.id, phrase: p.song.phrase + 1 } };
  const next = SONGS[(SONGS.findIndex((s) => s.id === song.id) + 1) % SONGS.length];
  return { ...p, song: { id: next.id, phrase: 0 } };
}

/**
 * Today's tune-up, about four minutes: a siren to warm up, the home note, three rounds on
 * the day's focus, one with the line hidden (so the skill doesn't depend on the screen),
 * and a line of a song.
 */
export function planTuneUp(p: VoiceProfile, rand: Rand = Math.random): RoundSpec[] {
  const range = p.range;
  if (!range) return [];
  const lane = laneCents(p);
  const focus = pickFocus(p);
  const rounds: RoundSpec[] = [slide(range, 'hill'), { kind: 'echo', target: range.home, lane }];
  let last: number | null = range.home;
  for (let i = 0; i < 3; i++) {
    const r = focusRound(focus, p, range, last, rand);
    if ('target' in r) last = r.target;
    rounds.push(r);
  }
  // One round on something else, so every skill is measured within a few days.
  const other: Focus = focus === 'ear' ? 'steady' : 'ear';
  const accuracy = measureNow(p, 'accuracy');
  rounds.push(focusRound(accuracy !== null && accuracy <= 80 ? other : 'pitch', p, range, last, rand));
  const song = songRound(p);
  if (song) rounds.push(song);
  return rounds;
}

/** A set of rounds of one kind, for the practice room. */
export function drill(kind: RoundKind, p: VoiceProfile, rand: Rand = Math.random): RoundSpec[] {
  const range = p.range;
  if (!range) return [];
  const lane = laneCents(p);
  const reach = reachFor(p);
  let last: number | null = null;
  const next = () => (last = pickNote(range, reach, last, rand));
  switch (kind) {
    case 'echo': return [{ kind, target: (last = range.home), lane }, ...[1, 2, 3, 4].map(() => ({ kind, target: next(), lane }))];
    case 'blind': return [1, 2, 3, 4, 5].map(() => ({ kind, target: next(), lane }));
    case 'landing': return [1, 2, 3, 4, 5].map(() => ({ kind, target: next(), lane }));
    case 'steady': return [1, 2, 3].map(() => ({ kind, target: next(), lane, holdMs: 6000 }));
    case 'slide': return (['hill', 'valley', 'wave'] as SlideShape[]).map((shape) => slide(range, shape));
    case 'steps': {
      // Jumps from home, growing: a step, a third, a fifth.
      const { low, high } = comfort(range);
      const up = [2, 4, 7].filter((d) => range.home + d <= high).map((d) => [range.home, range.home + d]);
      const down = [-2, -3].filter((d) => range.home + d >= low).map((d) => [range.home, range.home + d]);
      return [...up, ...down].slice(0, 5).map((notes) => ({ kind, notes, lane }));
    }
    case 'phrase': {
      const song = songRound(p);
      return song ? [song] : [];
    }
  }
}

/** Every line of one song, in the learner's key. */
export function songRounds(songId: string, p: VoiceProfile): RoundSpec[] {
  const song = getSong(songId);
  if (!song || !p.range) return [];
  const key = fitKey(song, comfort(p.range));
  const lane = Math.max(50, laneCents(p));
  return song.phrases.map((_, phrase) => ({ kind: 'phrase' as const, songId, phrase, key, lane }));
}

/**
 * Teaching at the point of failure: the rounds to do next when this one went wrong (none
 * to carry on). A missed echo comes back once with a wider band and coaching to slide. A
 * song line with a note that slipped gives that one jump on its own, then the line again.
 */
export function followUp(spec: RoundSpec, result: RoundResult): RoundSpec[] {
  if (!result.heard) return [];
  if (spec.kind === 'echo' && !spec.assist && !result.passed) {
    return [{ kind: 'echo', target: spec.target, lane: Math.max(spec.lane, 100), assist: true }];
  }
  if (spec.kind === 'phrase' && !spec.again && result.trouble != null && result.trouble > 0) {
    const song = getSong(spec.songId);
    if (!song) return [];
    const notes = phraseNotes(song, spec.phrase, spec.key);
    const word = notes[result.trouble].word ?? undefined;
    return [
      { kind: 'steps', notes: [notes[result.trouble - 1].midi, notes[result.trouble].midi], lane: spec.lane, from: word },
      { ...spec, again: true },
    ];
  }
  return [];
}
