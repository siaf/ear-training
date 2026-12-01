// Builds the Learner Pulse dashboard's data files from one user check's query results.
//
//   raw/*.psv   PostHog execute-sql answers, pasted as they come (pipe-separated, header first)
//   raw/*.json  Supabase answers (the array) and Sentry issues
//   raw/ran_at.txt  when the queries ran (ISO, UTC)
//   checks.json, watch.json  kept by hand, one entry added or changed per check
//
// Writes data/<dataset>.json as {rows, meta}. Aggregates only: no names, emails or ids.
// Run from anywhere: node .claude/skills/user-status/dashboard/build.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '../../../..');
const read = (p) => readFileSync(join(here, p), 'utf8');
const json = (p) => JSON.parse(read(p));
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

function psv(p) {
  const [head, ...lines] = read(p).trim().split('\n');
  const cols = head.split('|');
  return lines.map((l) => {
    const cells = l.split('|');
    return Object.fromEntries(cols.map((c, i) => [c, /^-?\d+(\.\d+)?$/.test(cells[i]) ? Number(cells[i]) : cells[i]]));
  });
}

const ranAt = read('raw/ran_at.txt').trim();
const self = read('build.mjs');
const query = (name, lang = 'sql') => ({ label: `queries/${name}`, value: read(`queries/${name}`), type: 'code', lang });
const meta = (...queries) => [
  { label: 'Ran', value: ranAt },
  { label: 'Leaves out', value: "The owner's own account (matched by its Supabase id)." },
  ...queries,
  { label: 'build.mjs', value: self, type: 'code', lang: 'javascript' },
];
const out = (name, rows, m) => {
  writeFileSync(join(here, 'data', `${name}.json`), JSON.stringify({ rows, meta: m }, null, 1) + '\n');
  console.log(`data/${name}.json  ${rows.length} rows`);
};

// Lesson names from the curriculum files, so the page says "Match the Pitch", not voice_match_pitch.
const names = {};
for (const f of readdirSync(join(repo, 'src')).filter((f) => /^curriculum.*\.ts$/.test(f) && !f.includes('.test.'))) {
  const src = readFileSync(join(repo, 'src', f), 'utf8');
  for (const m of src.matchAll(/id:\s*['"]([^'"]+)['"],\s*\n\s*name:\s*(['"])(.+?)\2/g)) names[m[1]] = m[3];
}

// This week against last week.
const ph = psv('raw/posthog_weekly.psv')[0];
const sb = json('raw/supabase_weekly.json')[0];
const week = [
  ['signups', 'Sign-ups', sb, 'up', 'Supabase'],
  ['learners', 'Signed-in learners with a lesson', sb, 'up', 'Supabase'],
  ['returning_learners', 'Learners who came back', sb, 'up', 'Supabase'],
  ['lessons_synced', 'Lessons by signed-in learners', sb, 'up', 'Supabase'],
  ['site_visitors', 'People on fifths.io', ph, 'up', 'PostHog'],
  ['app_visitors', 'People in the app', ph, 'up', 'PostHog'],
  ['finished_lesson', 'People who finished a lesson', ph, 'up', 'PostHog'],
  ['lessons_completed', 'Lessons finished', ph, 'up', 'PostHog'],
  ['saw_plans', 'Saw the plans', ph, 'up', 'PostHog'],
  ['started_checkout', 'Opened checkout', ph, 'up', 'PostHog'],
  ['bought', 'Bought Pro', ph, 'up', 'PostHog'],
].map(([metric, label, src, better, source]) => ({
  metric, label, this_week: num(src[`${metric}_this`]), last_week: num(src[`${metric}_last`]), better, source, ran_at: ranAt,
}));
week.push({ metric: 'accounts_total', label: 'Accounts in total', this_week: num(sb.accounts_total), last_week: null, better: 'up', source: 'Supabase', ran_at: ranAt });
out('weekly', week, meta(query('posthog_weekly.sql'), query('supabase_weekly.sql')));

// Day by day, PostHog and Supabase side by side.
const sbDaily = Object.fromEntries(json('raw/supabase_daily.json').map((r) => [r.day, r]));
const daily = psv('raw/posthog_daily.psv').map((r) => {
  const s = sbDaily[r.day] ?? {};
  return {
    day: r.day,
    site_visitors: r.site_visitors, app_visitors: r.app_visitors, deep_linked: r.deep_linked,
    started_lesson: r.started_lesson, finished_lesson: r.finished_lesson, lessons_completed: r.lessons_completed,
    saw_plans: r.saw_plans, started_checkout: r.started_checkout, bought: r.bought,
    signups: num(s.signups), confirmed: num(s.confirmed), learners: num(s.learners),
    lessons_synced: num(s.lessons_synced), returning_learners: num(s.returning_learners),
  };
});
out('daily', daily, meta(query('posthog_daily.sql'), query('supabase_daily.sql')));

// Where people quit, with signed-in learners' accuracy.
const acc = Object.fromEntries(json('raw/supabase_lessons.json').map((r) => [r.lesson_id, r]));
const lessons = psv('raw/posthog_lessons.psv')
  .filter((r) => r.lesson_id && r.started >= 3)
  .map((r) => ({
    lesson_id: r.lesson_id,
    lesson: names[r.lesson_id] ?? r.lesson_id,
    started: r.started,
    completed: r.completed,
    finish_rate: r.started ? Math.min(1, r.completed / r.started) : null,
    quit: r.quit,
    quitters: r.quitters,
    avg_accuracy: num(acc[r.lesson_id]?.avg_accuracy),
  }))
  .sort((a, b) => b.quit - a.quit || b.started - a.started);
out('lessons', lessons, meta(query('posthog_lessons.sql'), query('supabase_lessons.sql')));

const tidy = (s) => (s === 'google' ? 'Google (tagged)' : s.replace(/^www\./, '').replace(/^com\.google\.android\.googlequicksearchbox$/, 'Google app (Android)'));
out('sources', psv('raw/posthog_sources.psv').map((r) => ({ source: tidy(r.source), people: r.people })), meta(query('posthog_sources.sql')));

out('singing', psv('raw/posthog_singing.psv'), meta(query('posthog_singing.sql')));

out('errors', json('raw/sentry_issues.json').map((i) => ({
  issue: i.shortId, title: i.title, where: i.culprit, events: i.occurrences, people: i.usersImpacted,
  first_seen: i.firstSeen.slice(0, 10), last_seen: i.lastSeen.slice(0, 10),
})), [{ label: 'Ran', value: ranAt }, { label: 'Search', value: 'Sentry fifths-web: is:unresolved, seen in the last 7 days' }]);

out('checks', json('checks.json'), [{ label: 'From', value: '.claude/skills/user-status/history.md, one row per user check' }]);
out('watch', json('watch.json'), [{ label: 'From', value: 'Kept by the user check: what each recent change should move' }]);
