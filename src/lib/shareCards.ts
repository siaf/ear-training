// Share pictures, drawn on a canvas at 1200×630 (the size social sites show link previews).
// They look like the app: a chunky white card with an ink outline and offset shadow, pastel
// tiles, the logo and a mascot. A medal is a badge of honour for the learner, and the
// button under the card invites whoever sees it to try. The same drawing makes each lesson
// page's preview picture at build time (scripts/build-lessons.mjs), so a shared link and its
// picture match. Light-theme colours on purpose: a shared picture looks the same whatever
// the app's theme. No imports beyond types, so the build script can bundle this file alone;
// callers pass the image URLs (see cardArt.ts in the app).

import type { PaletteName } from './segmentColors';
import type { WeekReport } from './weekReport';

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;

const INK = '#2a1d3a';
const INK_2 = '#54466b';
const INK_3 = '#8a7b9d';
const PAGE = '#fff8ef';
const CARD = '#ffffff';
const HAIRLINE = '#ebe1ef';

export const PALETTES: Record<PaletteName, { bg: string; ink: string; soft: string }> = {
  coral: { bg: '#ff8a6b', ink: '#c64632', soft: '#ffe1d4' },
  mint: { bg: '#b6e5cd', ink: '#2f7a5a', soft: '#d5f0e1' },
  lav: { bg: '#c8b8ff', ink: '#5b3fb3', soft: '#e4daff' },
  butter: { bg: '#ffd768', ink: '#9a6f00', soft: '#fff0c1' },
  sky: { bg: '#a8d5ff', ink: '#2867b2', soft: '#dcecff' },
};

/** Image URLs: a mascot (512×512, transparent) and the horizontal logo. */
export interface CardArt {
  mascot?: string;
  logo?: string;
}

const SERIF = '"DM Serif Display", Georgia, serif';
const SANS = 'Outfit, system-ui, sans-serif';

// The card the content sits on, and the strip under it for the logo and the button.
const PANEL = { x: 40, y: 32, w: 1120, h: 470, r: 36 };
const FOOT_Y = 530;

/** Waits for the brand fonts, so the first picture isn't drawn in a fallback font. */
async function fontsReady() {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load(`italic 400 60px ${SERIF}`),
      document.fonts.load(`400 60px ${SERIF}`),
      document.fonts.load(`500 24px ${SANS}`),
      document.fonts.load(`600 24px ${SANS}`),
      document.fonts.load(`700 24px ${SANS}`),
    ]);
  } catch { /* draw with whatever loaded */ }
}

async function loadImage(src?: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
    return img;
  } catch {
    return null; // the picture still works without it
  }
}

function canvas(): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = CARD_WIDTH;
  c.height = CARD_HEIGHT;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = PAGE;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  return { c, ctx };
}

function spacing(ctx: CanvasRenderingContext2D, px: number) {
  // Not in every browser yet; without it the letters are just a little tighter.
  (ctx as unknown as { letterSpacing?: string }).letterSpacing = `${px}px`;
}

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

/** The app's chunky card: ink outline and an offset ink shadow. */
function chunky(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, shadow = 8, line = 3) {
  rounded(ctx, x, y + shadow, w, h, r);
  ctx.fillStyle = INK;
  ctx.fill();
  rounded(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = line;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

function blob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

/** A label in a rounded pill, like the app's ColorPill. Returns its width. */
function pill(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, bg: string, fg: string) {
  ctx.font = `700 18px ${SANS}`;
  spacing(ctx, 2.5);
  const w = ctx.measureText(text).width + 36;
  rounded(ctx, x, y, w, 38, 19);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 18, y + 20);
  ctx.textBaseline = 'alphabetic';
  spacing(ctx, 0);
  return w;
}

/** Splits text into lines that fit `width`, at most `max` lines (the last one ellipsised). */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= width || !line) line = next;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  if (lines.length <= max) return lines;
  const kept = lines.slice(0, max);
  let last = kept[max - 1];
  while (ctx.measureText(`${last}…`).width > width && last.includes(' ')) last = last.slice(0, last.lastIndexOf(' '));
  kept[max - 1] = `${last}…`;
  return kept;
}

/** Confetti around a point, the same few colours the mastery overlay throws. */
function confetti(ctx: CanvasRenderingContext2D, cx: number, cy: number, spread: number) {
  const colors = [PALETTES.mint.bg, PALETTES.coral.bg, PALETTES.butter.bg, PALETTES.lav.bg, PALETTES.sky.bg];
  // Fixed positions, so every share of the same medal looks the same.
  const bits = [[-1.05, -0.55, 0], [-0.8, -0.95, 1], [0.2, -1.12, 2], [0.95, -0.7, 3], [1.12, 0.05, 4], [-1.15, 0.25, 2], [0.75, -1.02, 0], [-0.35, -1.15, 3]];
  bits.forEach(([dx, dy, c], i) => {
    ctx.save();
    ctx.translate(cx + dx * spread, cy + dy * spread);
    ctx.rotate((i * 37 * Math.PI) / 180);
    ctx.fillStyle = colors[c];
    if (i % 2) ctx.fillRect(-9, -5, 18, 10);
    else { ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  });
}

/** Two ribbon tails behind the medal, like an award. */
function ribbons(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, palette: { bg: string; ink: string }) {
  const tail = (dir: 1 | -1, fill: string) => {
    const x0 = cx + dir * r * 0.18;
    const x1 = cx + dir * r * 0.62;
    const top = cy + r * 0.35;
    const bottom = cy + r * 1.28;
    ctx.beginPath();
    ctx.moveTo(x0, top);
    ctx.lineTo(x1, top);
    ctx.lineTo(x1 + dir * r * 0.12, bottom);
    ctx.lineTo(x1 - dir * r * 0.12, bottom - r * 0.16); // the notch
    ctx.lineTo(x0 - dir * r * 0.02, bottom + r * 0.02);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
  };
  tail(-1, palette.bg);
  tail(1, palette.ink);
}

/** Under the card: the logo on the left, and an invitation to try on the right. */
function foot(ctx: CanvasRenderingContext2D, logo: HTMLImageElement | null, cta: string) {
  if (logo) {
    const h = 66;
    ctx.drawImage(logo, 44, FOOT_Y - 4, (logo.width / logo.height) * h, h);
  } else {
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = `400 44px ${SERIF}`;
    ctx.fillText('Fifths', 64, FOOT_Y + 44);
  }
  ctx.font = `700 24px ${SANS}`;
  const w = ctx.measureText(cta).width + 56;
  const x = PANEL.x + PANEL.w - w;
  chunky(ctx, x, FOOT_Y + 2, w, 56, 28, PALETTES.coral.bg, 5, 3);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(cta, x + w / 2, FOOT_Y + 39);
}

/** Splits a short label into one or two even lines at a space. */
function balance(text: string): string[] {
  // Interval shorthand stays together: "Melodic / P4, P5 & P8 ↑", not "Melodic P4, / P5…".
  const shorthand = text.match(/^(.+?) ((?:P\d|TT|M\d|m\d)\b.*)$/);
  if (shorthand) return [shorthand[1], shorthand[2]];
  const words = text.split(' ');
  if (words.length < 2 || text.length <= 12) return [text];
  let best = [text];
  let longest = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const l = Math.max(...lines.map((x) => x.length));
    if (l < longest) { best = lines; longest = l; }
  }
  return best;
}

/**
 * The medal for sharing: readable at a glance in a feed. The skill's short name large in the
 * middle, three stars above, and a banner across it ("MASTERED", like an award ribbon).
 */
function awardMedal(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, palette: { bg: string; ink: string }, label: string, banner: string) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy + 8, r, 0, Math.PI * 2);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = palette.bg;
  ctx.fill();
  const glow = ctx.createRadialGradient(cx, cy - r * 0.3, 0, cx, cy - r * 0.3, r * 1.1);
  glow.addColorStop(0, 'rgba(255,255,255,0.75)');
  glow.addColorStop(0.65, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2);
  ctx.setLineDash([4, 8]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = palette.ink;
  ctx.globalAlpha = 0.55;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  ctx.textAlign = 'center';
  ctx.fillStyle = palette.ink;
  ctx.font = `400 ${Math.round(r * 0.17)}px ${SANS}`;
  ctx.fillText('★  ★  ★', cx, cy - r * 0.48);

  // The skill, as large as fits inside the ring: "higher or lower", "P4, P5 & P8 ↑".
  const lines = balance(label);
  let size = Math.round(r * 0.3);
  for (; size > 18; size -= 2) {
    ctx.font = `italic 400 ${size}px ${SERIF}`;
    if (lines.every((l) => ctx.measureText(l).width <= r * 1.3)) break;
  }
  ctx.fillStyle = INK;
  const lineH = size * 1.05;
  const top = cy - r * 0.05 - ((lines.length - 1) * lineH) / 2;
  lines.forEach((l, i) => ctx.fillText(l, cx, top + i * lineH + size * 0.3));

  // The banner, wider than the medal, with folded ends.
  const bw = r * 1.7;
  const bh = r * 0.34;
  const by = cy + r * 0.36;
  const fold = r * 0.16;
  ctx.fillStyle = palette.ink;
  for (const dir of [-1, 1] as const) {
    const ex = cx + dir * (bw / 2);
    ctx.beginPath();
    ctx.moveTo(ex - dir * fold, by + fold * 0.6);
    ctx.lineTo(ex + dir * fold * 1.1, by + fold * 0.6);
    ctx.lineTo(ex + dir * fold * 0.55, by + fold * 0.6 + bh / 2);
    ctx.lineTo(ex + dir * fold * 1.1, by + fold * 0.6 + bh);
    ctx.lineTo(ex - dir * fold, by + fold * 0.6 + bh);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
  rounded(ctx, cx - bw / 2, by, bw, bh, 6);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(bh * 0.46)}px ${SANS}`;
  spacing(ctx, 5);
  ctx.textBaseline = 'middle';
  ctx.fillText(banner, cx + 2.5, by + bh / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  spacing(ctx, 0);
  ctx.restore();
}

/**
 * A lesson's picture, made to read in a feed by someone who has never heard of Fifths:
 * the medal says what the skill is in two words, and the text says it as a sentence:
 * "I just mastered / Higher or Lower / Hear two notes and tell which is higher".
 * `kicker` is "I just mastered" when a learner shares a medal, "Free ear training lesson"
 * on the lesson's own page, and `banner` is what the medal's ribbon says.
 */
export async function lessonCard(opts: {
  name: string;
  /** The medal label (medalLabel.ts); shortened further here for the big medal. */
  lines: string[];
  palette: PaletteName;
  kicker: string;
  banner: string;
  /** What the skill is, in plain words: the lesson's description. */
  description: string;
  cta: string;
  /** Small chips under the text: "92% right", "Intervals". */
  facts?: string[];
  art?: CardArt;
}): Promise<HTMLCanvasElement> {
  await fontsReady();
  const [mascot, logo] = await Promise.all([loadImage(opts.art?.mascot), loadImage(opts.art?.logo)]);
  const { c, ctx } = canvas();
  const p = PALETTES[opts.palette];
  blob(ctx, 1170, 20, 150, p.soft);
  blob(ctx, 640, 640, 120, PALETTES.lav.soft); // clear of the logo, whose background is the page colour
  chunky(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, PANEL.r, CARD);

  // The medal side, clipped to the card.
  const cx = 290;
  const cy = 236;
  const r = 158;
  // Parentheses don't fit a medal: "voicings (closed, drop-2…)" says "voicings".
  const short = opts.lines.join(' ').replace(/\s*\([^)]*\)?/g, '').trim();
  const label = short.charAt(0).toUpperCase() + short.slice(1);
  ctx.save();
  rounded(ctx, PANEL.x + 2, PANEL.y + 2, PANEL.w - 4, PANEL.h - 4, PANEL.r - 2);
  ctx.clip();
  blob(ctx, cx, cy + 20, 215, p.soft);
  confetti(ctx, cx, cy - 10, 190);
  ribbons(ctx, cx, cy, r, p);
  awardMedal(ctx, cx, cy, r, p, label, opts.banner.toUpperCase());
  if (mascot) ctx.drawImage(mascot, cx + 112, cy + 92, 170, 170);
  ctx.restore();

  // The sentence: kicker, name, what it is, facts. Centred down the card.
  const x = 610;
  const width = 510;
  ctx.textAlign = 'left';
  let size = 64;
  let lines: string[] = [];
  for (; size >= 40; size -= 4) {
    ctx.font = `italic 400 ${size}px ${SERIF}`;
    lines = wrap(ctx, opts.name, width, 3);
    if (!lines[lines.length - 1].endsWith('…')) break;
  }
  ctx.font = `500 28px ${SANS}`;
  const desc = wrap(ctx, opts.description, width, 3);
  const facts = opts.facts?.filter(Boolean) ?? [];
  const lineH = size * 1.06;
  const height = 26 + 18 + lines.length * lineH + 16 + desc.length * 38 + (facts.length ? 24 + 44 : 0);
  let y = PANEL.y + (PANEL.h - height) / 2;

  ctx.fillStyle = p.ink;
  ctx.font = `700 22px ${SANS}`;
  spacing(ctx, 3);
  ctx.fillText(opts.kicker.toUpperCase(), x, y + 20);
  spacing(ctx, 0);
  y += 26 + 18;
  ctx.fillStyle = INK;
  ctx.font = `italic 400 ${size}px ${SERIF}`;
  lines.forEach((line, i) => ctx.fillText(line, x, y + size * 0.78 + i * lineH));
  y += lines.length * lineH + 16;
  ctx.fillStyle = INK_2;
  ctx.font = `500 28px ${SANS}`;
  desc.forEach((line, i) => ctx.fillText(line, x, y + 28 + i * 38));
  y += desc.length * 38 + 24;
  let fx = x;
  for (const fact of facts) {
    ctx.font = `600 20px ${SANS}`;
    const w = ctx.measureText(fact).width + 32;
    chunky(ctx, fx, y, w, 42, 21, p.soft, 3, 2);
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.fillText(fact, fx + 16, y + 28);
    fx += w + 12;
  }

  foot(ctx, logo, opts.cta);
  return c;
}

export interface AchievementOpts {
  name: string;
  lines: string[];
  palette: PaletteName;
  /** "I can hear two notes and tell which is higher." (firstPersonClaim in share.ts) */
  claim: string;
  /** Under the claim: the lesson ("Higher or Lower"), or its description when the claim names it. */
  sub: string;
  /** "Nov 15, 2026" */
  date: string;
  facts?: string[];
  art?: CardArt;
}

/** How long the medal clip lasts, in seconds. Its last second holds still on the finished picture. */
export const CLIP_SECONDS = 3.6;

/**
 * A learner's own medal: about them first. "I can hear two notes and tell which is higher."
 * with the date, their score and the lesson, and only a quiet mention of Fifths underneath,
 * so it reads as their achievement rather than an advert.
 */
export async function achievementCard(opts: AchievementOpts): Promise<HTMLCanvasElement> {
  const draw = await achievementScene(opts);
  const { c, ctx } = canvas();
  draw(ctx);
  return c;
}

/**
 * The medal picture as a scene: draw(ctx) draws the still picture, and draw(ctx, t) the clip
 * at t seconds: the medal pops in, confetti bursts and falls, the mascot pops up and hops
 * twice, and from about CLIP_SECONDS - 0.8 on the frame is the still picture.
 */
export async function achievementScene(opts: AchievementOpts): Promise<(ctx: CanvasRenderingContext2D, t?: number) => void> {
  await fontsReady();
  const [mascot, logo] = await Promise.all([loadImage(opts.art?.mascot), loadImage(opts.art?.logo)]);
  return (ctx, t) => drawAchievement(ctx, opts, mascot, logo, t);
}

function drawAchievement(ctx: CanvasRenderingContext2D, opts: AchievementOpts, mascot: HTMLImageElement | null, logo: HTMLImageElement | null, t?: number) {
  ctx.fillStyle = PAGE;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  const p = PALETTES[opts.palette];
  blob(ctx, 1170, 20, 150, p.soft);
  blob(ctx, 640, 640, 120, PALETTES.lav.soft);
  chunky(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, PANEL.r, CARD);

  const cx = 290;
  const cy = 236;
  const r = 158;
  const short = opts.lines.join(' ').replace(/\s*\([^)]*\)?/g, '').trim();
  ctx.save();
  rounded(ctx, PANEL.x + 2, PANEL.y + 2, PANEL.w - 4, PANEL.h - 4, PANEL.r - 2);
  ctx.clip();
  blob(ctx, cx, cy + 20, 215, p.soft);
  if (t === undefined) {
    confetti(ctx, cx, cy - 10, 190);
  } else {
    burst(ctx, cx, cy, t);
    ctx.save();
    ctx.globalAlpha = ease((t - 1.2) / 0.6);
    confetti(ctx, cx, cy - 10, 190);
    ctx.restore();
  }
  // The medal and its ribbons pop in, from nothing to a little too big and back.
  const pop = t === undefined ? 1 : t < 0.1 ? 0 : backOut((t - 0.1) / 0.45);
  if (pop > 0) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pop, pop);
    ctx.translate(-cx, -cy);
    ribbons(ctx, cx, cy, r, p);
    awardMedal(ctx, cx, cy, r, p, short.charAt(0).toUpperCase() + short.slice(1), 'MASTERED');
    ctx.restore();
  }
  if (mascot) {
    if (t === undefined) ctx.drawImage(mascot, cx + 112, cy + 92, 170, 170);
    else hoppingMascot(ctx, mascot, cx + 112, cy + 92, 170, t);
  }
  ctx.restore();

  // The claim is the headline, in the learner's voice.
  const x = 610;
  const width = 500;
  ctx.textAlign = 'left';
  let size = 54;
  let claim: string[] = [];
  for (; size >= 34; size -= 4) {
    ctx.font = `italic 400 ${size}px ${SERIF}`;
    claim = wrap(ctx, opts.claim, width, 4);
    if (!claim[claim.length - 1].endsWith('…')) break;
  }
  ctx.font = `600 26px ${SANS}`;
  const sub = wrap(ctx, opts.sub, width, 2);
  const facts = opts.facts?.filter(Boolean) ?? [];
  const lineH = size * 1.1;
  const height = 26 + 18 + claim.length * lineH + 14 + sub.length * 34 + (facts.length ? 24 + 44 : 0);
  let y = PANEL.y + (PANEL.h - height) / 2;

  ctx.fillStyle = p.ink;
  ctx.font = `700 20px ${SANS}`;
  spacing(ctx, 3);
  ctx.fillText(`MASTERED · ${opts.date.toUpperCase()}`, x, y + 20);
  spacing(ctx, 0);
  y += 26 + 18;
  ctx.fillStyle = INK;
  ctx.font = `italic 400 ${size}px ${SERIF}`;
  claim.forEach((line, i) => ctx.fillText(line, x, y + size * 0.8 + i * lineH));
  y += claim.length * lineH + 14;
  ctx.fillStyle = INK_2;
  ctx.font = `600 26px ${SANS}`;
  sub.forEach((line, i) => ctx.fillText(line, x, y + 26 + i * 34));
  y += sub.length * 34 + 24;
  let fx = x;
  for (const fact of facts) {
    ctx.font = `600 20px ${SANS}`;
    const w = ctx.measureText(fact).width + 32;
    chunky(ctx, fx, y, w, 42, 21, p.soft, 3, 2);
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.fillText(fact, fx + 16, y + 28);
    fx += w + 12;
  }

  // Quiet: the logo, and where it happened, without a sales button.
  if (logo) ctx.drawImage(logo, 44, FOOT_Y - 4, (logo.width / logo.height) * 66, 66);
  ctx.textAlign = 'right';
  ctx.fillStyle = INK_2;
  ctx.font = `500 24px ${SANS}`;
  ctx.fillText('ear training on fifths.io', PANEL.x + PANEL.w - 8, FOOT_Y + 40);
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** Smooth 0 → 1. */
const ease = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
/** 0 → 1 with a little overshoot, like the app's pop-ins. */
function backOut(x: number) {
  const u = clamp01(x) - 1;
  return 1 + 2.70158 * u * u * u + 1.70158 * u * u;
}
/** The same "random" numbers every time, so every clip of a medal looks the same. */
const rand = (i: number, k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

/** Confetti thrown up from the medal as it lands, fallen away by about 2.8 s. */
function burst(ctx: CanvasRenderingContext2D, cx: number, cy: number, t: number) {
  const colors = [PALETTES.mint.bg, PALETTES.coral.bg, PALETTES.butter.bg, PALETTES.lav.bg, PALETTES.sky.bg];
  const age = t - 0.35;
  if (age <= 0 || age > 2.6) return;
  // Kept to the medal's side, clear of the sentence.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 580, CARD_HEIGHT);
  ctx.clip();
  for (let i = 0; i < 28; i++) {
    const angle = (-155 + rand(i, 1) * 130) * (Math.PI / 180);
    const speed = 280 + rand(i, 2) * 300;
    const x = cx + Math.cos(angle) * speed * age;
    const y = cy - 20 + Math.sin(angle) * speed * age + 0.5 * 1100 * age * age;
    ctx.save();
    ctx.globalAlpha = 1 - ease((age - 1.6) / 1);
    ctx.translate(x, y);
    ctx.rotate(rand(i, 3) * 6 + age * (4 + rand(i, 4) * 6));
    ctx.fillStyle = colors[i % colors.length];
    if (i % 3) ctx.fillRect(-8, -4.5, 16, 9);
    else { ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  ctx.restore();
}

// The mascot's hop: [time 0–1, lift in px, width, height], squashing before take-off and on landing.
const HOP: [number, number, number, number][] = [
  [0, 0, 1, 1], [0.15, 0, 1.12, 0.86], [0.45, -46, 0.92, 1.1], [0.6, -50, 1, 1],
  [0.82, 0, 1.12, 0.86], [0.92, 0, 0.97, 1.04], [1, 0, 1, 1],
];
function hopAt(u: number): [number, number, number] {
  for (let k = 1; k < HOP.length; k++) {
    if (u <= HOP[k][0]) {
      const [u0, a0, a1, a2] = HOP[k - 1];
      const [u1, b0, b1, b2] = HOP[k];
      const f = ease((u - u0) / (u1 - u0));
      return [a0 + (b0 - a0) * f, a1 + (b1 - a1) * f, a2 + (b2 - a2) * f];
    }
  }
  return [0, 1, 1];
}

/** The mascot pops up beside the medal at 0.55 s, then hops twice and settles. */
function hoppingMascot(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, size: number, t: number) {
  if (t < 0.55) return;
  const grow = backOut((t - 0.55) / 0.35);
  let lift = 0;
  let sx = 1;
  let sy = 1;
  for (const start of [1.0, 1.85]) {
    if (t >= start && t < start + 0.75) [lift, sx, sy] = hopAt((t - start) / 0.75);
  }
  // Squash and stretch from the feet.
  ctx.save();
  ctx.translate(x + size / 2, y + size + lift);
  ctx.scale(sx * grow, sy * grow);
  ctx.drawImage(img, -size / 2, -size, size, size);
  ctx.restore();
}

const barColor = (accuracy: number) => (accuracy >= 80 ? PALETTES.mint.bg : accuracy >= 60 ? PALETTES.butter.bg : PALETTES.coral.bg);

/** "My week": the headline improvement, a chart of the seven days, and the numbers. */
export async function weekCard(r: WeekReport, streak: number, art?: CardArt): Promise<HTMLCanvasElement> {
  await fontsReady();
  const [mascot, logo] = await Promise.all([loadImage(art?.mascot), loadImage(art?.logo)]);
  const { c, ctx } = canvas();
  blob(ctx, 1170, 20, 150, PALETTES.coral.soft);
  blob(ctx, 640, 640, 120, PALETTES.mint.soft);
  chunky(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, PANEL.r, CARD);

  pill(ctx, 80, 66, 'MY WEEK OF EAR TRAINING', PALETTES.coral.soft, PALETTES.coral.ink);

  // The headline: what got better.
  ctx.textAlign = 'left';
  if (r.improved) {
    ctx.fillStyle = INK;
    ctx.font = `italic 400 44px ${SERIF}`;
    ctx.fillText(wrap(ctx, r.improved.label, 600, 1)[0], 80, 160);
    ctx.font = `400 64px ${SERIF}`;
    ctx.fillText(`${r.improved.before}%`, 80, 228);
    const w = ctx.measureText(`${r.improved.before}% `).width;
    ctx.fillStyle = PALETTES.coral.ink;
    ctx.fillText(`→ ${r.improved.after}%`, 80 + w, 228);
  } else {
    ctx.fillStyle = INK;
    ctx.font = `italic 400 46px ${SERIF}`;
    const headline = r.best ? `${r.best.label}, ${r.best.accuracy}% right` : `${r.questions} questions, ${r.accuracy}% right`;
    wrap(ctx, headline, 600, 2).forEach((line, i) => ctx.fillText(line, 80, 165 + i * 52));
  }

  // The chart: one bar per day, height for accuracy, coloured like the app's stats.
  const base = 452;
  const maxH = 150;
  const slot = 86;
  r.daily.forEach((d, i) => {
    const bx = 84 + i * slot;
    const bw = 58;
    if (d.accuracy === null) {
      rounded(ctx, bx, base - 10, bw, 10, 5);
      ctx.fillStyle = HAIRLINE;
      ctx.fill();
    } else {
      const h = Math.max(18, (d.accuracy / 100) * maxH);
      rounded(ctx, bx, base - h, bw, h, 14);
      ctx.fillStyle = barColor(d.accuracy);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.fillStyle = INK_2;
      ctx.font = `600 17px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${d.accuracy}%`, bx + bw / 2, base - h - 9);
    }
    ctx.textAlign = 'center';
    ctx.font = `${d.isToday ? 700 : 600} 18px ${SANS}`;
    ctx.fillStyle = d.isToday ? PALETTES.coral.ink : INK_3;
    ctx.fillText(d.isToday ? 'today' : d.day, bx + bw / 2, base + 30);
  });

  // The right column: the mascot with a streak ribbon, then the numbers as tiles.
  const rx = 730;
  if (mascot) ctx.drawImage(mascot, rx + 100, 40, 200, 200);
  if (streak >= 2) {
    ctx.save();
    ctx.translate(rx + 34, 196);
    ctx.rotate(-0.07);
    ctx.font = `700 20px ${SANS}`;
    spacing(ctx, 1.5);
    const label = `🔥 ${streak}-DAY STREAK`;
    const w = ctx.measureText(label).width + 40;
    chunky(ctx, 0, 0, w, 46, 23, PALETTES.coral.bg, 4, 2.5);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(label, 20, 31);
    spacing(ctx, 0);
    ctx.restore();
  }
  const tiles: [string, string, string][] = [
    ['days', `${r.days}/7`, PALETTES.mint.bg],
    ['questions', `${r.questions}`, PALETTES.butter.bg],
    ['right', `${r.accuracy}%`, PALETTES.lav.bg],
    ['minutes', `${r.minutes}`, PALETTES.sky.bg],
  ];
  tiles.forEach(([label, value, bg], i) => {
    const tx = rx + (i % 2) * 196;
    const ty = 270 + Math.floor(i / 2) * 104;
    rounded(ctx, tx, ty, 180, 90, 20);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = `400 40px ${SERIF}`;
    ctx.fillText(value, tx + 18, ty + 50);
    ctx.fillStyle = INK_2;
    ctx.font = `700 14px ${SANS}`;
    spacing(ctx, 1.5);
    ctx.fillText(label.toUpperCase(), tx + 18, ty + 75);
    spacing(ctx, 0);
  });

  foot(ctx, logo, 'Train your ear free  →  fifths.io');
  return c;
}

export function toPngBlob(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not draw the picture'))), 'image/png'));
}
