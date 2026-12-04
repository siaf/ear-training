import { useEffect, useRef, type MutableRefObject } from 'react';
import type { StageTarget } from './rounds';
import { midiName, type TracePoint } from './trace';

// The pitch stage: the learner's voice drawn as a line, moving across the notes they are
// asked to sing. Height is pitch, left to right is time. It's the one picture every singing
// exercise shares, in the studio and in the lessons.
//
// It reads like a piano roll: a strip of note names down the left, a row for every half
// step (the rows of sharps a shade darker, as black keys are), the note to sing as a band
// with its name on it, and a marker in the strip showing which note the voice is on now.
//
// Drawn on a canvas, sixty times a second, straight from refs, so React doesn't re-render
// per frame. Colours follow the app's rule: mint and coral only ever mean right and wrong.
// A voice that isn't on the note yet is lavender, not coral.

export interface StageView {
  targets: StageTarget[];
  showTrace: boolean;
}

interface Props {
  height: number;
  /** Lowest and highest pitch the targets use (MIDI). The stage adds room around them. */
  low: number;
  high: number;
  /** The stage's clock, in ms: where "now" is. */
  clock: () => number;
  /** The voice so far, on that clock, already folded to the octave it should be drawn in. */
  trace: MutableRefObject<TracePoint[]>;
  view: () => StageView;
  /**
   * 'wait': the round waits for the singer, so the line trails off to the left of now.
   * 'timed': notes come in from the right and pass a playhead.
   * A {from, to} pair shows that whole stretch at once, for looking back at a finished round.
   */
  frame: 'wait' | 'timed' | { from: number; to: number };
  /** Text over the stage when the line is hidden. */
  curtain?: string;
  /** False hides the names on the bands (a lesson whose answer is the note's name). Default true. */
  nameTargets?: boolean;
}

interface Palette {
  bg: string; card: string; grid: string; gridStrong: string;
  lav: string; lavInk: string; lavSoft: string;
  mint: string; mintInk: string; mintSoft: string; coral: string; coralInk: string; coralSoft: string;
  ink: string; ink2: string; ink3: string; ink4: string;
  dark: boolean;
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim() || '#888';
  const bg = v('--page-2');
  // A dark page has a dark first channel; the row shading flips with it.
  const dark = /^#[0-4]/.test(bg);
  return {
    bg, card: v('--card'), grid: v('--hairline'), gridStrong: v('--ink-5'),
    lav: v('--lav'), lavInk: v('--lav-ink'), lavSoft: v('--lav-soft'),
    mint: v('--mint'), mintInk: v('--mint-ink'), mintSoft: v('--mint-soft'),
    coral: v('--coral'), coralInk: v('--coral-ink'), coralSoft: v('--coral-soft'),
    ink: v('--ink-1'), ink2: v('--ink-2'), ink3: v('--ink-3'), ink4: v('--ink-4'),
    dark,
  };
}

/** Rounded corners where the browser can draw them (Safari before 16 cannot). */
function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  else ctx.rect(x, y, w, h);
}

const NATURAL = new Set([0, 2, 4, 5, 7, 9, 11]);
const GAP_MS = 90;
const UI = 'Outfit, system-ui, sans-serif';
/** The strip of note names down the left. */
const GUTTER = 40;

export default function PitchStage({ height, low, high, clock, trace, view, frame, curtain, nameTargets = true }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // The latest props, read by the drawing loop without restarting it.
  const live = useRef({ low, high, clock, view, frame, curtain, nameTargets });
  live.current = { low, high, clock, view, frame, curtain, nameTargets };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let palette = readPalette();
    let paletteAt = performance.now();
    let width = 0;
    let cssHeight = 0;
    /** The marker in the strip eases to the voice, so it doesn't jitter with every frame. */
    let markerY: number | null = null;

    const resize = () => {
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      width = canvas.clientWidth;
      cssHeight = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(cssHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);

    const draw = () => {
      raf = requestAnimationFrame(draw);
      if (width === 0) return;
      const s = live.current;
      const t = performance.now();
      if (t - paletteAt > 1000) { palette = readPalette(); paletteAt = t; }
      const c = palette;
      const now = s.clock();
      const { targets, showTrace } = s.view();
      const points = trace.current;
      // For tests, which can't read a canvas: how many bands are on show.
      if (canvas.dataset.bands !== String(targets.length)) canvas.dataset.bands = String(targets.length);

      // Pitch: room for the voice to be a few notes out and still be seen.
      const margin = s.high - s.low < 2 ? 4.5 : 3.5;
      const top = Math.ceil(s.high + margin) + 0.5;
      const bottom = Math.floor(s.low - margin) - 0.5;
      const row = cssHeight / (top - bottom);
      const y = (midi: number) => (top - midi) * row;

      // Time. The roll starts right of the strip of names.
      const left = GUTTER;
      const roll = width - left;
      const fitted = typeof s.frame === 'object' ? s.frame : null;
      const nowX = fitted ? left : left + (s.frame === 'timed' ? roll * 0.28 : roll * 0.72);
      const pxPerMs = fitted ? roll / (fitted.to - fitted.from) : s.frame === 'timed' ? roll / 5200 : (roll * 0.72) / 4200;
      const origin = fitted ? fitted.from : now;
      const x = (ms: number) => nowX + (ms - origin) * pxPerMs;

      ctx.clearRect(0, 0, width, cssHeight);
      ctx.save();
      ctx.beginPath();
      rounded(ctx, 0, 0, width, cssHeight, 20);
      ctx.clip();
      ctx.fillStyle = c.bg;
      ctx.fillRect(0, 0, width, cssHeight);

      // A row for every half step: sharps a shade darker, a line under every C.
      const shade = c.dark ? 'rgba(255,255,255,0.045)' : 'rgba(42,29,58,0.045)';
      for (let m = Math.ceil(bottom); m <= Math.floor(top); m++) {
        const pc = ((m % 12) + 12) % 12;
        if (!NATURAL.has(pc)) {
          ctx.fillStyle = shade;
          ctx.fillRect(left, y(m + 0.5), roll, row);
        }
        if (pc === 0) {
          ctx.strokeStyle = c.gridStrong;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(left, Math.round(y(m - 0.5)) + 0.5);
          ctx.lineTo(width, Math.round(y(m - 0.5)) + 0.5);
          ctx.stroke();
        }
      }

      const clampY = (midi: number) => Math.min(cssHeight - 7, Math.max(7, y(midi)));
      const active = (tg: StageTarget) => tg.state === 'now' || (tg.state === 'todo' && now >= tg.startMs && now < tg.endMs);

      // Targets: bands to sing in.
      ctx.textBaseline = 'middle';
      for (const target of targets) {
        const x0 = Math.max(left - 20, x(target.startMs));
        const x1 = Math.min(width + 20, x(target.endMs));
        if (x1 < left - 20 || x0 > width + 20 || x1 <= x0) continue;
        const half = Math.max(5, (target.lane / 100) * row);
        const y0 = y(target.midi);
        const y1 = y(target.toMidi ?? target.midi);
        const sloped = target.toMidi !== undefined;
        const on = active(target);
        ctx.fillStyle = target.state === 'hit' ? c.mint : target.state === 'miss' ? c.coralSoft : on ? c.lav : c.lavSoft;
        ctx.globalAlpha = target.state === 'todo' && !on ? 0.95 : on && target.state !== 'hit' ? 0.55 : 1;
        ctx.beginPath();
        if (sloped) {
          ctx.moveTo(x0, y0 - half);
          ctx.lineTo(x1 + 0.5, y1 - half);
          ctx.lineTo(x1 + 0.5, y1 + half);
          ctx.lineTo(x0, y0 + half);
          ctx.closePath();
        } else {
          rounded(ctx, x0, y0 - half, x1 - x0, half * 2, Math.min(half, 10));
        }
        ctx.fill();
        ctx.globalAlpha = 1;
        if (!sloped) {
          ctx.strokeStyle = target.state === 'hit' ? c.mintInk : target.state === 'miss' ? c.coral : c.lavInk;
          ctx.globalAlpha = target.state === 'todo' && !on ? 0.35 : 0.8;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.globalAlpha = 1;
          // The exact pitch: a fine line through the middle of a band that spans the stage.
          if (!Number.isFinite(target.startMs) || !Number.isFinite(target.endMs)) {
            ctx.strokeStyle = target.state === 'hit' ? c.mintInk : c.lavInk;
            ctx.globalAlpha = 0.45;
            ctx.lineWidth = 1;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.moveTo(Math.max(left, x0), Math.round(y0) + 0.5);
            ctx.lineTo(Math.min(width, x1), Math.round(y0) + 0.5);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.globalAlpha = 1;
          }
        }
        if (!sloped && target.label && x1 - x0 > 20 && Number.isFinite(target.startMs)) {
          // Words sit under their bar, where the voice's line won't cover them.
          ctx.fillStyle = on ? c.ink : c.ink2;
          ctx.font = `${on ? 700 : 600} 13px ${UI}`;
          ctx.textAlign = 'center';
          ctx.fillText(target.label, (Math.max(left, x0) + Math.min(width, x1)) / 2, y0 + half + 12);
        }
      }
      // The middle of a slide's ribbon, so there is a line to aim the dot at.
      const ribbon = targets.filter((tg) => tg.toMidi !== undefined);
      if (ribbon.length) {
        ctx.strokeStyle = c.lavInk;
        ctx.globalAlpha = 0.5;
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ribbon.forEach((tg, i) => {
          if (i === 0) ctx.moveTo(x(tg.startMs), y(tg.midi));
          ctx.lineTo(x(tg.endMs), y(tg.toMidi as number));
        });
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Now.
      if (!fitted) {
        ctx.strokeStyle = c.ink3;
        ctx.globalAlpha = s.frame === 'timed' ? 0.9 : 0.35;
        ctx.lineWidth = s.frame === 'timed' ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(Math.round(nowX) + 0.5, 0);
        ctx.lineTo(Math.round(nowX) + 0.5, cssHeight);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      /** Is the voice in a band? Judged on its middle, so vibrato doesn't flicker the colour. */
      const inBand = (p: TracePoint): boolean => {
        const at = p.mid ?? p.midi;
        if (at === null || at === undefined) return false;
        for (const tg of targets) {
          if (p.t < tg.startMs || p.t > tg.endMs) continue;
          const span = tg.endMs - tg.startMs;
          const want = tg.toMidi === undefined || !Number.isFinite(span) || span <= 0
            ? tg.midi
            : tg.midi + ((tg.toMidi - tg.midi) * (p.t - tg.startMs)) / span;
          if (Math.abs(at - want) * 100 <= tg.lane) return true;
        }
        return false;
      };

      let voiceY: number | null = null;
      let voiceOn = false;
      if (showTrace) {
        // The voice: runs of one colour, drawn as one smooth stroke each.
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const from = fitted ? fitted.from : now - (nowX - left) / pxPerMs - 200;
        const span = fitted ? 1 : (nowX - left) / pxPerMs;
        let run: Array<{ x: number; y: number }> = [];
        let runOn = false;
        let runAge = 0;
        const flush = () => {
          if (run.length >= 2) {
            // Older sound fades, so the eye stays near now.
            ctx.globalAlpha = fitted ? 1 : Math.max(0.3, 1 - 0.7 * (runAge / span));
            ctx.strokeStyle = c.bg;
            ctx.lineWidth = 7;
            ctx.beginPath();
            ctx.moveTo(run[0].x, run[0].y);
            for (let i = 1; i < run.length - 1; i++) {
              ctx.quadraticCurveTo(run[i].x, run[i].y, (run[i].x + run[i + 1].x) / 2, (run[i].y + run[i + 1].y) / 2);
            }
            ctx.lineTo(run[run.length - 1].x, run[run.length - 1].y);
            ctx.stroke();
            ctx.strokeStyle = runOn ? c.mintInk : c.lavInk;
            ctx.lineWidth = 4;
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
          run = [];
        };
        let prev: TracePoint | null = null;
        for (const p of points) {
          if (p.t < from || p.midi === null) { flush(); prev = null; continue; }
          const joined = prev !== null && p.t - prev.t <= GAP_MS && Math.abs(p.midi - (prev.midi as number)) < 5;
          const on = inBand(p);
          if (!joined || on !== runOn) {
            const tail = joined && run.length ? run[run.length - 1] : null;
            flush();
            // Carry the last point over, so a change of colour leaves no gap in the line.
            if (tail) run.push(tail);
            runOn = on;
            runAge = now - p.t;
          }
          run.push({ x: x(p.t), y: clampY(p.midi) });
          prev = p;
        }
        flush();

        // The dot: where the voice is this instant.
        const last = points[points.length - 1];
        if (!fitted && last && last.midi !== null && now - last.t < 150) {
          voiceOn = inBand(last);
          const cy = clampY(last.midi);
          voiceY = cy;
          const colour = voiceOn ? c.mintInk : c.lavInk;
          ctx.fillStyle = colour;
          ctx.globalAlpha = 0.2;
          ctx.beginPath();
          ctx.arc(nowX, cy, 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.arc(nowX, cy, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = c.card;
          ctx.lineWidth = 2.5;
          ctx.stroke();
          const off = y(last.midi);
          if (off < 7 || off > cssHeight - 7) {
            // Off the top or bottom: an arrow says which way the voice is.
            const up = off < 7;
            ctx.fillStyle = colour;
            ctx.beginPath();
            ctx.moveTo(nowX + 16, up ? 20 : cssHeight - 20);
            ctx.lineTo(nowX + 28, up ? 20 : cssHeight - 20);
            ctx.lineTo(nowX + 22, up ? 9 : cssHeight - 9);
            ctx.closePath();
            ctx.fill();
          }
        }
      } else if (s.curtain) {
        ctx.fillStyle = c.ink2;
        ctx.font = 'italic 600 20px "DM Serif Display", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText(s.curtain, left + roll / 2, cssHeight / 2);
      }

      // The strip of note names, over everything that scrolled under it.
      ctx.fillStyle = c.card;
      ctx.globalAlpha = c.dark ? 0.82 : 0.94;
      ctx.fillRect(0, 0, left, cssHeight);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = c.gridStrong;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(left - 0.5, 0);
      ctx.lineTo(left - 0.5, cssHeight);
      ctx.stroke();

      // Which notes are asked for now: their names stand out in the strip.
      const asked = new Map<number, StageTarget['state']>();
      if (s.nameTargets) {
        for (const tg of targets) {
          if (tg.toMidi !== undefined) continue;
          const whole = !Number.isFinite(tg.startMs) || !Number.isFinite(tg.endMs);
          if (whole || active(tg) || fitted) asked.set(Math.round(tg.midi), tg.state);
        }
      }
      ctx.textAlign = 'center';
      for (let m = Math.ceil(bottom); m <= Math.floor(top); m++) {
        const pc = ((m % 12) + 12) % 12;
        const state = asked.get(m);
        const natural = NATURAL.has(pc);
        const named = state !== undefined || (row >= 15 ? natural : row >= 9 ? pc === 0 || pc === 4 || pc === 7 : pc === 0);
        if (!named) continue;
        const cy = y(m);
        if (cy < 8 || cy > cssHeight - 8) continue;
        if (state !== undefined) {
          const h = Math.min(20, Math.max(15, row + 4));
          ctx.fillStyle = state === 'hit' ? c.mint : state === 'miss' ? c.coralSoft : c.lav;
          ctx.beginPath();
          rounded(ctx, 4, cy - h / 2, left - 9, h, h / 2);
          ctx.fill();
          ctx.fillStyle = state === 'hit' ? c.mintInk : state === 'miss' ? c.coralInk : c.ink;
          ctx.font = `700 12px ${UI}`;
        } else {
          ctx.fillStyle = pc === 0 ? c.ink2 : c.ink3;
          ctx.font = `${pc === 0 ? 700 : 500} 12px ${UI}`;
        }
        ctx.fillText(midiName(m, pc === 0 || state !== undefined), (left - 1) / 2, cy + 0.5);
      }

      // Where the voice is, on the strip: a marker that slides up and down the names.
      if (voiceY !== null) {
        markerY = markerY === null ? voiceY : markerY + (voiceY - markerY) * 0.35;
        ctx.fillStyle = voiceOn ? c.mintInk : c.lavInk;
        ctx.beginPath();
        ctx.moveTo(left - 1, markerY);
        ctx.lineTo(left + 8, markerY - 6);
        ctx.lineTo(left + 8, markerY + 6);
        ctx.closePath();
        ctx.fill();
      } else {
        markerY = null;
      }
      ctx.restore();
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
    };
  }, [trace]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Your voice drawn as a line against the notes to sing"
      style={{ width: '100%', height, display: 'block', borderRadius: 20 }}
    />
  );
}
