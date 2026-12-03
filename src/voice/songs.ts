// The songbook: tunes everyone knows, old enough to be free to use, written as steps from
// the key note so each can be moved to wherever a learner's voice sits.
//
// A note is [semitones from the key note, beats, word]. "~" carries the word before it onto
// another note. Tunes with no fixed English words are sung on "la".
//
// Every tune here is in the public domain (the newest, "Happy Birthday to You", since 2016
// in the US and 2017 in the EU). Check that before adding one.

export type SongNote = [semitones: number, beats: number, word?: string];

export interface Song {
  id: string;
  title: string;
  /** One line on why it's in the book: what it asks of a voice. */
  about: string;
  bpm: number;
  phrases: SongNote[][];
  /** Each phrase's words as a line of text. Left out for tunes sung on "la". */
  lines?: string[];
}

export const SONGS: Song[] = [
  {
    id: 'ode_to_joy',
    title: 'Ode to Joy',
    about: 'Five notes, all next-door steps. The gentlest tune there is.',
    bpm: 84,
    phrases: [
      [[4, 1, 'la'], [4, 1, 'la'], [5, 1, 'la'], [7, 1, 'la'], [7, 1, 'la'], [5, 1, 'la'], [4, 1, 'la'], [2, 1, 'la']],
      [[0, 1, 'la'], [0, 1, 'la'], [2, 1, 'la'], [4, 1, 'la'], [4, 1.5, 'la'], [2, 0.5, 'la'], [2, 2, 'la']],
      [[4, 1, 'la'], [4, 1, 'la'], [5, 1, 'la'], [7, 1, 'la'], [7, 1, 'la'], [5, 1, 'la'], [4, 1, 'la'], [2, 1, 'la']],
      [[0, 1, 'la'], [0, 1, 'la'], [2, 1, 'la'], [4, 1, 'la'], [2, 1.5, 'la'], [0, 0.5, 'la'], [0, 2, 'la']],
    ],
  },
  {
    id: 'twinkle',
    title: 'Twinkle, Twinkle, Little Star',
    about: 'One jump of a fifth at the start, then steps all the way home.',
    bpm: 84,
    phrases: [
      [[0, 1, 'Twin'], [0, 1, 'kle'], [7, 1, 'twin'], [7, 1, 'kle'], [9, 1, 'lit'], [9, 1, 'tle'], [7, 2, 'star']],
      [[5, 1, 'how'], [5, 1, 'I'], [4, 1, 'won'], [4, 1, 'der'], [2, 1, 'what'], [2, 1, 'you'], [0, 2, 'are']],
      [[7, 1, 'Up'], [7, 1, 'a'], [5, 1, 'bove'], [5, 1, 'the'], [4, 1, 'world'], [4, 1, 'so'], [2, 2, 'high']],
      [[7, 1, 'like'], [7, 1, 'a'], [5, 1, 'dia'], [5, 1, 'mond'], [4, 1, 'in'], [4, 1, 'the'], [2, 2, 'sky']],
      [[0, 1, 'Twin'], [0, 1, 'kle'], [7, 1, 'twin'], [7, 1, 'kle'], [9, 1, 'lit'], [9, 1, 'tle'], [7, 2, 'star']],
      [[5, 1, 'how'], [5, 1, 'I'], [4, 1, 'won'], [4, 1, 'der'], [2, 1, 'what'], [2, 1, 'you'], [0, 2, 'are']],
    ],
    lines: [
      'Twinkle, twinkle, little star',
      'how I wonder what you are',
      'Up above the world so high',
      'like a diamond in the sky',
      'Twinkle, twinkle, little star',
      'how I wonder what you are',
    ],
  },
  {
    id: 'amazing_grace',
    title: 'Amazing Grace',
    about: 'An octave from bottom to top, built from just five notes. Long notes to hold steady.',
    bpm: 72,
    phrases: [
      [[-5, 1, 'A'], [0, 2, 'ma'], [4, 0.5, 'zing'], [0, 0.5, '~'], [4, 2, 'grace'], [2, 1, 'how'], [0, 2, 'sweet'], [-3, 1, 'the'], [-5, 2, 'sound']],
      [[-5, 1, 'that'], [0, 2, 'saved'], [4, 0.5, 'a'], [0, 0.5, '~'], [4, 2, 'wretch'], [2, 1, 'like'], [7, 4, 'me']],
      [[4, 1, 'I'], [7, 1.5, 'once'], [4, 0.5, '~'], [7, 0.5, 'was'], [4, 0.5, '~'], [0, 2, 'lost'], [-5, 1, 'but'], [-3, 1.5, 'now'], [0, 0.5, '~'], [0, 0.5, 'am'], [-3, 0.5, '~'], [-5, 2, 'found']],
      [[-5, 1, 'was'], [0, 2, 'blind'], [4, 0.5, 'but'], [0, 0.5, '~'], [4, 2, 'now'], [2, 1, 'I'], [0, 3, 'see']],
    ],
    lines: [
      'Amazing grace, how sweet the sound',
      'that saved a wretch like me',
      'I once was lost, but now am found',
      'was blind, but now I see',
    ],
  },
  {
    id: 'frere_jacques',
    title: 'Are You Sleeping? (Frère Jacques)',
    about: 'Short repeating lines, and a drop below the key note at the end.',
    bpm: 92,
    phrases: [
      [[0, 1, 'Are'], [2, 1, 'you'], [4, 1, 'sleep'], [0, 1, 'ing'], [0, 1, 'are'], [2, 1, 'you'], [4, 1, 'sleep'], [0, 1, 'ing']],
      [[4, 1, 'Bro'], [5, 1, 'ther'], [7, 2, 'John'], [4, 1, 'bro'], [5, 1, 'ther'], [7, 2, 'John']],
      [[7, 0.5, 'Morn'], [9, 0.5, 'ing'], [7, 0.5, 'bells'], [5, 0.5, 'are'], [4, 1, 'ring'], [0, 1, 'ing'], [7, 0.5, 'morn'], [9, 0.5, 'ing'], [7, 0.5, 'bells'], [5, 0.5, 'are'], [4, 1, 'ring'], [0, 1, 'ing']],
      [[0, 1, 'Ding'], [-5, 1, 'dang'], [0, 2, 'dong'], [0, 1, 'ding'], [-5, 1, 'dang'], [0, 2, 'dong']],
    ],
    lines: [
      'Are you sleeping, are you sleeping',
      'Brother John, Brother John',
      'Morning bells are ringing, morning bells are ringing',
      'Ding, dang, dong. Ding, dang, dong',
    ],
  },
  {
    id: 'auld_lang_syne',
    title: 'Auld Lang Syne',
    about: 'Wider than an octave, with a climb to the top in the middle.',
    bpm: 80,
    phrases: [
      [[-5, 1, 'Should'], [0, 1.5, 'auld'], [0, 0.5, 'ac'], [0, 1, 'quain'], [4, 1, 'tance'], [2, 1.5, 'be'], [0, 0.5, 'for'], [2, 1, 'got']],
      [[4, 1, 'and'], [0, 1.5, 'ne'], [0, 0.5, 'ver'], [4, 1, 'brought'], [7, 1, 'to'], [9, 3, 'mind']],
      [[9, 1, 'Should'], [7, 1.5, 'auld'], [4, 0.5, 'ac'], [4, 1, 'quain'], [0, 1, 'tance'], [2, 1.5, 'be'], [0, 0.5, 'for'], [2, 1, 'got']],
      [[4, 1, 'and'], [0, 1.5, 'days'], [-3, 0.5, 'of'], [-3, 1, 'auld'], [-5, 1, 'lang'], [0, 3, 'syne']],
    ],
    lines: [
      'Should auld acquaintance be forgot',
      'and never brought to mind',
      'Should auld acquaintance be forgot',
      'and days of auld lang syne',
    ],
  },
  {
    id: 'happy_birthday',
    title: 'Happy Birthday to You',
    about: 'The one everybody has to sing. Its third line jumps a whole octave.',
    bpm: 84,
    phrases: [
      [[-5, 0.75, 'Hap'], [-5, 0.25, 'py'], [-3, 1, 'birth'], [-5, 1, 'day'], [0, 1, 'to'], [-1, 2, 'you']],
      [[-5, 0.75, 'Hap'], [-5, 0.25, 'py'], [-3, 1, 'birth'], [-5, 1, 'day'], [2, 1, 'to'], [0, 2, 'you']],
      [[-5, 0.75, 'Hap'], [-5, 0.25, 'py'], [7, 1, 'birth'], [4, 1, 'day'], [0, 1, 'dear'], [-1, 1, 'Fa'], [-3, 1, 'ble']],
      [[5, 0.75, 'Hap'], [5, 0.25, 'py'], [4, 1, 'birth'], [0, 1, 'day'], [2, 1, 'to'], [0, 2, 'you']],
    ],
    lines: ['Happy birthday to you', 'Happy birthday to you', 'Happy birthday, dear Fable', 'Happy birthday to you'],
  },
];

export function getSong(id: string): Song | undefined {
  return SONGS.find((s) => s.id === id);
}

/** A tune's lowest and highest notes, in semitones from its key note. */
export function songSpan(song: Song): { low: number; high: number } {
  const all = song.phrases.flat().map((n) => n[0]);
  return { low: Math.min(...all), high: Math.max(...all) };
}

/**
 * The key note (MIDI) that puts a tune in the middle of a voice. If the tune is wider than
 * the voice, it's centred, so the stretch is shared between top and bottom.
 */
export function fitKey(song: Song, range: { low: number; high: number }): number {
  const span = songSpan(song);
  const voiceMid = (range.low + range.high) / 2;
  const songMid = (span.low + span.high) / 2;
  return Math.round(voiceMid - songMid);
}

/** Whether every note of the tune lands inside the voice once it's in its best key. */
export function fitsVoice(song: Song, range: { low: number; high: number }): boolean {
  const span = songSpan(song);
  const key = fitKey(song, range);
  return key + span.low >= range.low && key + span.high <= range.high;
}

export interface TimedNote {
  midi: number;
  startMs: number;
  endMs: number;
  word: string | null;
}

/** One phrase as notes in time, in the given key, starting at 0. */
export function phraseNotes(song: Song, phrase: number, keyMidi: number): TimedNote[] {
  const beat = 60_000 / song.bpm;
  let at = 0;
  return song.phrases[phrase].map(([semis, beats, word]) => {
    const note = { midi: keyMidi + semis, startMs: at, endMs: at + beats * beat, word: word && word !== '~' ? word : null };
    at += beats * beat;
    return note;
  });
}

/** A phrase's words as a line of text, or "line 2" for a tune sung on "la". */
export function phraseLine(song: Song, phrase: number): string {
  return song.lines?.[phrase] ?? `line ${phrase + 1}`;
}
