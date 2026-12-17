// Rebuilds a minimal traces.json from compact PostHog rows, so scripts/trace-features.mjs can
// read a real learner's questions without the full trace JSON. Input: a pipe-separated table
// (header first) with the columns of the query in .claude/skills/user-status/SKILL.md
// ("One learner, compact rows"):
//   lesson|step|item|correct|given|right|ms|replays|after|tonic|scale|pres|dir|semis|played
// `played` is the trace text's "The question played: …" part, e.g.
//   "0 s C3+E3+G3+C4 (2.2 s); 0.4 s B3 (1.8 s) (on piano)".
//
//   node scripts/traces-from-rows.mjs rows.psv > traces.json

import { readFileSync } from 'node:fs';

const [header, ...lines] = readFileSync(process.argv[2], 'utf8').trim().split('\n');
const cols = header.split('|').map((c) => c.trim());
const nul = (v) => (v === undefined || v === '' || v === '(null)' || v === 'null' ? null : v);

const traces = lines.map((line, i) => {
  const v = Object.fromEntries(line.split('|').map((x, j) => [cols[j], nul(x.trim())]));
  const played = v.played ?? '';
  const instrument = /\(on ([^)]+)\)\s*$/.exec(played)?.[1] ?? 'unknown';
  const heard = [...played.matchAll(/([\d.]+) s ([^ ;]+) \(/g)].map((m) => ({
    phase: 'question',
    t: Number(m[1]),
    notes: m[2].split('+').map((n) => n.replace(/\(.*$/, '')),
    dur: null,
    instrument: instrument.split(',')[0].trim(),
  }));
  return {
    v: 1, id: String(i + 1), session_id: 's', at: '', index: i + 1, mode: 'lesson',
    lesson: { id: v.lesson, name: v.lesson, type: v.lesson?.startsWith('int_') ? 'interval' : v.tonic && /^[1-7]$/.test(v.item ?? '') ? 'scale_degree' : 'other', course: 'ear' },
    key: v.tonic ? { tonic: v.tonic, scale: v.scale ?? 'major' } : null,
    step: v.step ? { at: Number(v.step), of: 3 } : null,
    asked: {
      prompt: '', options: [], item: v.item, root: '', correct: v.correct,
      presentation: v.pres ?? undefined, direction: v.dir ?? undefined,
      detail: v.semis !== null ? { acoustic: { kind: v.lesson === 'found_higher_lower' ? 'higher_lower' : v.lesson === 'found_consonance' ? 'consonance' : 'other', semis: Number(v.semis) } } : undefined,
    },
    answer: { given: v.given, right: /^(true|1)$/i.test(v.right ?? ''), ms: v.ms === null ? null : Number(v.ms), replays: Number(v.replays ?? 0), after_sound_ms: v.after === null ? null : Number(v.after) },
    heard,
    settings: { instrument: '', speed: 1, drone: false, notation: '' },
    check: { checked: false, problems: [] },
  };
});
console.log(JSON.stringify(traces));
