import { useEffect, useRef, type MutableRefObject } from 'react';
import type { StageTarget } from './rounds';
import { midiName, type TracePoint } from './trace';

// The pitch stage: the learner's voice drawn as a line, moving across the notes they are
// asked to sing. Height is pitch, left to right is time. It's the studio's one picture:
// every exercise is this stage with different targets on it.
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
}

interface Palette {
  bg: string; grid: string; gridStrong: string; label: string;
  lav: string; lavInk: string; lavSoft: string;
  mint: string; mintInk: string; coral: string; coralSoft: string;
  ink: string; ink2: string; ink3: string;
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim() || '#888';
  return {
    bg: v('--page-2'), grid: v('--hairline'), gridStrong: v('--ink-5'), label: v('--ink-4'),
    lav: v('--lav'), lavInk: v('--lav-ink'), lavSoft: v('--lav-soft'),
    mint: v('--mint'), mintInk: v('--mint-ink'), coral: v('--coral'), coralSoft: v('--coral-soft'),
    ink: v('--ink-1'), ink2: v('--ink-2'), ink3: v('--ink-3'),
  };
}

/** Rounded corners where the browser can draw them (Safari before 16 cannot). */
function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

const NATURAL = new Set([0, 2, 4, 5, 7, 9, 11]);
const GAP_MS = 80;

export default function PitchStage({ height, low, high, clock, trace, view, frame, curtain }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // The latest props, read by the drawing loop without restarting it.
  const live = useRef({ low, high, clock, view, frame, curtain });
  live.current = { low, high, clock, view, frame, curtain };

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

      // Pitch: room for the voice to be a few notes out and still be seen.
      const margin = s.high - s.low < 2 ? 6.5 : 3.5;
      const top = s.high + margin;
      const bottom = s.low - margin;
      const padY = 10;
      const y = (midi: number) => padY + ((top - midi) / (top - bottom)) * (cssHeight - padY * 2);
      const row = (cssHeight - padY * 2) / (top - bottom);

      // Time.
      const fitted = typeof s.frame === 'object' ? s.frame : null;
      const nowX = fitted ? 0 : s.frame === 'timed' ? width * 0.3 : width * 0.74;
      const pxPerMs = fitted ? width / (fitted.to - fitted.from) : s.frame === 'timed' ? width / 5200 : (width * 0.74) / 4200;
      const origin = fitted ? fitted.from : now;
      const x = (ms: number) => nowX + (ms - origin) * pxPerMs;

      ctx.clearRect(0, 0, width, cssHeight);
      ctx.fillStyle = c.bg;
      ctx.beginPath();
      rounded(ctx, 0, 0, width, cssHeight, 18);
      ctx.fill();
      ctx.save();
      ctx.clip();

      // One faint line per note, named down the left side when there's room.
      ctx.lineWidth = 1;
      ctx.font = '500 10px Outfit, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      for (let m = Math.ceil(bottom); m <= Math.floor(top); m++) {
        const pc = ((m % 12) + 12) % 12;
        const yy = Math.round(y(m)) + 0.5;
        ctx.strokeStyle = pc === 0 ? c.gridStrong : c.grid;
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.lineTo(width, yy);
        ctx.stroke();
        const named = row >= 13 ? NATURAL.has(pc) : row >= 7 ? pc === 0 || pc === 7 : pc === 0;
        if (named) {
          ctx.fillStyle = c.label;
          ctx.fillText(midiName(m, pc === 0), 8, yy);
        }
      }

      // Targets: bands to sing in.
      for (const target of targets) {
        const x0 = Math.max(-20, x(target.startMs));
        const x1 = Math.min(width + 20, x(target.endMs));
        if (x1 < -20 || x0 > width + 20 || x1 <= x0) continue;
        const half = Math.max(4, (target.lane / 100) * row);
        const y0 = y(target.midi);
        const y1 = y(target.toMidi ?? target.midi);
        const sloped = target.toMidi !== undefined;
        ctx.fillStyle = target.state === 'hit' ? c.mint : target.state === 'miss' ? c.coralSoft : c.lavSoft;
        ctx.beginPath();
        if (sloped) {
          ctx.moveTo(x0, y0 - half);
          ctx.lineTo(x1 + 0.5, y1 - half);
          ctx.lineTo(x1 + 0.5, y1 + half);
          ctx.lineTo(x0, y0 + half);
          ctx.closePath();
        } else {
          rounded(ctx, x0, y0 - half, x1 - x0, half * 2, Math.min(half, 8));
        }
        ctx.fill();
        if (!sloped && (target.state === 'now' || target.state === 'miss')) {
          ctx.strokeStyle = target.state === 'miss' ? c.coral : c.lav;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        if (!sloped && target.label && x1 - x0 > 22 && Number.isFinite(target.startMs)) {
          ctx.fillStyle = c.ink2;
          ctx.font = '600 12px Outfit, system-ui, sans-serif';
          ctx.textAlign = 'center';
          // Words sit under their bar, where the voice's line won't cover them.
          ctx.fillText(target.label, (Math.max(0, x0) + Math.min(width, x1)) / 2, y0 + half + 11);
        }
      }
      // The middle of a slide's ribbon, so there is a line to aim the dot at.
      const ribbon = targets.filter((tg) => tg.toMidi !== undefined);
      if (ribbon.length) {
        ctx.strokeStyle = c.lav;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ribbon.forEach((tg, i) => {
          if (i === 0) ctx.moveTo(x(tg.startMs), y(tg.midi));
          ctx.lineTo(x(tg.endMs), y(tg.toMidi as number));
        });
        ctx.stroke();
      }

      // Now.
      if (!fitted) {
        ctx.strokeStyle = s.frame === 'timed' ? c.ink3 : c.gridStrong;
        ctx.lineWidth = s.frame === 'timed' ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(Math.round(nowX) + 0.5, 6);
        ctx.lineTo(Math.round(nowX) + 0.5, cssHeight - 6);
        ctx.stroke();
      }

      const inBand = (p: TracePoint): boolean => {
        for (const tg of targets) {
          if (p.t < tg.startMs || p.t > tg.endMs) continue;
          const span = tg.endMs - tg.startMs;
          const at = tg.toMidi === undefined || !Number.isFinite(span) || span <= 0
            ? tg.midi
            : tg.midi + ((tg.toMidi - tg.midi) * (p.t - tg.startMs)) / span;
          if (Math.abs((p.midi as number) - at) * 100 <= tg.lane) return true;
        }
        return false;
      };
      const clampY = (midi: number) => Math.min(cssHeight - 6, Math.max(6, y(midi)));

      if (showTrace) {
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const from = fitted ? fitted.from : now - nowX / pxPerMs - 200;
        let prev: TracePoint | null = null;
        for (const p of points) {
          if (p.t < from) { prev = null; continue; }
          if (p.midi === null) { prev = null; continue; }
          if (prev && p.t - prev.t <= GAP_MS && Math.abs(p.midi - (prev.midi as number)) < 5) {
            ctx.strokeStyle = inBand(p) ? c.mintInk : c.lavInk;
            ctx.beginPath();
            ctx.moveTo(x(prev.t), clampY(prev.midi as number));
            ctx.lineTo(x(p.t), clampY(p.midi));
            ctx.stroke();
          }
          prev = p;
        }
        // The dot: where the voice is this instant.
        const last = points[points.length - 1];
        if (!fitted && last && last.midi !== null && now - last.t < 150) {
          const on = inBand(last);
          const cy = clampY(last.midi);
          ctx.fillStyle = on ? c.mintInk : c.lavInk;
          ctx.beginPath();
          ctx.arc(nowX, cy, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = c.bg;
          ctx.lineWidth = 2;
          ctx.stroke();
          const off = y(last.midi);
          if (off < 6 || off > cssHeight - 6) {
            // Off the top or bottom: an arrow says which way the voice is.
            const up = off < 6;
            ctx.fillStyle = c.lavInk;
            ctx.beginPath();
            ctx.moveTo(nowX + 14, up ? 16 : cssHeight - 16);
            ctx.lineTo(nowX + 22, up ? 16 : cssHeight - 16);
            ctx.lineTo(nowX + 18, up ? 8 : cssHeight - 8);
            ctx.closePath();
            ctx.fill();
          }
        }
      } else if (s.curtain) {
        ctx.fillStyle = c.ink2;
        ctx.font = 'italic 600 20px "DM Serif Display", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText(s.curtain, width / 2, cssHeight / 2);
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
      style={{ width: '100%', height, display: 'block', borderRadius: 18 }}
    />
  );
}
