// Builds the Learner Pulse dashboard's data files from one user check's query results.
//
//   raw/*.psv   PostHog execute-sql answers, pasted as they come (pipe-separated, header first)
//   raw/*.json  Supabase answers (the array) and Sentry issues
//   raw/ran_at.txt  when the queries ran (ISO, UTC)
//   checks.json, watch.json  kept by hand, one entry added or changed per check
//
// Writes data/<dataset>.json as {rows, meta}, then learner-pulse.html: page.html in shell.html with the
// rows and d3 inside, so it opens from disk with no server or network. Aggregates only: no names, emails or ids.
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
const query = (name, lang = 'sql') => ({ label: `queries/${name}`, value: read(`queries/${name}`), type: 'code', lang });
const meta = (...queries) => [
  { label: 'Ran', value: ranAt },
  { label: 'Leaves out', value: "The owner's own account (matched by its Supabase id)." },
  ...queries,
];
const datasets = {};
const out = (name, rows, m) => {
  datasets[name] = rows;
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

// Everything so far, by month and in all ("all").
const sbTotals = Object.fromEntries(json('raw/supabase_totals.json').map((r) => [r.period, r]));
out('totals', psv('raw/posthog_totals.psv').map((r) => {
  const s = sbTotals[r.period] ?? {};
  return { ...r, signups: num(s.signups) ?? 0, confirmed: num(s.confirmed) ?? 0, signed_up_with_lesson: num(s.with_a_lesson) ?? 0 };
}), meta(query('posthog_totals.sql'), query('supabase_totals.sql')));

// Day by day, PostHog and Supabase side by side.
const sbDaily = Object.fromEntries(json('raw/supabase_daily.json').map((r) => [r.day, r]));
const newDaily = Object.fromEntries(psv('raw/posthog_new_daily.psv').map((r) => [r.day, r.new_learners]));
const ranDay = ranAt.slice(0, 10);
const daily = psv('raw/posthog_daily.psv').map((r) => {
  const s = sbDaily[r.day] ?? {};
  return {
    day: r.day,
    // Today is still going: the growth line leaves it out.
    day_complete: r.day < ranDay,
    new_learners: newDaily[r.day] ?? 0,
    site_visitors: r.site_visitors, app_visitors: r.app_visitors, deep_linked: r.deep_linked,
    started_lesson: r.started_lesson, finished_lesson: r.finished_lesson, lessons_completed: r.lessons_completed,
    saw_plans: r.saw_plans, started_checkout: r.started_checkout, bought: r.bought,
    signups: num(s.signups), confirmed: num(s.confirmed), learners: num(s.learners),
    lessons_synced: num(s.lessons_synced), returning_learners: num(s.returning_learners),
  };
});
out('daily', daily, meta(query('posthog_daily.sql'), query('posthog_new_daily.sql'), query('supabase_daily.sql')));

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

// Where runs of 3 or more lessons end, and how. Every run ends at one lesson, so "ended" adds up to all runs.
out('runs', psv('raw/posthog_runs.psv').filter((r) => r.lesson_id).map((r) => ({
  ...r, lesson: names[r.lesson_id] ?? r.lesson_id,
})), meta(query('posthog_runs.sql')));

const tidy = (s) => (s === 'google' ? 'Google (tagged)' : s.replace(/^www\./, '').replace(/^com\.google\.android\.googlequicksearchbox$/, 'Google app (Android)'));
out('sources', psv('raw/posthog_sources.psv').map((r) => ({ source: tidy(r.source), people: r.people })), meta(query('posthog_sources.sql')));

out('singing', psv('raw/posthog_singing.psv'), meta(query('posthog_singing.sql')));

out('errors', json('raw/sentry_issues.json').map((i) => ({
  issue: i.shortId, title: i.title, where: i.culprit, events: i.occurrences, people: i.usersImpacted,
  first_seen: i.firstSeen.slice(0, 10), last_seen: i.lastSeen.slice(0, 10),
})), [{ label: 'Ran', value: ranAt }, { label: 'Search', value: 'Sentry fifths-web: is:unresolved, seen in the last 7 days' }]);

out('checks', json('checks.json'), [{ label: 'From', value: '.claude/skills/user-status/history.md, one row per user check' }]);
out('watch', json('watch.json'), [{ label: 'From', value: 'Kept by the user check: what each recent change should move' }]);

// ---- Growth: weekly trends (Monday-start weeks, UTC) ----
// A week is complete once it has ended; a cohort's "came back within 7 days" is complete a week after
// that, and "week 2" a week after that again. Incomplete ones are drawn faded, never compared.
const DAY = 86400000;
const ranMs = Date.parse(ranAt);
const done = (week, days) => Date.parse(week + 'T00:00:00Z') + days * DAY <= ranMs;
// Whole percentages, so a figure on the page matches its cell exactly.
const rate = (a, b) => (b ? Math.round((100 * a) / b) : null);
const byWeek = (rows, key) => Object.fromEntries(rows.map((r) => [String(r[key]).slice(0, 10), r]));
const active = byWeek(psv('raw/growth_active.psv'), 'wk');
const cohorts = byWeek(psv('raw/growth_cohorts.psv'), 'cohort');
const activation = byWeek(psv('raw/growth_activation.psv'), 'wk');
const money = byWeek(psv('raw/growth_money.psv'), 'wk');
const sbCohorts = byWeek(json('raw/supabase_cohorts.json'), 'cohort_week');
const weeks = [...new Set([...Object.keys(active), ...Object.keys(cohorts), ...Object.keys(activation), ...Object.keys(sbCohorts)])].sort();
const growth = weeks.map((week) => {
  const a = active[week] ?? {}, c = cohorts[week] ?? {}, v = activation[week] ?? {}, m = money[week] ?? {}, s = sbCohorts[week] ?? {};
  return {
    week,
    week_complete: done(week, 7),
    retention_complete: done(week, 14),
    week2_complete: done(week, 21),
    new_learners: num(c.new_learners) ?? 0,
    came_back_7d: num(c.came_back_within_7d) ?? 0,
    came_back_pct: rate(num(c.came_back_within_7d), num(c.new_learners)),
    active_week_2: num(c.active_in_week_2) ?? 0,
    week_2_pct: rate(num(c.active_in_week_2), num(c.new_learners)),
    signups: num(s.confirmed_signups) ?? 0,
    signups_came_back_7d: num(s.came_back_within_7d) ?? 0,
    signups_came_back_pct: rate(num(s.came_back_within_7d), num(s.confirmed_signups)),
    signups_lessons_first_24h: num(s.lessons_first_24h),
    new_app_visitors: num(v.new_app_visitors) ?? 0,
    started_lesson: num(v.started_lesson) ?? 0,
    finished_1: num(v.finished_1) ?? 0,
    activation_pct: rate(num(v.finished_1), num(v.new_app_visitors)),
    active_learners: num(a.active_learners) ?? 0,
    habit_learners: num(a.habit_learners) ?? 0,
    lessons: num(a.lessons) ?? 0,
    hit_wall: num(m.hit_wall) ?? 0,
    saw_plans: num(m.saw_plans) ?? 0,
    picked_plan: num(m.picked_plan) ?? 0,
    opened_checkout: num(m.opened_checkout) ?? 0,
    bought: num(m.bought) ?? 0,
  };
});
out('growth', growth, meta(query('growth_cohorts.sql'), query('growth_activation.sql'), query('growth_active.sql'), query('growth_money.sql'), query('supabase_cohorts.sql')));

const channels = psv('raw/growth_channels.psv')
  .filter((r) => r.people >= 20 && r.first_source !== 'fifths.io')
  .map((r) => ({
    source: r.first_source === '$direct' ? 'direct' : tidy(r.first_source),
    people: r.people, reached_app: r.reached_app, finished_lesson: r.finished_lesson, signed_up: r.signed_up, saw_plans: r.saw_plans,
    reached_app_pct: rate(r.reached_app, r.people), finished_pct: rate(r.finished_lesson, r.people), signed_up_pct: rate(r.signed_up, r.people),
  }));
out('channels', channels, meta(query('growth_channels.sql')));

out('wall', psv('raw/growth_wall.psv'), meta(query('growth_wall.sql')));

// ---- The dashboard itself ----
// Functions as replacements: d3's code holds "$&"-like text that a plain string would expand.
const html = read('shell.html')
  .replace('/*D3*/', () => read('vendor/d3-7.9.0.min.js'))
  .replace('/*DATA*/', () => JSON.stringify(datasets).replace(/</g, '\\u003c'))
  .replace('<!--PAGE-->', () => read('page.html'));
writeFileSync(join(here, 'learner-pulse.html'), html);
console.log(`learner-pulse.html  ${Math.round(html.length / 1024)} KB  open ${join(here, 'learner-pulse.html')}`);
