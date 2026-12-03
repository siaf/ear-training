import { describe, expect, it } from 'vitest';
import { SONGS, fitKey, fitsVoice, phraseLine, phraseNotes, songSpan } from './songs';

describe('the songbook', () => {
  it('has unique ids, and every phrase has notes with sensible lengths', () => {
    expect(new Set(SONGS.map((s) => s.id)).size).toBe(SONGS.length);
    for (const song of SONGS) {
      expect(song.phrases.length).toBeGreaterThanOrEqual(4);
      for (const phrase of song.phrases) {
        expect(phrase.length).toBeGreaterThanOrEqual(5);
        for (const [semis, beats] of phrase) {
          expect(Number.isInteger(semis)).toBe(true);
          expect(beats).toBeGreaterThan(0);
          expect(beats).toBeLessThanOrEqual(4);
        }
      }
    }
  });

  it('uses only notes of the major scale: these are plain major-key tunes', () => {
    const major = new Set([0, 2, 4, 5, 7, 9, 11]);
    for (const song of SONGS) {
      for (const [semis] of song.phrases.flat()) {
        expect(major.has(((semis % 12) + 12) % 12), `${song.id}: ${semis}`).toBe(true);
      }
    }
  });

  it('gives every phrase its words, when a song has words', () => {
    for (const song of SONGS) {
      if (!song.lines) continue;
      expect(song.lines.length, song.id).toBe(song.phrases.length);
      song.phrases.forEach((phrase, i) => {
        // One written syllable for each note that starts a word or syllable.
        const sung = phrase.filter((n) => n[2] && n[2] !== '~').length;
        const written = (song.lines as string[])[i].match(/[aeiouyè]+/gi) ?? [];
        expect(sung, `${song.id} line ${i + 1}`).toBeGreaterThan(0);
        expect(written.length, `${song.id} line ${i + 1}`).toBeGreaterThanOrEqual(sung - 2);
      });
    }
  });

  it('starts with tunes a narrow voice can sing: the first two span a sixth at most', () => {
    for (const song of SONGS.slice(0, 2)) {
      const { low, high } = songSpan(song);
      expect(high - low, song.id).toBeLessThanOrEqual(9);
    }
  });

  it('no tune is wider than an octave and a second', () => {
    for (const song of SONGS) {
      const { low, high } = songSpan(song);
      expect(high - low, song.id).toBeLessThanOrEqual(14);
    }
  });

  it('knows its tunes: opening notes of each', () => {
    const opening = (id: string, n: number) => (SONGS.find((s) => s.id === id) as (typeof SONGS)[number]).phrases[0].slice(0, n).map((x) => x[0]);
    expect(opening('ode_to_joy', 8)).toEqual([4, 4, 5, 7, 7, 5, 4, 2]); // E E F G G F E D
    expect(opening('twinkle', 7)).toEqual([0, 0, 7, 7, 9, 9, 7]); // C C G G A A G
    expect(opening('frere_jacques', 4)).toEqual([0, 2, 4, 0]); // C D E C
    expect(opening('happy_birthday', 6)).toEqual([-5, -5, -3, -5, 0, -1]); // G G A G C B
    expect(opening('amazing_grace', 5)).toEqual([-5, 0, 4, 0, 4]); // D G B G B
    expect(opening('auld_lang_syne', 5)).toEqual([-5, 0, 0, 0, 4]); // C F F F A
  });
});

describe('fitting a tune to a voice', () => {
  const baritone = { low: 45, high: 62 }; // A2–D4
  const soprano = { low: 60, high: 79 }; // C4–G5

  it('puts every tune inside a voice with room for it', () => {
    for (const song of SONGS) {
      for (const voice of [baritone, soprano]) {
        expect(fitsVoice(song, voice), song.id).toBe(true);
        const key = fitKey(song, voice);
        const { low, high } = songSpan(song);
        // Centred: about as much room above as below.
        const above = voice.high - (key + high);
        const below = key + low - voice.low;
        expect(Math.abs(above - below), song.id).toBeLessThanOrEqual(1);
      }
    }
  });

  it('says so when a tune is wider than the voice', () => {
    const narrow = { low: 55, high: 62 };
    expect(fitsVoice(SONGS.find((s) => s.id === 'happy_birthday') as (typeof SONGS)[number], narrow)).toBe(false);
    expect(fitsVoice(SONGS.find((s) => s.id === 'ode_to_joy') as (typeof SONGS)[number], narrow)).toBe(true);
  });
});

describe('phraseNotes', () => {
  const twinkle = SONGS.find((s) => s.id === 'twinkle') as (typeof SONGS)[number];

  it('lays the notes end to end in time, in the key asked for', () => {
    const notes = phraseNotes(twinkle, 0, 55);
    const beat = 60_000 / twinkle.bpm;
    expect(notes.map((n) => n.midi)).toEqual([55, 55, 62, 62, 64, 64, 62]);
    expect(notes[0].startMs).toBe(0);
    notes.slice(1).forEach((n, i) => expect(n.startMs).toBeCloseTo(notes[i].endMs));
    expect(notes[6].endMs - notes[6].startMs).toBeCloseTo(2 * beat);
    expect(notes[0].word).toBe('Twin');
  });

  it('carries a word over a slur without repeating it', () => {
    const grace = SONGS.find((s) => s.id === 'amazing_grace') as (typeof SONGS)[number];
    const notes = phraseNotes(grace, 0, 55);
    expect(notes[2].word).toBe('zing');
    expect(notes[3].word).toBeNull();
  });

  it('names a line by its words, or by number for a tune on "la"', () => {
    expect(phraseLine(twinkle, 1)).toBe('how I wonder what you are');
    expect(phraseLine(SONGS[0], 1)).toBe('line 2');
  });
});
