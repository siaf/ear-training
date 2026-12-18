// Turns one learner's question traces (traces.json, src/lib/questionTrace.ts) into a fact
// sheet for a model to reason from, so it doesn't spend itself counting:
//   - one compact row per question (lesson, step, what was asked, key, register, direction,
//     instrument, position in the session, time, replays, answer);
//   - accuracy across lessons by each of those, both raw and against expectation: each answer
//     minus the learner's own rate on that lesson and step, so a dimension that only looks bad
//     because its questions came from a harder lesson doesn't stand out;
//   - confusions, the trend through the session and across repeats, and what happens after a
//     miss.
//
//   node scripts/trace-features.mjs <folder with traces.json>  > facts.md

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
const traces = JSON.parse(readFileSync(join(dir, 'traces.json'), 'utf8'));

const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
// Sharps or flats in the major key on each tonic (the fewer of the two spellings).
const ACCIDENTALS = [0, 5, 2, 3, 4, 1, 6, 1, 4, 3, 2, 5];
const SEMIS = { minor_2nd: 1, major_2nd: 2, minor_3rd: 3, major_3rd: 4, perfect_4th: 5, tritone: 6, perfect_5th: 7, minor_6th: 8, major_6th: 9, minor_7th: 10, major_7th: 11, octave: 12 };

function midi(n) {
  const hz = /^(\d+(?:\.\d+)?)Hz$/.exec(n);
  if (hz) return Math.round(12 * Math.log2(Number(hz[1]) / 440) + 69);
  const m = /^([A-G][#b]?)(-?\d)$/.exec(n);
  return m ? (Number(m[2]) + 1) * 12 + PC[m[1]] : null;
}
const name = (m) => `${NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
const UNPITCHED = new Set(['chime', 'drone', 'click', 'drum', 'drum (accent)']);

const rows = traces.filter((t) => t.answer.given !== null).map((t, i) => {
  const q = t.heard.filter((h) => h.phase === 'question' && !UNPITCHED.has(h.instrument));
  const notes = q.flatMap((h) => h.notes.map(midi)).filter((x) => x !== null);
  const singles = q.filter((h) => h.notes.length === 1);
  // Singing: the note to be sung (Find Home plays only chords, so the top of what played isn't it).
  // Traces rebuilt from PostHog rows (traces-from-rows.mjs) carry no detail, hence the lesson id.
  const singing = t.asked.detail?.response === 'sing' || /^voice_/.test(t.lesson.id);
  const sung = singing ? (t.asked.detail?.sing?.[0] ?? String(t.asked.correct).split(',')[0]) : null;
  const judged = sung && midi(sung) !== null ? midi(sung)
    : singles.length ? midi(singles[singles.length - 1].notes[0]) : notes.length ? Math.max(...notes) : null;
  const instruments = [...new Set(q.map((h) => h.instrument))];
  const acoustic = t.asked.detail?.acoustic;
  const dir = t.asked.presentation === 'melodic' ? t.asked.direction : acoustic?.kind === 'higher_lower' ? (acoustic.semis > 0 ? 'ascending' : 'descending') : t.asked.presentation ?? null;
  const tonic = t.key ? PC[t.key.tonic] : null;
  return {
    i: i + 1,
    at: t.at,
    lesson: t.lesson.id,
    step: t.step?.at ?? null,
    item: t.asked.item,
    semis: SEMIS[t.asked.item] ?? (acoustic ? Math.abs(acoustic.semis ?? 0) : null),
    key: t.key ? `${t.key.tonic} ${t.key.scale === 'major' ? 'major' : 'minor'}` : null,
    accidentals: tonic === null ? null : ACCIDENTALS[tonic],
    top: notes.length ? Math.max(...notes) : null,
    judged,
    direction: dir,
    instrument: instruments.join('+') || null,
    ms: t.answer.ms,
    afterSound: t.answer.after_sound_ms ?? null,
    replays: t.answer.replays,
    right: t.answer.right ? 1 : 0,
    given: t.answer.given,
    correct: t.asked.correct,
  };
});

// Expected rate: the learner's own accuracy on the same lesson and step.
const base = {};
for (const r of rows) {
  const k = `${r.lesson}:${r.step}`;
  (base[k] ??= [0, 0]); base[k][0] += r.right; base[k][1] += 1;
}
for (const r of rows) {
  const [s, n] = base[`${r.lesson}:${r.step}`];
  r.expected = n > 1 ? (s - r.right) / (n - 1) : s / n; // leave-one-out
  r.residual = r.right - r.expected;
}

const pct = (x) => `${Math.round(100 * x)}%`;
function table(title, keyOf, minN = 3) {
  const g = {};
  for (const r of rows) {
    const k = keyOf(r);
    if (k === null || k === undefined) continue;
    (g[k] ??= { n: 0, right: 0, res: 0, ms: 0, rep: 0 });
    g[k].n += 1; g[k].right += r.right; g[k].res += r.residual; g[k].ms += r.ms ?? 0; g[k].rep += r.replays;
  }
  const lines = Object.entries(g)
    .filter(([, v]) => v.n >= minN)
    .sort((a, b) => String(a[0]).localeCompare(String(b[0]), undefined, { numeric: true }))
    .map(([k, v]) => {
      const res = Math.round((100 * v.res) / v.n);
      const flag = Math.abs(res) >= 20 && v.n >= 4 ? ' ◀' : '';
      return `| ${k} | ${v.n} | ${v.right}/${v.n} (${pct(v.right / v.n)}) | ${res > 0 ? '+' : ''}${res} pts${flag} | ${(v.ms / v.n / 1000).toFixed(1)} s | ${(v.rep / v.n).toFixed(2)} |`;
    });
  if (!lines.length) return '';
  return [`### ${title}`, '| group | n | right | vs expected | avg time | replays/q |', '|---|---|---|---|---|---|', ...lines, ''].join('\n');
}

const bucket = (m) => (m === null ? null : m < 57 ? 'low (below A3)' : m < 64 ? 'A3–D#4' : m < 70 ? 'E4–A4' : m < 76 ? 'A#4–D#5' : 'E5 and up');
const third = (r) => `${['first', 'second', 'third'][Math.min(2, Math.floor((3 * (r.i - 1)) / rows.length))]} third of the session`;

const out = [];
const right = rows.reduce((a, r) => a + r.right, 0);
out.push(`# Fact sheet: ${rows.length} answered questions (${traces.length - rows.length} left unanswered), ${right} right (${pct(right / rows.length)})`, '');
out.push('"vs expected" compares each answer with this learner\'s own accuracy on the same lesson and step (leave-one-out), so it shows what a dimension adds beyond which lesson the question came from. ◀ marks a gap of 20 points or more with at least 4 questions. Small groups are noisy: weigh n.', '');
out.push(table('By lesson and step', (r) => `${r.lesson}${r.step ? ` step ${r.step}` : ''}`, 1));
out.push(table('By what was asked (across lessons)', (r) => r.item, 2));
out.push(table('By lesson, step and what was asked', (r) => `${r.lesson}${r.step ? ` step ${r.step}` : ''}: ${r.item}`, 2));
out.push(table('By direction and interval size', (r) => (r.direction && r.semis !== null ? `${r.direction}, ${r.semis} semitones` : null), 2));
out.push(table('By interval size in semitones (intervals, higher/lower, smooth/rough)', (r) => r.semis, 2));
out.push(table('By direction', (r) => r.direction, 2));
out.push(table('By register of the highest note played', (r) => bucket(r.top), 2));
out.push(table('By register of the judged note', (r) => bucket(r.judged), 2));
out.push(table('By key', (r) => r.key, 2));
out.push(table('By sharps or flats in the key', (r) => (r.accidentals === null ? null : `${r.accidentals}`), 2));
out.push(table('By instrument', (r) => r.instrument, 2));
out.push(table('By place in the session', third, 2));
out.push(table('By whether they replayed', (r) => (r.replays ? 'replayed' : 'no replay'), 2));
out.push(table('By when they answered, against the end of the sound', (r) => (r.afterSound === null ? null : r.afterSound < 0 ? 'before the sound finished' : r.afterSound < 1000 ? '0–1 s after it ended' : r.afterSound < 3000 ? '1–3 s after' : 'over 3 s after'), 2));
out.push(table('By answer time from the question appearing (includes the sound)', (r) => (r.ms === null ? null : r.ms < 1200 ? 'under 1.2 s' : r.ms < 3000 ? '1.2–3 s' : 'over 3 s'), 2));

// Confusions
const conf = {};
for (const r of rows.filter((x) => !x.right)) conf[`${r.correct} → answered ${r.given}`] = (conf[`${r.correct} → answered ${r.given}`] ?? 0) + 1;
out.push('### Confusions (right answer → what they answered)', ...Object.entries(conf).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k}: ${v}`), '');

// Repeats of the same lesson
const runs = {};
let last = null;
for (const r of rows) {
  if (r.lesson !== last) { (runs[r.lesson] ??= []).push([0, 0]); last = r.lesson; }
  const cur = runs[r.lesson][runs[r.lesson].length - 1]; cur[0] += r.right; cur[1] += 1;
}
const repeated = Object.entries(runs).filter(([, v]) => v.length > 1);
if (repeated.length) out.push('### Repeats of a lesson, in order', ...repeated.map(([k, v]) => `- ${k}: ${v.map(([s, n]) => `${s}/${n}`).join(' → ')}`), '');

// After a miss
let afterMiss = [0, 0];
for (let i = 1; i < rows.length; i++) if (!rows[i - 1].right && rows[i].lesson === rows[i - 1].lesson) { afterMiss[0] += rows[i].right; afterMiss[1] += 1; }
if (afterMiss[1]) out.push(`### The question right after a miss: ${afterMiss[0]}/${afterMiss[1]} right`, '');

// Rows
out.push('### Every answered question', '| # | lesson | step | asked | key | highest | judged | dir | instrument | time | replays | answer |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  out.push(`| ${r.i} | ${r.lesson} | ${r.step ?? ''} | ${r.item} | ${r.key ?? ''} | ${r.top === null ? '' : name(r.top)} | ${r.judged === null ? '' : name(r.judged)} | ${r.direction ?? ''} | ${r.instrument ?? ''} | ${r.ms === null ? '' : (r.ms / 1000).toFixed(1)} s${r.afterSound === null ? '' : r.afterSound < 0 ? ' (before end)' : ''} | ${r.replays} | ${r.right ? 'right' : `wrong (${r.given})`} |`);
}
console.log(out.filter((x) => x !== undefined).join('\n'));
