// One record per question a learner meets: what played (as sent to the speakers, from
// src/lib/soundLog.ts), what was asked, what they answered, and a check that the sound
// matches the answer. Sent to PostHog (`question_trace`) for everyone and kept in Supabase
// (`question_traces`) for signed-in learners, so a person or a language model can read
// exactly what happened, e.g. "Key C major. Heard C3+E3+G3+C4, then B3. Asked 'Does the
// note rest or lean?'. Answered Stable: wrong."
//
// Pure: no audio, no network. The app builds traces in App.tsx.

import { noteToMidi } from './pitch';
import type { SoundEvent, SoundPhase } from './soundLog';

export interface TraceSound {
  phase: SoundPhase;
  /** Seconds after the first sound of this question (primer included). */
  t: number;
  notes: string[];
  /** Seconds, or null when held until released. */
  dur: number | null;
  instrument: string;
}

export interface QuestionTrace {
  v: 1;
  /** `${sessionId}:${index}` */
  id: string;
  session_id: string;
  /** ISO time the question was asked. */
  at: string;
  lesson: { id: string; name: string; type: string; course: string };
  /** lesson, review, mixed or custom practice. */
  mode: string;
  /** 1-based, within the session. */
  index: number;
  /** The key questions are asked in, when the lesson has one. */
  key: { tonic: string; scale: string } | null;
  step: { at: number; of: number; moved?: 'up' | 'down' } | null;
  asked: {
    prompt: string;
    options: string[];
    /** What was tested, as the lesson names it (e.g. 'perfect_4th', '7', 'major'). */
    item: string;
    /** The question's own root, for intervals and chords (may differ from the key's tonic). */
    root: string;
    correct: string;
    presentation?: string;
    direction?: string;
    /** For singing, tapping, staff and neck questions: what the learner had to produce or read. */
    detail?: Record<string, unknown>;
  };
  answer: {
    given: string | null; right: boolean | null; ms: number | null; replays: number; feedback?: string;
    /** Answered this long after the question's sound (or the last replay before it) finished; negative = before it finished. */
    after_sound_ms?: number | null;
  };
  heard: TraceSound[];
  settings: { instrument: string; speed: number; drone: boolean; notation: string };
  check: { checked: boolean; problems: string[] };
}

export interface MusicTables {
  intervals: Record<string, number>;
  triads: Record<string, number[]>;
  sevenths: Record<string, number[]>;
  major: readonly number[];
  minor: readonly number[];
  /** Smooth or Rough's intervals, in semitones. */
  consonance?: { smooth: readonly number[]; rough: readonly number[] };
}

const MAX_SOUNDS = 150;
const UNPITCHED = new Set(['click', 'drum', 'drum (accent)', 'chime']);

const round = (x: number) => Math.round(x * 100) / 100;

/**
 * How long after the sound finished the learner answered: the end of the last question or
 * replay sound that started before the answer, against the audio-clock time of the answer.
 * Negative when they answered while it was still playing.
 */
export function answerAfterSound(events: SoundEvent[], answeredAt: number | null): number | null {
  if (answeredAt === null) return null;
  const before = events.filter((e) => (e.phase === 'question' || e.phase === 'replay') && e.at <= answeredAt && e.instrument !== 'chime');
  if (!before.length) return null;
  const end = Math.max(...before.map((e) => e.at + (e.dur ?? 0)));
  return Math.round((answeredAt - end) * 1000);
}

export function traceSounds(events: SoundEvent[]): TraceSound[] {
  const sorted = [...events].sort((a, b) => a.at - b.at).slice(0, MAX_SOUNDS);
  const t0 = sorted.length ? sorted[0].at : 0;
  return sorted.map((e) => ({
    phase: e.phase,
    t: round(e.at - t0),
    notes: e.notes,
    dur: e.dur === null ? null : round(e.dur),
    instrument: e.instrument,
  }));
}

const PC_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function pc(note: string): number | null {
  try { return ((noteToMidi(note) % 12) + 12) % 12; } catch { return null; }
}
function midi(note: string): number | null {
  try { return noteToMidi(note); } catch { return null; }
}
const pcName = (n: number) => PC_NAMES[((n % 12) + 12) % 12];
const sameSet = (a: number[], b: number[]) => {
  const x = [...new Set(a)].sort((p, q) => p - q);
  const y = [...new Set(b)].sort((p, q) => p - q);
  return x.length === y.length && x.every((v, i) => v === y[i]);
};

function pitched(sounds: TraceSound[], phase: SoundPhase): TraceSound[] {
  return sounds.filter((s) => s.phase === phase && !UNPITCHED.has(s.instrument) && s.instrument !== 'drone' && s.notes.every((n) => midi(n) !== null));
}

/**
 * Does what was played match what was asked? Returns the problems found, in words. Covers
 * intervals, chords, notes in a key and the key primer; other question kinds aren't checked.
 */
export function checkTrace(t: QuestionTrace, m: MusicTables): { checked: boolean; problems: string[] } {
  const problems: string[] = [];
  let checked = false;
  const q = pitched(t.heard, 'question');
  const scale = t.key?.scale === 'natural_minor' ? m.minor : t.key?.scale === 'major' ? m.major : null;
  const tonicPc = t.key ? pc(`${t.key.tonic}4`) : null;

  // The primer should stay in the key.
  const primer = pitched(t.heard, 'primer');
  if (primer.length && scale && tonicPc !== null) {
    checked = true;
    // In a minor key the cadence's V chord raises the 7th (harmonic minor), as it should.
    const inKey = new Set([...scale, ...(scale === m.minor ? [11] : [])].map((s) => (tonicPc + s) % 12));
    const outside = [...new Set(primer.flatMap((s) => s.notes).filter((n) => !inKey.has(pc(n)!)))];
    if (outside.length) problems.push(`The primer played ${outside.join(', ')}, outside ${t.key!.tonic} ${t.key!.scale}.`);
  }

  // What played after a wrong answer (src/lib/feedbackSounds.ts) stays in the key too, in
  // lessons about the key: the notes and chords it compares are all of it.
  const after = pitched(t.heard, 'feedback');
  if (after.length && scale && tonicPc !== null && (t.lesson.type === 'scale_degree' || t.lesson.type === 'cadence')) {
    checked = true;
    const inKey = new Set([...scale, ...(scale === m.minor ? [11] : [])].map((s) => (tonicPc + s) % 12));
    const outside = [...new Set(after.flatMap((s) => s.notes).filter((n) => !inKey.has(pc(n)!)))];
    if (outside.length) problems.push(`After the answer it played ${outside.join(', ')}, outside ${t.key!.tonic} ${t.key!.scale}.`);
  }
  if (!q.length) return { checked, problems };

  // A tune to sing back must be in the key that was just set (the sing-a-tune lessons once
  // set a random key and then asked for a tune in C).
  if (t.asked.detail?.response === 'sing' && scale && tonicPc !== null && t.key) {
    checked = true;
    const inKey = new Set(scale.map((s) => (tonicPc + s) % 12));
    const outside = [...new Set(q.flatMap((s) => s.notes).filter((n) => !inKey.has(pc(n)!)))];
    if (outside.length) problems.push(`The tune to sing had ${outside.join(', ')}, outside ${t.key.tonic} ${t.key.scale.replace('_', ' ')}.`);
  }

  const type = t.lesson.type;
  const item = t.asked.item;
  const rootPc = t.asked.root ? pc(`${t.asked.root}4`) : null;

  if (type === 'interval' && m.intervals[item] !== undefined) {
    checked = true;
    const want = m.intervals[item];
    const notes = q.flatMap((s) => s.notes.map((n) => ({ n, at: s.t, midi: midi(n)! })));
    const distinct = [...new Set(notes.map((x) => x.midi))];
    if (distinct.length !== 2) {
      problems.push(`An interval question played ${distinct.length} different pitches (${[...new Set(notes.map((x) => x.n))].join(', ')}).`);
    } else {
      const span = Math.abs(distinct[0] - distinct[1]);
      if (span !== want) problems.push(`Asked ${item} (${want} semitones) but played ${notes.map((x) => x.n).filter((v, i, a) => a.indexOf(v) === i).join(' and ')}, ${span} apart.`);
      if (t.asked.presentation === 'melodic') {
        const first = notes[0].midi;
        const second = notes.find((x) => x.midi !== first)!.midi;
        const up = second > first;
        if (t.asked.direction && (t.asked.direction === 'ascending') !== up) problems.push(`Asked ${t.asked.direction} but the second note went ${up ? 'up' : 'down'}.`);
      }
      if (rootPc !== null && pc(notes[0].n) !== rootPc) problems.push(`The interval started on ${notes[0].n}, not on the question's root ${t.asked.root}.`);
    }
  } else if ((type === 'triad' && m.triads[item]) || (type === 'seventh_chord' && m.sevenths[item])) {
    checked = true;
    const formula = type === 'triad' ? m.triads[item] : m.sevenths[item];
    const chord = q.find((s) => s.notes.length >= formula.length) ?? q[0];
    const pcs = chord.notes.map((n) => pc(n)!);
    if (rootPc !== null && !sameSet(pcs, formula.map((f) => (rootPc + f) % 12))) {
      problems.push(`Asked ${t.asked.root} ${item} but played ${chord.notes.join('+')}.`);
    }
  } else if (type === 'acoustic' && m.consonance && (item === 'smooth' || item === 'rough')) {
    checked = true;
    const distinct = [...new Set(q.flatMap((s) => s.notes.map((n) => midi(n)!)))];
    if (distinct.length !== 2) {
      problems.push(`A smooth-or-rough question played ${distinct.length} different pitches (${[...new Set(q.flatMap((s) => s.notes))].join(', ')}).`);
    } else {
      const span = Math.abs(distinct[0] - distinct[1]);
      if (!m.consonance[item].includes(span)) problems.push(`Asked ${item} but played two notes ${span} semitones apart.`);
      // After a miss: the pair again, and a pair of the other kind on the same low note.
      const low = Math.min(...distinct);
      const sizes = new Set([0, ...m.consonance.smooth, ...m.consonance.rough]);
      const stray = [...new Set(after.flatMap((s) => s.notes).filter((n) => !sizes.has(midi(n)! - low)))];
      if (stray.length) problems.push(`After the answer it played ${stray.join(', ')}, not a smooth or rough step above ${q[0].notes[0]}.`);
    }
  } else if (type === 'scale_degree' && scale && tonicPc !== null && /^[1-7]$/.test(item)) {
    checked = true;
    const want = (tonicPc + scale[Number(item) - 1]) % 12;
    const singles = q.filter((s) => s.notes.length === 1);
    const target = singles[singles.length - 1];
    if (!target) problems.push('A note-in-the-key question played no single note.');
    else if (pc(target.notes[0]) !== want) problems.push(`Asked degree ${item} of ${t.key!.tonic} ${t.key!.scale} (${pcName(want)}) but the note was ${target.notes[0]}.`);
    // Everything the question played stays in the key: the chords before or under the note too.
    const inKey = new Set([...scale, ...(scale === m.minor ? [11] : [])].map((s) => (tonicPc + s) % 12));
    const outside = [...new Set(q.flatMap((s) => s.notes).filter((n) => !inKey.has(pc(n)!)))];
    if (outside.length) problems.push(`The question played ${outside.join(', ')}, outside ${t.key!.tonic} ${t.key!.scale}.`);
    const chord = q.find((s) => s.notes.length >= 3);
    if (chord) {
      const third = t.key!.scale === 'natural_minor' ? 3 : 4;
      const home = [0, third, 7].map((f) => (tonicPc + f) % 12);
      if (!sameSet(chord.notes.map((n) => pc(n)!), home)) problems.push(`The home chord was ${chord.notes.join('+')}, not ${t.key!.tonic} ${t.key!.scale === 'natural_minor' ? 'minor' : 'major'}.`);
    }
  }
  return { checked, problems };
}

/** "311Hz" → "D#4 (311 Hz)", so every pitch has a name. */
function named(n: string): string {
  const hz = /^(\d+(?:\.\d+)?)Hz$/.exec(n);
  if (!hz) return n;
  const m = Math.round(12 * Math.log2(Number(hz[1]) / 440) + 69);
  return `${PC_NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1} (${hz[1]} Hz)`;
}

function sounds(list: TraceSound[]): string {
  if (!list.length) return 'nothing';
  const t0 = list[0].t;
  const several = new Set(list.map((s) => s.instrument)).size > 1;
  return list
    .map((s) => {
      const what = s.notes.length ? s.notes.map(named).join('+') : s.instrument;
      const len = s.dur === null ? 'held' : `${s.dur} s`;
      return `${round(s.t - t0)} s ${what} (${len}${several ? `, ${s.instrument}` : ''})`;
    })
    .join('; ');
}

const DEGREE_NAMES: Record<string, string> = {
  '1': 'the tonic, home', '2': 'the 2nd (supertonic)', '3': 'the 3rd (mediant)', '4': 'the 4th (subdominant)',
  '5': 'the 5th (dominant)', '6': 'the 6th (submediant)', '7': 'the 7th (leading tone in major)',
};

/** What the question tested, in words: the note's place in the key, or the interval's size. */
function tested(t: QuestionTrace, m?: MusicTables): string | null {
  const item = t.asked.item;
  if (t.lesson.type === 'scale_degree' && t.key && /^[1-7]$/.test(item)) {
    const scale = t.key.scale === 'natural_minor' ? m?.minor : m?.major;
    const tonic = pc(`${t.key.tonic}4`);
    const name = scale && tonic !== null ? ` (${pcName(tonic + scale[Number(item) - 1])})` : '';
    return `degree ${item} of ${t.key.tonic} ${t.key.scale.replace('_', ' ')}${name}, ${DEGREE_NAMES[item]}`;
  }
  if (t.lesson.type === 'interval') {
    const semis = m?.intervals[item];
    return `${item.replace(/_/g, ' ')}${semis !== undefined ? ` (${semis} semitones)` : ''}${t.asked.root ? ` from ${t.asked.root}` : ''}${t.asked.direction && t.asked.presentation === 'melodic' ? `, ${t.asked.direction}` : ''}${t.asked.presentation ? `, ${t.asked.presentation}` : ''}`;
  }
  if ((t.lesson.type === 'triad' || t.lesson.type === 'seventh_chord') && t.asked.root) return `${t.asked.root} ${item.replace(/_/g, ' ')}`;
  const ac = t.asked.detail?.acoustic as { kind?: string; semis?: number } | undefined;
  if (ac?.kind === 'higher_lower' || ac?.kind === 'same_diff') return `second note ${ac.semis ?? 0} semitones from the first`;
  if (ac?.kind === 'consonance') return `two notes ${ac.semis} semitones apart, together`;
  if (ac?.kind === 'beating') return item === 'in_tune' ? 'two identical notes' : 'two notes slightly out of tune with each other';
  return null;
}

/** The trace as a paragraph a person or a language model can read on its own. */
export function renderTrace(t: QuestionTrace, m?: MusicTables): string {
  const lines: string[] = [];
  const moved = t.step?.moved === 'up' ? ', just moved up after three right in a row' : t.step?.moved === 'down' ? ', just moved back after two wrong in a row' : '';
  const step = t.step ? `, step ${t.step.at} of ${t.step.of}${moved}` : '';
  const when = t.at ? `[${t.at.slice(0, 16).replace('T', ' ')} UTC, session ${t.session_id}] ` : '';
  lines.push(`${when}${t.lesson.name} (${t.lesson.id}, ${t.lesson.course} course, ${t.mode}), question ${t.index}${step}.`);
  lines.push(t.key ? `Key: ${t.key.tonic} ${t.key.scale.replace('_', ' ')}.` : 'No key.');
  // The question's own sound: the primer, replays and feedback can be on other instruments.
  const instruments = [...new Set(t.heard.filter((s) => s.phase === 'question' && s.instrument !== 'chime').map((s) => s.instrument))];
  const byPhase = (p: SoundPhase) => t.heard.filter((s) => s.phase === p && s.instrument !== 'chime');
  const primer = byPhase('primer');
  if (primer.length) lines.push(`Before the question, to set the key: ${sounds(primer)}.`);
  lines.push(`The question played: ${sounds(byPhase('question'))}${instruments.length ? ` (on ${instruments.join(', ')})` : ''}.`);
  if (t.asked.detail && Object.keys(t.asked.detail).length) lines.push(`Details: ${JSON.stringify(t.asked.detail)}.`);
  const opts = t.asked.options.length ? ` Options: ${t.asked.options.join(', ')}.` : '';
  const what = tested(t, m);
  lines.push(`Asked: "${t.asked.prompt}"${opts} Right answer: ${t.asked.correct}${what ? ` (it was ${what})` : ''}.`);
  if (t.answer.given === null) lines.push('The learner left without answering.');
  else {
    const a = t.answer.after_sound_ms;
    const timing = a === null || a === undefined ? '' : a < 0 ? `, ${round(-a / 1000)} s before the sound finished` : `, ${round(a / 1000)} s after the sound ended`;
    lines.push(`Answered: ${t.answer.given}, ${t.answer.right ? 'right' : 'wrong'}${t.answer.ms !== null ? `, ${round(t.answer.ms / 1000)} s after the question appeared` : ''}${timing}.`);
  }
  if (t.answer.replays) lines.push(`Replayed ${t.answer.replays} time${t.answer.replays === 1 ? '' : 's'}: ${sounds(byPhase('replay'))}.`);
  const after = byPhase('feedback');
  if (t.answer.feedback) lines.push(`Shown after the answer: "${t.answer.feedback}"`);
  if (after.length) lines.push(`After answering, heard: ${sounds(after)}.`);
  else if (t.answer.right === false) lines.push('Nothing was played after the wrong answer.');
  lines.push(`Learner's settings: chosen instrument ${t.settings.instrument} (the app rotates instruments once a lesson is going well), speed ${t.settings.speed}x, drone setting ${t.settings.drone ? 'on' : 'off'}.`);
  if (t.check.problems.length) lines.push(`Music check found: ${t.check.problems.join(' ')}`);
  return lines.join(' ');
}
