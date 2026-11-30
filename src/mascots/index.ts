// The four mascots as animatable drawings. Each <key>.svg is the drawing, with every
// moving part in its own group, and <key>.json lists its faces, actions and framing.
// design/STYLE.md says how they're drawn; design/mascots.html auditions them.
import fableSvg from './fable.svg?raw';
import noirSvg from './noir.svg?raw';
import majorSvg from './major.svg?raw';
import pulseSvg from './pulse.svg?raw';
import fable from './fable.json';
import noir from './noir.json';
import major from './major.json';
import pulse from './pulse.json';
import type { Mascot, MascotExpression, Question } from '../types';

/** The faces every mascot has (design/STYLE.md), each meaning the same thing on all four. */
export type MascotFace =
  | 'neutral' | 'happy' | 'excited' | 'laugh' | 'curious' | 'listening'
  | 'content' | 'sad' | 'surprised' | 'sing' | 'keeping-time';

export type MascotView = 'full' | 'bust';

export interface FaceDef { eyes: string; mouth: string; blush?: string; fx?: string; extra?: Record<string, string> }
export interface ActDef { label: string; face: string; anim: string; ms: number; fx?: string }
export interface MascotDef {
  svg: string;
  name: string;
  viewBox: Record<MascotView, string>;
  blinkEyes: string[];
  faces: Record<string, FaceDef>;
  acts: Record<string, ActDef>;
}

export const MASCOTS: Record<Mascot, MascotDef> = {
  fable: { ...fable, svg: fableSvg } as MascotDef,
  noir: { ...noir, svg: noirSvg } as MascotDef,
  major: { ...major, svg: majorSvg } as MascotDef,
  pulse: { ...pulse, svg: pulseSvg } as MascotDef,
};

// Not every mascot has every action: Major keeps time by drumming on the book, Noir
// keeps it calmly, and only Fable conducts. Asking for one a mascot lacks plays its
// nearest equivalent, or nothing.
const FALLBACK: Record<string, string[]> = {
  beat: ['beat', 'drum', 'metronome'],
  drum: ['drum', 'beat'],
  metronome: ['metronome', 'beat', 'drum'],
  conduct: ['conduct', 'beat', 'drum'],
  wave: ['wave', 'welcome', 'slowblink'],
  welcome: ['welcome', 'wave', 'slowblink'],
  celebrate: ['streak', 'correct'],
};

export function resolveAct(mascot: Mascot, act: string): ActDef | null {
  const acts = MASCOTS[mascot].acts;
  for (const k of FALLBACK[act] ?? [act]) if (acts[k]) return acts[k];
  return null;
}

/** The lesson-intro expressions predate the shared face list; "portrait" is the neutral face. */
export function faceForExpression(e: MascotExpression | undefined): MascotFace {
  return !e || e === 'portrait' ? 'neutral' : e;
}

/** How each mascot says hello as a screen opens, in character. */
export const GREETING: Record<Mascot, string> = {
  fable: 'wave', noir: 'slowblink', major: 'welcome', pulse: 'beat',
};

/** What a tap on a mascot plays, one move after another: mostly its music moves. */
export const TAP_MOVES: Record<Mascot, string[]> = {
  fable: ['conduct', 'sing', 'beat', 'correct'],
  noir: ['beat', 'ear', 'pitch-up', 'slowblink'],
  major: ['drum', 'sing', 'proud', 'correct'],
  pulse: ['beat', 'drum', 'metronome', 'streak'],
};

/** Major's reaction to a finished session: proud of a good score, never sad about a low one. */
export function resultsReaction(accuracy: number): { face: MascotFace; act: string } {
  if (accuracy >= 90) return { face: 'happy', act: 'correct' };
  if (accuracy >= 75) return { face: 'content', act: 'proud' };
  return { face: 'neutral', act: 'track' };
}

// --- Tempo -------------------------------------------------------------------
// The shared animations were drawn at 100 bpm, a beat of 0.6 s. A mascot keeping someone
// else's time sets the CSS variable --beat; the beat-based animations stretch to match.

/** One beat, in seconds. */
export function beatSeconds(bpm: number): number {
  return 60 / Math.max(20, Math.min(300, bpm));
}

/** When each of `count` beats lands, from the first, on the page's clock (ms). */
export function beatTimes(firstMs: number, bpm: number, count: number): number[] {
  const ms = beatSeconds(bpm) * 1000;
  return Array.from({ length: Math.max(0, count) }, (_, i) => firstMs + i * ms);
}

/** The animations timed in beats (they use --beat in mascot.css), so a tempo stretches them. */
export const TEMPO_ANIMS = new Set(['beat', 'metronome']);

/** How long an action runs at a tempo: beat-timed ones stretch, the rest keep their length. */
export function actMs(anim: string, ms: number, bpm?: number): number {
  if (!bpm || !TEMPO_ANIMS.has(anim)) return ms;
  return Math.round((ms * beatSeconds(bpm)) / 0.6);
}

// --- Higher or lower -------------------------------------------------------------

/**
 * Which way the sound moved, in a question where that's the point: "higher or lower", and
 * melodic intervals in lessons set to go up or down. Null when direction isn't the point
 * (harmonic intervals, chords, rhythm). Only ever used after the answer.
 */
export function pitchDirection(
  q: Pick<Question, 'acousticKind' | 'correctAnswer' | 'intervalDirection' | 'intervalPresentation'>,
): 'up' | 'down' | null {
  if (q.acousticKind === 'higher_lower') {
    if (q.correctAnswer === 'higher') return 'up';
    if (q.correctAnswer === 'lower') return 'down';
    return null;
  }
  if (q.intervalDirection && q.intervalPresentation !== 'harmonic') {
    return q.intervalDirection === 'ascending' ? 'up' : 'down';
  }
  return null;
}

/**
 * The lesson mascot's reaction once an answer is in. Where direction is the point, it moves
 * the way the sound went either way: cheerful when right, plainly (no celebration) when wrong.
 */
export function answerReaction(
  q: Parameters<typeof pitchDirection>[0],
  isCorrect: boolean,
): { act: string; actFace?: MascotFace; face: MascotFace } {
  const dir = pitchDirection(q);
  const face: MascotFace = isCorrect ? 'happy' : 'neutral';
  if (dir) return { act: dir === 'up' ? 'pitch-up' : 'pitch-down', actFace: face, face };
  return { act: isCorrect ? 'correct' : 'wrong', face };
}
