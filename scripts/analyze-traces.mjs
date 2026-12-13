// Reads question traces (src/lib/questionTrace.ts) and asks Claude for (1) a learner report:
// strengths, weaknesses with evidence, and a practice plan; (2) gaps in the lessons and the
// teaching approach that the traces show; and, when the folder has a ground-truth.json from
// the simulated learner (e2e/sim/), (3) a check of the report against it.
//
//   node scripts/analyze-traces.mjs <folder with traces.txt>   [--model claude-haiku-5-5]
//
// Credentials: `ant auth login`, or ANTHROPIC_API_KEY. Writes report.json and report.md
// into the folder.

import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

const dir = process.argv[2];
if (!dir) {
  console.error('usage: node scripts/analyze-traces.mjs <folder with traces.txt> [--model <id>]');
  process.exit(1);
}
const modelFlag = process.argv.indexOf('--model');
const MODEL = modelFlag > 0 ? process.argv[modelFlag + 1] : 'claude-haiku-5-5';
const traces = readFileSync(join(dir, 'traces.txt'), 'utf8');
const truthPath = join(dir, 'ground-truth.json');
const truth = existsSync(truthPath) ? JSON.parse(readFileSync(truthPath, 'utf8')) : null;

const ABOUT = `Fifths is an ear-training app. Each paragraph below is one question a learner met, in order:
the lesson, the key, every sound that played (times in seconds from the first sound, notes like C4,
chords joined with +, phases: before the question to set the key, the question, replays, and what
played after answering), the prompt and answer buttons as shown, the answer, whether it was right,
how long it took and how many replays. Some lessons teach in steps (e.g. "step 1 of 3"): Stable or
Unstable goes from a short tune (finished or not?) to the note alone, then the note over the held
home chord; Harmonic 4ths and 5ths goes from one note at a time to both notes together.`;

const client = new Anthropic();

async function ask(schema, system, user) {
  const res = await client.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    system,
    messages: [{ role: 'user', content: user }],
    output_config: { format: zodOutputFormat(schema) },
  });
  if (res.stop_reason === 'refusal') throw new Error('The model declined');
  if (!res.parsed_output) throw new Error(`No parsed output (stop_reason ${res.stop_reason})`);
  return { out: res.parsed_output, usage: res.usage };
}

const Report = z.object({
  summary: z.string().describe('Two or three sentences to the learner, plain and encouraging, no jargon they have not met.'),
  strengths: z.array(z.string()),
  weaknesses: z.array(z.object({
    skill: z.string().describe('What exactly they miss, as specifically as the traces allow (which notes, which step, which sound).'),
    evidence: z.string().describe('Counts and examples from the traces.'),
    confidence: z.enum(['high', 'medium', 'low']),
  })),
  plan: z.array(z.object({
    practice: z.string().describe('A lesson of the app, or a specific way to practise.'),
    why: z.string(),
  })).describe('The next few sessions, in order.'),
});

const Gaps = z.object({
  gaps: z.array(z.object({
    area: z.enum(['lesson design', 'question sound', 'feedback', 'pacing and steps', 'app', 'data we record']),
    issue: z.string(),
    evidence: z.string(),
    suggestion: z.string(),
  })),
});

const Grade = z.object({
  items: z.array(z.object({
    truth: z.string(),
    found: z.enum(['yes', 'partly', 'no']),
    note: z.string(),
  })),
  false_findings: z.array(z.string()).describe('Weaknesses the report claims that the ground truth does not support.'),
});

const t0 = Date.now();
const report = await ask(
  Report,
  `${ABOUT}\n\nYou are the learner's teacher. Work out what they can and can't hear yet, from the evidence only, and what they should practise next. Be specific: name notes, steps and sounds, and quote counts.`,
  `The learner's questions:\n\n${traces}`,
);
const gaps = await ask(
  Gaps,
  `${ABOUT}\n\nYou review the app's teaching, not the learner. From these traces, find where the lessons, the sounds they play, the feedback after a wrong answer, the steps, or the app's flow could be better, and what data is missing to judge that. Only claim what the traces show; say when one learner is too little evidence.`,
  `Questions from one learner:\n\n${traces}`,
);
const grade = truth
  ? await ask(
      Grade,
      'You check a learner report against what is known to be true about the learner. Be strict: "yes" only if the report names the same specific weakness.',
      `Known to be true:\n${truth.map((t) => `- ${t}`).join('\n')}\n\nThe report:\n${JSON.stringify(report.out, null, 1)}`,
    )
  : null;

const usage = [report, gaps, grade].filter(Boolean).reduce((a, r) => ({ input: a.input + r.usage.input_tokens, output: a.output + r.usage.output_tokens }), { input: 0, output: 0 });
const result = { model: MODEL, seconds: Math.round((Date.now() - t0) / 1000), usage, report: report.out, gaps: gaps.out, grade: grade?.out ?? null };
writeFileSync(join(dir, 'report.json'), JSON.stringify(result, null, 1));

const md = [
  `# Learner report (${MODEL})`, '', report.out.summary, '',
  '## Strengths', ...report.out.strengths.map((s) => `- ${s}`), '',
  '## Weaknesses', ...report.out.weaknesses.map((w) => `- **${w.skill}** (${w.confidence}). ${w.evidence}`), '',
  '## Practice plan', ...report.out.plan.map((p, i) => `${i + 1}. **${p.practice}**: ${p.why}`), '',
  '# Gaps in our teaching', ...gaps.out.gaps.map((g) => `- **${g.area}: ${g.issue}** ${g.evidence} *Suggestion:* ${g.suggestion}`), '',
  ...(grade ? ['# Check against the known profile', ...grade.out.items.map((i) => `- ${i.found.toUpperCase()}: ${i.truth} (${i.note})`), ...(grade.out.false_findings.length ? ['', 'Claimed but not true:', ...grade.out.false_findings.map((f) => `- ${f}`)] : [])] : []),
  '', `${usage.input} input and ${usage.output} output tokens, ${result.seconds} s.`,
].join('\n');
writeFileSync(join(dir, 'report.md'), md);
console.log(md);
