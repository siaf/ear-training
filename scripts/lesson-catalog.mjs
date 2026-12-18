// Prints the ear-training lessons in teaching order, as a model would need them to plan a
// learner's next steps: id, name, free or Pro, what it asks, and how it teaches.
//   node scripts/lesson-catalog.mjs > catalog.txt
import { build } from 'esbuild';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outfile = path.join(os.tmpdir(), `fifths-catalog-${process.pid}.mjs`);
await build({
  stdin: { contents: "export { CURRICULUM, TEACHING_ORDER } from './src/curriculum';", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'error',
});
const { CURRICULUM, TEACHING_ORDER } = await import(pathToFileURL(outfile).href);
const byId = new Map(CURRICULUM.map((l) => [l.id, l]));
const lines = TEACHING_ORDER.map((id, i) => {
  const l = byId.get(id);
  if (!l) return null;
  const how = [
    l.stabilityRamp ? 'in 3 steps: a tune, the note alone, the note over the home chord' : '',
    l.brokenFirst ? 'in 2 steps: one note at a time then together, then together only' : '',
    l.itemSteps ? `in ${l.itemSteps.length} steps that add notes: ${l.itemSteps.map((s) => s.line).join(', then ')}` : '',
    l.overTonicChord && !l.stabilityRamp ? `each note over the home chord${l.clearOfChord ? ', never doubling a chord pitch' : ''}` : '',
    l.afterHalfCadence ? 'each note after chords that stop on V (I-IV-ii-V), a new key each question, answers balanced' : '',
    l.intervalPresentation ? l.intervalPresentation : '',
    l.intervalDirection ?? '',
  ].filter(Boolean).join(', ');
  const asks = l.itemGroups ? Object.entries(l.itemGroups).map(([k, v]) => `${k}: ${v.join('/')}`).join('; ') : l.items.join(', ');
  return `${i + 1}. ${l.name} (${l.id}, ${l.tier === 'pro' ? 'Pro' : 'free'}): ${l.description}. Asks: ${asks}.${how ? ` Teaches ${how}.` : ''} Pass mark ${l.unlockRequirement}%.`;
}).filter(Boolean);
console.log(lines.join('\n'));
