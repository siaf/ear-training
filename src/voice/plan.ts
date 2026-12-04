import type { RoundKind } from './rounds';
import { SONGS } from './songs';

// What the voice studio gives free, and what is Pro.
//
// Free is everything a learner needs to get better a little each day: finding their range,
// the whole daily tune-up (its help rounds and its line of a song included), and the voice
// print with its then-and-now. Pro is practising as much as you like: any drill and any
// song, whenever you want. The tune-up may ask a round kind or a song line that is Pro in
// the practice room; that is on purpose, the daily session is never cut short.
//
// Changing this changes what the plans promise: see "Free and Pro copy" in AGENTS.md.

/** Practice-room drills open to everyone. */
export const FREE_DRILLS: RoundKind[] = ['echo'];

/** How many songs, from the front of the songbook, are open to everyone. */
export const FREE_SONGS = 2;

export function drillIsFree(kind: RoundKind): boolean {
  return FREE_DRILLS.includes(kind);
}

export function songIsFree(songId: string): boolean {
  const i = SONGS.findIndex((s) => s.id === songId);
  return i >= 0 && i < FREE_SONGS;
}
