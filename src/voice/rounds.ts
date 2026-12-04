// The studio's exercises. Each is a "round": something to sing, a way of knowing when it's
// over, and what to say about it afterwards. Pure: a round is fed the pitch line frame by
// frame and answers with what the screen should show, so all of it is unit-tested.
//
//   echo     hear a note, sing it back, hold it in the band (the line is visible)
//   blind    the same with no line; then say whether you were below, on or above
//   landing  judged on the first instant of the note: no sliding into it
//   steady   hold one note in the band for several seconds
//   slide    follow a moving line with one long sound (a siren)
//   steps    two or three notes, each waited for: one jump practised on its own
//   phrase   a line of a song, sung in time with a moving bar

import { describeCents } from '../lib/singCoach';
import type { Measure } from './profile';
import { getSong, phraseLine, phraseNotes, type TimedNote } from './songs';
import {
  analyzeHold,
  analyzeNotes,
  createCentre,
  firstVoiceAt,
  nearTo,
  followShare,
  voicedMs,
  type NoteResult,
  type TracePoint,
} from './trace';

export type RoundSpec =
  | { kind: 'echo'; target: number; lane: number; /** A second go after a miss: wider band, coaching to slide. */ assist?: boolean }
  | { kind: 'blind'; target: number; lane: number }
  | { kind: 'landing'; target: number; lane: number }
  | { kind: 'steady'; target: number; lane: number; holdMs: number }
  | { kind: 'slide'; low: number; high: number; home: number; shape: SlideShape }
  | { kind: 'steps'; notes: number[]; lane: number; /** Why this jump is being practised, if it came from a song. */ from?: string }
  | { kind: 'phrase'; songId: string; phrase: number; key: number; lane: number; /** A second go, after practising the jump that slipped. */ again?: boolean };

export type RoundKind = RoundSpec['kind'];
export type SlideShape = 'hill' | 'valley' | 'wave';
export type Guess = 'below' | 'on' | 'above';

export interface StageTarget {
  midi: number;
  /** For a sloping piece of a slide: the pitch at its end. */
  toMidi?: number;
  /** ±Infinity for a band that spans the whole stage. */
  startMs: number;
  endMs: number;
  /** Half the band's height, in cents. */
  lane: number;
  label?: string | null;
  state: 'todo' | 'now' | 'hit' | 'miss';
}

export interface RunView {
  targets: StageTarget[];
  /** 0–1: how much of the round is done. */
  progress: number;
  /** A line of live coaching, or null. */
  hint: string | null;
  /** False while the learner must sing without seeing their line. */
  showTrace: boolean;
  /** The note in play, for octave-folding the drawn line; null draws the voice where it is. */
  foldTo: number | null;
  done: boolean;
}

export interface RoundResult {
  kind: RoundKind;
  heard: boolean;
  passed: boolean;
  /** 0–1, for the session's tally. */
  score: number;
  headline: string;
  detail: string | null;
  measures: Partial<Record<Measure, number>>;
  /** Cents from the note once settled (single-note rounds). */
  cents: number | null;
  /** blind: where they really were. */
  truth?: Guess;
  /** phrase and steps: each note's result. */
  notes?: NoteResult[];
  /** phrase: the note that most needs work, as an index, when there is one. */
  trouble?: number | null;
}

export interface Run {
  spec: RoundSpec;
  /** Timed rounds: how long the singing lasts. Null when the round waits for the singer. */
  totalMs: number | null;
  push(p: TracePoint): void;
  view(nowMs: number): RunView;
  /** `guess` is the learner's own judgement, for blind rounds. */
  finish(nowMs: number, guess?: Guess): RoundResult;
  points(): TracePoint[];
}

export const ROUND_TITLES: Record<RoundKind, string> = {
  echo: 'Echo',
  blind: 'Eyes closed',
  landing: 'Clean start',
  steady: 'Hold steady',
  slide: 'Siren',
  steps: 'One jump',
  phrase: 'Song line',
};

/** What to do, said before the round. */
export function roundAsk(spec: RoundSpec): string {
  switch (spec.kind) {
    case 'echo':
      return spec.assist
        ? 'Same note again. Start anywhere, then slide slowly until your line reaches the band.'
        : 'Listen, then sing the note back and hold your line inside the band.';
    case 'blind': return 'Listen, then sing it back. No line this time: listen to yourself, then tell us where you were.';
    case 'landing': return 'Listen, hear the note in your head, then come in right on it. Only your first instant counts.';
    case 'steady': return `Sing the note and keep your line inside the band for ${Math.round(spec.holdMs / 1000)} seconds.`;
    case 'slide': return 'One long “oo”, like a siren. Keep your dot on the line as it moves.';
    case 'steps': return spec.from
      ? `The jump that slipped in “${spec.from}”. Sing each note; the band waits for you.`
      : 'Sing each note in turn. The band waits for you.';
    case 'phrase': return 'Listen to the line, then sing it as the bar moves across the notes.';
  }
}

const INTERVALS = [
  'the same note', 'a half step', 'a whole step', 'a minor third', 'a major third', 'a fourth', 'a tritone',
  'a fifth', 'a minor sixth', 'a major sixth', 'a minor seventh', 'a major seventh', 'an octave',
];

/** "a fourth up", "a whole step down", for telling a learner what a jump is. */
export function intervalWords(from: number, to: number): string {
  const d = Math.round(to - from);
  if (d === 0) return INTERVALS[0];
  const size = Math.abs(d);
  const name = size <= 12 ? INTERVALS[size] : `${size} half steps`;
  return `${name} ${d > 0 ? 'up' : 'down'}`;
}

const HOLD_MS = 900;
/**
 * Once inside the band, a voice may drift this much past its edge (as a share of the band)
 * before the hold starts again: a note that touches the line isn't a note lost.
 */
const STAY_SLACK = 1.25;
/** A dropout this short doesn't break a hold: detectors lose a voice for a frame or two. */
const DROPOUT_MS = 120;
const GIVE_UP_MS = 16_000;
const SILENT_GIVE_UP_MS = 12_000;

const cap = (cents: number, max = 300) => Math.min(max, Math.abs(cents));
const flatSharp = (cents: number) => `${Math.abs(Math.round(cents))}¢ ${cents > 0 ? 'sharp' : 'flat'}`;
const upDown = (cents: number) => (cents > 0 ? 'down' : 'up');

function liveHint(points: TracePoint[], target: number, lane: number): string | null {
  const last = points[points.length - 1];
  if (!last || last.midi === null) return null;
  const cents = (nearTo(last.midi, target) - target) * 100;
  if (Math.abs(cents) <= lane) return 'in tune — hold it';
  return `${describeCents(cents)} — slide ${upDown(cents)}`;
}

const NOT_HEARD = { headline: 'We didn’t hear you', detail: 'Sing a little louder or closer to the microphone, on an easy “ah” or “oo”.' };

function laneTarget(midi: number, lane: number, state: StageTarget['state'] = 'now'): StageTarget {
  return { midi, startMs: -Infinity, endMs: Infinity, lane, state };
}

/** Shared by the rounds that wait for one sung note. */
function holdBase(points: TracePoint[]) {
  return {
    push: (p: TracePoint) => { points.push(p); },
    points: () => points,
    sungMs: () => voicedMs(points),
    silentTooLong: (now: number) => firstVoiceAt(points) === null && now > SILENT_GIVE_UP_MS,
  };
}

function echoRun(spec: Extract<RoundSpec, { kind: 'echo' }>): Run {
  const points: TracePoint[] = [];
  const base = holdBase(points);
  let holdStart: number | null = null;
  let lastIn = -Infinity;
  let held = 0;
  let matched = false;
  // Judged on the middle of the voice, so vibrato swinging past the band's edge still holds.
  const centre = createCentre();
  return {
    spec,
    totalMs: null,
    points: base.points,
    push(p) {
      points.push(p);
      const mid = centre.push(p.midi === null ? null : nearTo(p.midi, spec.target), p.t);
      if (matched) return;
      const off = mid === null ? null : Math.abs(mid - spec.target) * 100;
      const inLane = off !== null && off <= (holdStart === null ? spec.lane : spec.lane * STAY_SLACK);
      if (inLane) {
        if (holdStart === null) holdStart = p.t;
        lastIn = p.t;
        held = p.t - holdStart;
        if (held >= HOLD_MS) matched = true;
      } else if (p.midi !== null || p.t - lastIn > DROPOUT_MS) {
        holdStart = null;
        held = 0;
      }
    },
    view(now) {
      return {
        targets: [laneTarget(spec.target, spec.lane, matched ? 'hit' : 'now')],
        progress: Math.min(1, held / HOLD_MS),
        hint: liveHint(points, spec.target, spec.lane),
        showTrace: true,
        foldTo: spec.target,
        done: matched || now > GIVE_UP_MS || base.silentTooLong(now),
      };
    },
    finish() {
      const h = analyzeHold(points, spec.target, spec.lane);
      const heard = h.settledCents !== null;
      const result: RoundResult = {
        kind: 'echo', heard, passed: matched, score: matched ? 1 : 0, headline: '', detail: null,
        measures: {}, cents: h.settledCents,
      };
      if (!heard) return { ...result, ...NOT_HEARD };
      const settled = h.settledCents as number;
      result.measures.accuracy = cap(settled);
      if (Math.abs(settled) <= 150) result.measures.bias = settled;
      if (h.onsetCents !== null) result.measures.onset = cap(h.onsetCents);
      if (matched && h.lockMs !== null) result.measures.lock = h.lockMs;
      if (matched) {
        result.headline = Math.abs(settled) < 10 ? 'In tune — right on the note' : `In tune — ${flatSharp(settled)}`;
        const scooped = h.onsetCents !== null && Math.abs(h.onsetCents) > spec.lane && (h.lockMs ?? 0) > 300;
        result.detail = scooped
          ? `You came in ${describeCents(h.onsetCents as number)} and slid ${upDown(h.onsetCents as number)} to it in ${((h.lockMs as number) / 1000).toFixed(1)} s. Finding it is the skill; starting on it comes next.`
          : 'Straight onto the note.';
      } else if (Math.abs(settled) >= 150) {
        result.headline = `You were ${describeCents(settled)}`;
        result.detail = `Slide ${upDown(settled)} slowly, like a siren, and stop when your line reaches the band.`;
      } else {
        result.headline = `Close — ${describeCents(settled)}`;
        result.detail = `Nudge ${upDown(settled)} a little, then hold still.`;
      }
      return result;
    },
  };
}

const BLIND_SING_MS = 1500;

function blindRun(spec: Extract<RoundSpec, { kind: 'blind' }>): Run {
  const points: TracePoint[] = [];
  const base = holdBase(points);
  return {
    spec,
    totalMs: null,
    points: base.points,
    push: base.push,
    view(now) {
      const sung = base.sungMs();
      return {
        targets: [],
        progress: Math.min(1, sung / BLIND_SING_MS),
        hint: sung > 0 ? 'listening…' : null,
        showTrace: false,
        foldTo: spec.target,
        done: sung >= BLIND_SING_MS || now > GIVE_UP_MS || base.silentTooLong(now),
      };
    },
    finish(_now, guess) {
      const h = analyzeHold(points, spec.target, spec.lane);
      const heard = h.settledCents !== null;
      const result: RoundResult = {
        kind: 'blind', heard, passed: false, score: 0, headline: '', detail: null, measures: {}, cents: h.settledCents,
      };
      if (!heard) return { ...result, ...NOT_HEARD };
      const settled = h.settledCents as number;
      const truth: Guess = settled > spec.lane ? 'above' : settled < -spec.lane ? 'below' : 'on';
      result.truth = truth;
      result.measures.accuracy = cap(settled);
      if (Math.abs(settled) <= 150) result.measures.bias = settled;
      const where = truth === 'on'
        ? (Math.abs(settled) < 10 ? 'right on the note' : `on the note (${flatSharp(settled)})`)
        : describeCents(settled);
      result.headline = `You were ${where}`;
      if (guess) {
        const right = guess === truth;
        result.measures.self = right ? 1 : 0;
        result.passed = right;
        result.score = right ? 1 : 0;
        const said = guess === 'on' ? 'on it' : guess;
        result.detail = right
          ? `You said “${said}”, and you were. Hearing where you are is what lets you fix a note with no screen.`
          : `You said “${said}”. Listen back in your head: the note sat ${truth === 'on' ? 'right in the band' : `${truth} it`}.`;
      }
      return result;
    },
  };
}

const LANDING_SING_MS = 1000;

function landingRun(spec: Extract<RoundSpec, { kind: 'landing' }>): Run {
  const points: TracePoint[] = [];
  const base = holdBase(points);
  return {
    spec,
    totalMs: null,
    points: base.points,
    push: base.push,
    view(now) {
      const sung = base.sungMs();
      return {
        targets: [laneTarget(spec.target, spec.lane)],
        progress: Math.min(1, sung / LANDING_SING_MS),
        hint: null,
        showTrace: true,
        foldTo: spec.target,
        done: sung >= LANDING_SING_MS || now > GIVE_UP_MS || base.silentTooLong(now),
      };
    },
    finish() {
      const h = analyzeHold(points, spec.target, spec.lane);
      const heard = h.onsetCents !== null && h.settledCents !== null;
      const result: RoundResult = {
        kind: 'landing', heard, passed: false, score: 0, headline: '', detail: null, measures: {}, cents: h.settledCents,
      };
      if (!heard) return { ...result, ...NOT_HEARD };
      const onset = h.onsetCents as number;
      const settled = h.settledCents as number;
      const landed = Math.abs(onset) <= spec.lane;
      result.passed = landed;
      result.score = landed ? 1 : 0;
      result.measures.onset = cap(onset);
      result.measures.accuracy = cap(settled);
      if (Math.abs(settled) <= 150) result.measures.bias = settled;
      if (landed) {
        result.headline = Math.abs(onset) < 10 ? 'Clean start — right on it' : `Clean start — ${flatSharp(onset)} at first sound`;
        result.detail = 'You had the note before you made a sound.';
      } else {
        result.headline = `You came in ${describeCents(onset)}`;
        result.detail = Math.abs(settled) <= spec.lane
          ? `Then you slid ${upDown(onset)} to it. Before the next one, sing it silently first, then start.`
          : 'Before the next one, hear the note in your head, sing it silently, then start.';
      }
      return result;
    },
  };
}

function steadyRun(spec: Extract<RoundSpec, { kind: 'steady' }>): Run {
  const points: TracePoint[] = [];
  const base = holdBase(points);
  let lastVoiced = -Infinity;
  return {
    spec,
    totalMs: null,
    points: base.points,
    push(p) {
      points.push(p);
      if (p.midi !== null) lastVoiced = p.t;
    },
    view(now) {
      const sung = base.sungMs();
      // Out of breath: they sang for a while, then stopped.
      const stopped = sung >= 1500 && now - lastVoiced > 900;
      return {
        targets: [laneTarget(spec.target, spec.lane)],
        progress: Math.min(1, sung / spec.holdMs),
        hint: liveHint(points, spec.target, spec.lane),
        showTrace: true,
        foldTo: spec.target,
        done: sung >= spec.holdMs || stopped || now > GIVE_UP_MS + spec.holdMs || base.silentTooLong(now),
      };
    },
    finish() {
      const h = analyzeHold(points, spec.target, spec.lane);
      const heard = h.settledCents !== null;
      const result: RoundResult = {
        kind: 'steady', heard, passed: false, score: 0, headline: '', detail: null, measures: {}, cents: h.settledCents,
      };
      if (!heard) return { ...result, ...NOT_HEARD };
      const share = h.inLaneShare;
      const longEnough = h.voicedMs >= spec.holdMs * 0.7;
      result.passed = share >= 0.8 && longEnough;
      result.score = longEnough ? share : share * (h.voicedMs / spec.holdMs);
      result.measures.accuracy = cap(h.settledCents as number);
      if (h.wobbleCents !== null) result.measures.wobble = Math.min(100, h.wobbleCents);
      if (h.driftCentsPerSec !== null) result.measures.drift = Math.min(100, Math.abs(h.driftCentsPerSec));
      const pct = `${Math.round(share * 100)}% of the time in the band`;
      result.headline = !longEnough ? 'That one stopped early' : result.passed ? `Steady — ${pct}` : `It moved about — ${pct}`;
      const drift = h.driftCentsPerSec;
      const total = drift === null ? 0 : Math.round(Math.abs(drift) * (h.voicedMs / 1000));
      if (!longEnough) {
        result.detail = 'Take an easy breath first, and sing more quietly: the note lasts longer.';
      } else if (drift !== null && drift < -6 && total >= 15) {
        result.detail = `You sank about ${total}¢ by the end. That’s the breath running low: keep the air moving right to the last second.`;
      } else if (drift !== null && drift > 6 && total >= 15) {
        result.detail = `You crept up about ${total}¢. That’s usually pushing: let the note be easier and quieter.`;
      } else if (h.wobbleCents !== null && h.wobbleCents > 22) {
        result.detail = `The note shook by about ±${Math.round(h.wobbleCents)}¢. A softer, easier volume usually settles it.`;
      } else if (h.wobbleCents !== null) {
        result.detail = `It hardly moved: ±${Math.round(h.wobbleCents)}¢.`;
      }
      return result;
    },
  };
}

/** How far the voice may be from a slide's line and still be on it, in semitones. */
export const SLIDE_BAND = 1.5;
const SLIDE_LEAD_MS = 1800;

/** A slide's line as corner points; the line eases between them. */
export function slideKeys(spec: Extract<RoundSpec, { kind: 'slide' }>): Array<{ t: number; midi: number }> {
  const { low, high, home } = spec;
  const stops = spec.shape === 'hill'
    ? [home, high, home, low, home]
    : spec.shape === 'valley'
    ? [home, low, home, high, home]
    : [home, high, low, high, home];
  const keys = [{ t: 0, midi: stops[0] }, { t: SLIDE_LEAD_MS, midi: stops[0] }];
  let t = SLIDE_LEAD_MS;
  for (let i = 1; i < stops.length; i++) {
    // About four semitones a second, and never a rush over a short distance.
    t += Math.max(1400, Math.abs(stops[i] - stops[i - 1]) * 260);
    keys.push({ t, midi: stops[i] });
  }
  keys.push({ t: t + 600, midi: stops[stops.length - 1] });
  return keys;
}

export function curveAt(keys: Array<{ t: number; midi: number }>, t: number): number | null {
  if (t < keys[0].t || t > keys[keys.length - 1].t) return null;
  for (let i = 1; i < keys.length; i++) {
    if (t > keys[i].t) continue;
    const a = keys[i - 1];
    const b = keys[i];
    const x = b.t === a.t ? 1 : (t - a.t) / (b.t - a.t);
    return a.midi + (b.midi - a.midi) * (0.5 - 0.5 * Math.cos(Math.PI * x));
  }
  return keys[keys.length - 1].midi;
}

function slideRun(spec: Extract<RoundSpec, { kind: 'slide' }>): Run {
  const points: TracePoint[] = [];
  const keys = slideKeys(spec);
  const total = keys[keys.length - 1].t;
  const curve = (t: number) => curveAt(keys, t);
  const PIECE_MS = 100;
  const targets: StageTarget[] = [];
  for (let t = 0; t < total; t += PIECE_MS) {
    const end = Math.min(total, t + PIECE_MS);
    targets.push({ midi: curve(t) as number, toMidi: curve(end) as number, startMs: t, endMs: end, lane: SLIDE_BAND * 100, state: 'todo' });
  }
  return {
    spec,
    totalMs: total,
    points: () => points,
    push: (p) => { points.push(p); },
    view(now) {
      const want = curve(now);
      const last = points[points.length - 1];
      let hint: string | null = null;
      if (want !== null && last && last.midi !== null && Math.abs(last.midi - want) > SLIDE_BAND) {
        hint = last.midi > want ? 'come down to the line' : 'come up to the line';
      }
      return { targets, progress: Math.min(1, now / total), hint, showTrace: true, foldTo: null, done: now >= total };
    },
    finish() {
      const share = followShare(points, curve, SLIDE_BAND);
      const heard = voicedMs(points) > 400;
      const result: RoundResult = {
        kind: 'slide', heard, passed: share >= 0.6, score: share, headline: '', detail: null, measures: {}, cents: null,
      };
      if (!heard) return { ...result, ...NOT_HEARD };
      result.measures.follow = share;
      result.headline = `You rode ${Math.round(share * 100)}% of the line`;
      // Where it got away: the top third of the line, or the bottom third.
      const top = spec.high - (spec.high - spec.low) / 3;
      const bottom = spec.low + (spec.high - spec.low) / 3;
      const upper = followShare(points, (t) => { const m = curve(t); return m !== null && m >= top ? m : null; }, SLIDE_BAND);
      const lower = followShare(points, (t) => { const m = curve(t); return m !== null && m <= bottom ? m : null; }, SLIDE_BAND);
      if (share >= 0.85) result.detail = 'Smooth all the way. That’s the control every sung note uses.';
      else if (upper < lower - 0.2) result.detail = 'It got away near the top. Up there, go lighter and quieter, not louder.';
      else if (lower < upper - 0.2) result.detail = 'It got away near the bottom. Down there, let the sound relax and don’t press.';
      else result.detail = 'Keep the sound going in one breath, and let it move slowly: no steps.';
      return result;
    },
  };
}

const STEP_HOLD_MS = 350;
const STEP_GIVE_UP_MS = 7000;

function stepsRun(spec: Extract<RoundSpec, { kind: 'steps' }>): Run {
  const points: TracePoint[] = [];
  const done: Array<{ hit: boolean; from: number; to: number; cents: number[] }> = [];
  let noteStart = 0;
  let holdStart: number | null = null;
  let holdCents: number[] = [];
  let lastIn = -Infinity;
  let offCents: number[] = [];
  const current = () => done.length;
  const close = (hit: boolean, t: number) => {
    done.push({ hit, from: hit && holdStart !== null ? holdStart : noteStart, to: t, cents: hit ? holdCents : offCents });
    noteStart = t;
    holdStart = null;
    holdCents = [];
    offCents = [];
  };
  return {
    spec,
    totalMs: null,
    points: () => points,
    push(p) {
      points.push(p);
      const i = current();
      if (i >= spec.notes.length) return;
      const target = spec.notes[i];
      const cents = p.midi === null ? null : (nearTo(p.midi, target) - target) * 100;
      if (cents !== null && Math.abs(cents) <= spec.lane) {
        if (holdStart === null) { holdStart = p.t; holdCents = []; }
        holdCents.push(cents);
        lastIn = p.t;
        if (p.t - holdStart >= STEP_HOLD_MS) close(true, p.t);
      } else {
        if (cents !== null) offCents.push(cents);
        if (cents !== null || p.t - lastIn > DROPOUT_MS) holdStart = null;
        if (p.t - noteStart >= STEP_GIVE_UP_MS) close(false, p.t);
      }
    },
    view(now) {
      const i = current();
      const targets: StageTarget[] = done.map((d, n) => ({
        midi: spec.notes[n], startMs: d.from, endMs: d.to, lane: spec.lane, state: d.hit ? 'hit' : 'miss', label: `${n + 1}`,
      }));
      if (i < spec.notes.length) {
        targets.push({ midi: spec.notes[i], startMs: noteStart, endMs: Infinity, lane: spec.lane, state: 'now', label: `${i + 1}` });
      }
      const held = holdStart === null ? 0 : Math.min(1, (lastIn - holdStart) / STEP_HOLD_MS);
      return {
        targets,
        progress: Math.min(1, (i + held) / spec.notes.length),
        hint: i < spec.notes.length ? liveHint(points, spec.notes[i], spec.lane) : null,
        showTrace: true,
        foldTo: spec.notes[Math.min(i, spec.notes.length - 1)],
        done: i >= spec.notes.length || (firstVoiceAt(points) === null && now > SILENT_GIVE_UP_MS),
      };
    },
    finish() {
      const notes: NoteResult[] = spec.notes.map((_, n) => {
        const d = done[n];
        if (!d || d.cents.length === 0) return { cents: null, hit: false, graded: true };
        const sorted = [...d.cents].sort((a, b) => a - b);
        return { cents: sorted[sorted.length >> 1], hit: d.hit, graded: true };
      });
      const heard = notes.some((n) => n.cents !== null);
      const hits = notes.filter((n) => n.hit).length;
      const result: RoundResult = {
        kind: 'steps', heard, passed: hits === notes.length, score: hits / notes.length, headline: '', detail: null,
        measures: {}, cents: null, notes,
      };
      if (!heard) return { ...result, ...NOT_HEARD };
      const sung = notes.filter((n) => n.cents !== null).map((n) => cap(n.cents as number));
      result.measures.accuracy = sung.reduce((a, b) => a + b, 0) / sung.length;
      const jump = spec.notes.length >= 2 ? intervalWords(spec.notes[0], spec.notes[1]) : null;
      if (result.passed) {
        result.headline = spec.notes.length === 2 ? 'Both notes in tune' : 'Every note in tune';
        result.detail = jump && spec.notes.length === 2 ? `That jump is ${jump}. Your voice knows the distance now.` : null;
      } else {
        const miss = notes.findIndex((n) => !n.hit);
        const c = notes[miss].cents;
        const which = ['first', 'second', 'third', 'fourth'][miss] ?? 'next';
        result.headline = c === null ? `The ${which} note didn’t come` : `The ${which} note was ${describeCents(c)}`;
        result.detail = miss > 0 && c !== null
          ? `From the note before it’s ${intervalWords(spec.notes[miss - 1], spec.notes[miss])}. You ${Math.sign(c) === Math.sign(spec.notes[miss] - spec.notes[miss - 1]) ? 'went too far' : 'didn’t go far enough'}.`
          : null;
      }
      return result;
    },
  };
}

function phraseRun(spec: Extract<RoundSpec, { kind: 'phrase' }>): Run {
  const song = getSong(spec.songId);
  if (!song) throw new Error(`No such song: ${spec.songId}`);
  const notes: TimedNote[] = phraseNotes(song, spec.phrase, spec.key);
  const total = notes[notes.length - 1].endMs + 400;
  const points: TracePoint[] = [];
  const targets: StageTarget[] = notes.map((n) => ({
    midi: n.midi, startMs: n.startMs, endMs: n.endMs, lane: spec.lane, label: n.word, state: 'todo',
  }));
  const noteAt = (t: number) => notes.find((n) => t >= n.startMs && t < n.endMs) ?? null;
  return {
    spec,
    totalMs: total,
    points: () => points,
    push: (p) => { points.push(p); },
    view(now) {
      // Before the first note and after the last, the nearest note stands in.
      const playing = noteAt(now - 120) ?? (now < notes[0].endMs ? notes[0] : notes[notes.length - 1]);
      return {
        targets,
        progress: Math.min(1, now / total),
        hint: null,
        showTrace: true,
        foldTo: playing.midi,
        done: now >= total,
      };
    },
    finish() {
      const graded = analyzeNotes(points, notes, spec.lane);
      const counted = graded.filter((n) => n.graded);
      const hits = counted.filter((n) => n.hit).length;
      const heard = counted.some((n) => n.cents !== null);
      const share = counted.length ? hits / counted.length : 0;
      const result: RoundResult = {
        kind: 'phrase', heard, passed: share >= 0.7, score: share, headline: '', detail: null, measures: {},
        cents: null, notes: graded, trouble: null,
      };
      if (!heard) return { ...result, ...NOT_HEARD };
      result.measures.phrase = share;
      result.headline = hits === counted.length ? `All ${hits} notes in tune` : `${hits} of ${counted.length} notes in tune`;
      // The jump to practise: a note that slipped straight after one that was in tune, which
      // is where the line went wrong (the notes after it often just follow it out). With
      // several such slips, the furthest out. Failing that, the furthest-out note of all.
      const slipOf = (afterHit: boolean) => {
        let worst = -1;
        let worstBy = 0;
        graded.forEach((n, i) => {
          if (!n.graded || n.hit || i === 0) return;
          if (afterHit && !graded[i - 1].hit) return;
          const by = n.cents === null ? 250 : Math.abs(n.cents);
          if (by > worstBy) { worst = i; worstBy = by; }
        });
        return worst;
      };
      const firstSlip = slipOf(true);
      const worst = firstSlip > 0 ? firstSlip : slipOf(false);
      if (worst > 0) {
        result.trouble = worst;
        const n = graded[worst];
        const word = notes[worst].word ? `“${notes[worst].word}”` : `note ${worst + 1}`;
        const jump = intervalWords(notes[worst - 1].midi, notes[worst].midi);
        result.detail = n.cents === null
          ? `${word} didn’t sound. It’s ${jump} from the note before.`
          : `${word} was ${describeCents(n.cents)}. It’s ${jump} from the note before.`;
      } else if (hits === counted.length) {
        result.detail = `“${phraseLine(song, spec.phrase)}” — in tune, in your key.`;
      } else if (graded[0].graded && !graded[0].hit) {
        result.detail = 'The first note slipped. Listen for the four pips: they sound your starting note.';
      }
      return result;
    },
  };
}

export function createRun(spec: RoundSpec): Run {
  switch (spec.kind) {
    case 'echo': return echoRun(spec);
    case 'blind': return blindRun(spec);
    case 'landing': return landingRun(spec);
    case 'steady': return steadyRun(spec);
    case 'slide': return slideRun(spec);
    case 'steps': return stepsRun(spec);
    case 'phrase': return phraseRun(spec);
  }
}

/** The notes a round plays before the learner sings, in order. Empty when there's nothing to hear first. */
export function referenceNotes(spec: RoundSpec): number[] {
  switch (spec.kind) {
    case 'echo':
    case 'blind':
    case 'landing':
    case 'steady': return [spec.target];
    case 'slide': return [spec.home];
    case 'steps': return spec.notes;
    case 'phrase': return [];
  }
}

/** The pitches a round's picture has to fit: [lowest, highest]. */
export function roundExtent(spec: RoundSpec): [number, number] {
  switch (spec.kind) {
    case 'echo':
    case 'blind':
    case 'landing':
    case 'steady': return [spec.target, spec.target];
    case 'slide': return [spec.low, spec.high];
    case 'steps': return [Math.min(...spec.notes), Math.max(...spec.notes)];
    case 'phrase': {
      const song = getSong(spec.songId);
      const notes = song ? phraseNotes(song, spec.phrase, spec.key).map((n) => n.midi) : [spec.key];
      return [Math.min(...notes), Math.max(...notes)];
    }
  }
}
