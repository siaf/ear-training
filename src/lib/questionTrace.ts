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
  step: { at: number; of: number } | null;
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
  answer: { given: string | null; right: boolean | null; ms: number | null; replays: number };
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
}

const MAX_SOUNDS = 150;
const UNPITCHED = new Set(['click', 'drum', 'drum (accent)', 'chime']);

const round = (x: number) => Math.round(x * 100) / 100;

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
    const inKey = new Set(scale.map((s) => (tonicPc + s) % 12));
    const outside = [...new Set(primer.flatMap((s) => s.notes).filter((n) => !inKey.has(pc(n)!)))];
    if (outside.length) problems.push(`The primer played ${outside.join(', ')}, outside ${t.key!.tonic} ${t.key!.scale}.`);
  }
  if (!q.length) return { checked, problems };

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
  } else if (type === 'scale_degree' && scale && tonicPc !== null && /^[1-7]$/.test(item)) {
    checked = true;
    const want = (tonicPc + scale[Number(item) - 1]) % 12;
    const singles = q.filter((s) => s.notes.length === 1);
    const target = singles[singles.length - 1];
    if (!target) problems.push('A note-in-the-key question played no single note.');
    else if (pc(target.notes[0]) !== want) problems.push(`Asked degree ${item} of ${t.key!.tonic} ${t.key!.scale} (${pcName(want)}) but the note was ${target.notes[0]}.`);
    const chord = q.find((s) => s.notes.length >= 3);
    if (chord) {
      const third = t.key!.scale === 'natural_minor' ? 3 : 4;
      const home = [0, third, 7].map((f) => (tonicPc + f) % 12);
      if (!sameSet(chord.notes.map((n) => pc(n)!), home)) problems.push(`The home chord was ${chord.notes.join('+')}, not ${t.key!.tonic} ${t.key!.scale === 'natural_minor' ? 'minor' : 'major'}.`);
    }
  }
  return { checked, problems };
}

function sounds(list: TraceSound[]): string {
  if (!list.length) return 'nothing';
  const t0 = list[0].t;
  return list
    .map((s) => {
      const what = s.notes.length ? s.notes.join('+') : s.instrument;
      const len = s.dur === null ? 'held' : `${s.dur} s`;
      return `${round(s.t - t0)} s ${what} (${len})`;
    })
    .join('; ');
}

/** The trace as a paragraph a person or a language model can read on its own. */
export function renderTrace(t: QuestionTrace): string {
  const lines: string[] = [];
  const step = t.step ? `, step ${t.step.at} of ${t.step.of}` : '';
  lines.push(`${t.lesson.name} (${t.lesson.id}, ${t.lesson.course} course, ${t.mode}), question ${t.index}${step}.`);
  lines.push(t.key ? `Key: ${t.key.tonic} ${t.key.scale.replace('_', ' ')}.` : 'No key.');
  const instruments = [...new Set(t.heard.filter((s) => s.instrument !== 'chime').map((s) => s.instrument))];
  const byPhase = (p: SoundPhase) => t.heard.filter((s) => s.phase === p && s.instrument !== 'chime');
  const primer = byPhase('primer');
  if (primer.length) lines.push(`Before the question, to set the key: ${sounds(primer)}.`);
  lines.push(`The question played: ${sounds(byPhase('question'))}${instruments.length ? ` (on ${instruments.join(', ')})` : ''}.`);
  if (t.asked.detail && Object.keys(t.asked.detail).length) lines.push(`Details: ${JSON.stringify(t.asked.detail)}.`);
  const opts = t.asked.options.length ? ` Options: ${t.asked.options.join(', ')}.` : '';
  lines.push(`Asked: "${t.asked.prompt}"${opts} Right answer: ${t.asked.correct}.`);
  if (t.answer.given === null) lines.push('The learner left without answering.');
  else lines.push(`Answered: ${t.answer.given}, ${t.answer.right ? 'right' : 'wrong'}${t.answer.ms !== null ? `, after ${round(t.answer.ms / 1000)} s` : ''}.`);
  if (t.answer.replays) lines.push(`Replayed ${t.answer.replays} time${t.answer.replays === 1 ? '' : 's'}: ${sounds(byPhase('replay'))}.`);
  const after = byPhase('feedback');
  if (after.length) lines.push(`After answering, heard: ${sounds(after)}.`);
  lines.push(`Settings: ${t.settings.instrument}, speed ${t.settings.speed}x, drone ${t.settings.drone ? 'on' : 'off'}.`);
  if (t.check.problems.length) lines.push(`Music check found: ${t.check.problems.join(' ')}`);
  return lines.join(' ');
}
