// fifths.io's animated mascots (site/mascots/) are built from these drawings by
// `npm run build:site-mascots` and committed. This fails when they've gone stale:
// rebuild them after changing a mascot.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GREETING, MASCOTS, TAP_MOVES, resolveAct } from '.';
import type { Mascot } from '../types';

const site = (file: string) => readFileSync(resolve(__dirname, '../../site/mascots', file), 'utf8');

describe.each(Object.keys(MASCOTS) as Mascot[])('site/mascots/%s.json', (key) => {
  const built = JSON.parse(site(`${key}.json`));
  const def = MASCOTS[key];

  it('matches the drawing, faces, actions and framing (run npm run build:site-mascots)', () => {
    expect(built.svg).toBe(def.svg);
    expect(built.faces).toEqual(def.faces);
    expect(built.acts).toEqual(def.acts);
    expect(built.viewBox).toEqual(def.viewBox);
    expect(built.blinkEyes).toEqual(def.blinkEyes);
  });

  it('greets and plays the same moves as in the app', () => {
    expect(built.acts[built.greeting]).toEqual(resolveAct(key, GREETING[key]));
    expect(built.tapMoves.map((k: string) => built.acts[k])).toEqual(TAP_MOVES[key].map((m) => resolveAct(key, m)));
  });
});

it('site/mascots/mascot.css is the shared animations (run npm run build:site-mascots)', () => {
  expect(site('mascot.css')).toBe(readFileSync(resolve(__dirname, 'mascot.css'), 'utf8'));
});
