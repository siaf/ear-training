import { describe, expect, it } from 'vitest';
import { FREE_SONGS, drillIsFree, songIsFree } from './plan';
import { ROUND_TITLES, type RoundKind } from './rounds';
import { SONGS } from './songs';

describe('what the voice studio gives free', () => {
  it('opens Echo in the practice room, and keeps the other drills for Pro', () => {
    expect(drillIsFree('echo')).toBe(true);
    const others = (Object.keys(ROUND_TITLES) as RoundKind[]).filter((k) => k !== 'echo');
    expect(others.filter(drillIsFree)).toEqual([]);
  });

  it('opens the first songs of the book: the two a narrow voice can sing', () => {
    expect(SONGS.filter((s) => songIsFree(s.id)).map((s) => s.id)).toEqual(SONGS.slice(0, FREE_SONGS).map((s) => s.id));
    expect(FREE_SONGS).toBe(2);
    expect(songIsFree('not_a_song')).toBe(false);
  });
});
