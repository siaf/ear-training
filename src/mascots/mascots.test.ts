import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GREETING, MASCOTS, TAP_MOVES, actMs, answerReaction, beatSeconds, beatTimes, pitchDirection, resolveAct, resultsReaction } from '.';
import type { Mascot } from '../types';

const sharedCss = readFileSync(resolve(__dirname, 'mascot.css'), 'utf8');
const SHARED_FACES = ['neutral', 'happy', 'excited', 'laugh', 'curious', 'listening', 'content', 'sad', 'surprised', 'sing', 'keeping-time'];
const RIG = ['figure', 'body', 'head', 'eyes', 'mouth'];

describe.each(Object.keys(MASCOTS) as Mascot[])('%s', (key) => {
  const def = MASCOTS[key];

  it('has every shared face, each drawn by the SVG', () => {
    for (const face of SHARED_FACES) {
      const f = def.faces[face];
      expect(f, face).toBeTruthy();
      // A face whose eyes or mouth the SVG doesn't draw would show a blank face.
      expect(def.svg, `${face} eyes`).toContain(`[data-eyes="${f.eyes}"]`);
      expect(def.svg, `${face} mouth`).toContain(`[data-mouth="${f.mouth}"]`);
      if (f.fx && f.fx !== 'none') expect(def.svg, `${face} fx`).toContain(`fx-${f.fx}`);
    }
  });

  it('names the parts the shared animations move', () => {
    for (const id of RIG) expect(def.svg).toContain(`id="${id}"`);
  });

  it('only plays actions that exist, with faces it has', () => {
    for (const [name, a] of Object.entries(def.acts)) {
      expect(def.faces[a.face], `${name} face`).toBeTruthy();
      const css = sharedCss + def.svg;
      expect(css, `${name} anim`).toContain(`.anim-${a.anim}`);
      expect(a.ms).toBeGreaterThan(0);
    }
  });

  it('can keep time, greet, and play every tap move', () => {
    expect(resolveAct(key, 'beat')).toBeTruthy();
    expect(resolveAct(key, GREETING[key]), GREETING[key]).toBeTruthy();
    for (const m of TAP_MOVES[key]) expect(resolveAct(key, m), m).toBeTruthy();
  });

  it('frames both views', () => {
    for (const v of ['full', 'bust'] as const) expect(def.viewBox[v].split(' ')).toHaveLength(4);
  });
});

it("Major has every results reaction, and none of them is sad", () => {
  for (const acc of [100, 80, 60, 20]) {
    const r = resultsReaction(acc);
    expect(resolveAct('major', r.act), r.act).toBeTruthy();
    expect(MASCOTS.major.faces[r.face]).toBeTruthy();
    expect(r.face).not.toBe('sad');
    expect(resolveAct('major', r.act)!.face).not.toBe('sad');
  }
});

describe('keeping time', () => {
  it('turns a tempo into beats', () => {
    expect(beatSeconds(100)).toBeCloseTo(0.6);
    expect(beatSeconds(72)).toBeCloseTo(60 / 72);
    expect(beatTimes(1000, 120, 4)).toEqual([1000, 1500, 2000, 2500]);
    expect(beatTimes(0, 100, 0)).toEqual([]);
  });

  it('stretches beat-timed actions to the tempo, and only those', () => {
    expect(actMs('beat', 2400)).toBe(2400);
    expect(actMs('beat', 2400, 100)).toBe(2400);
    expect(actMs('beat', 2400, 50)).toBe(4800);
    expect(actMs('metronome', 2400, 120)).toBe(2000);
    expect(actMs('hop', 900, 50)).toBe(900);
  });

  it('draws every beat-timed animation from --beat, so a tempo really changes it', () => {
    for (const anim of ['beat', 'metronome']) {
      const rules = sharedCss.split('\n').filter((l) => l.includes(`.anim-${anim} `) && l.includes('animation:'));
      expect(rules.length, anim).toBeGreaterThan(0);
      for (const r of rules) expect(r, r).toContain('var(--beat');
    }
    const ticks = sharedCss.split('\n').filter((l) => l.includes('.mascot.tick ') && l.includes('animation:'));
    expect(ticks.length).toBeGreaterThan(3);
    for (const r of ticks) expect(r, r).toMatch(/var\(--beat, \.6s\) ease-in-out 1;/);
  });
});

describe('higher or lower', () => {
  const q = (over: Partial<Parameters<typeof pitchDirection>[0]>) => ({ correctAnswer: '', ...over });

  it('reads the direction where it is the point', () => {
    expect(pitchDirection(q({ acousticKind: 'higher_lower', correctAnswer: 'higher' }))).toBe('up');
    expect(pitchDirection(q({ acousticKind: 'higher_lower', correctAnswer: 'lower' }))).toBe('down');
    expect(pitchDirection(q({ intervalDirection: 'ascending', intervalPresentation: 'melodic' }))).toBe('up');
    expect(pitchDirection(q({ intervalDirection: 'descending' }))).toBe('down');
  });

  it('has no direction where it is not the point', () => {
    expect(pitchDirection(q({ intervalDirection: 'ascending', intervalPresentation: 'harmonic' }))).toBeNull();
    expect(pitchDirection(q({ correctAnswer: 'major_3rd' }))).toBeNull();
    expect(pitchDirection(q({ acousticKind: 'same_diff', correctAnswer: 'same' }))).toBeNull();
  });

  it('moves the true way whether right or wrong, cheerful only when right', () => {
    const up = q({ acousticKind: 'higher_lower', correctAnswer: 'higher' });
    expect(answerReaction(up, true)).toEqual({ act: 'pitch-up', actFace: 'happy', face: 'happy' });
    expect(answerReaction(up, false)).toEqual({ act: 'pitch-up', actFace: 'neutral', face: 'neutral' });
    expect(answerReaction(q({ correctAnswer: 'major_3rd' }), false)).toEqual({ act: 'wrong', face: 'neutral' });
  });

  it('every mascot can show both directions', () => {
    for (const m of Object.keys(MASCOTS) as Mascot[]) {
      expect(resolveAct(m, 'pitch-up'), m).toBeTruthy();
      expect(resolveAct(m, 'pitch-down'), m).toBeTruthy();
    }
  });
});
