// Writes the dashboard's store documents into docs/, ready for one ArtifactData batch:
// dash/meta, datasets/<id> (pointing at this check's uploads in uploads.json) and files/index.html.
// Run after build.mjs and after uploading data/*.json: node .claude/skills/user-status/dashboard/docs.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const uploads = JSON.parse(readFileSync(join(here, 'uploads.json'), 'utf8'));
const ranAt = readFileSync(join(here, 'raw/ran_at.txt'), 'utf8').trim();
const by = 'Claude Code user check (user-status skill)';
const schedule = 'Rebuilt at each user check: queries in .claude/skills/user-status/dashboard/queries, built by build.mjs.';

const DATASETS = {
  weekly: ['This week against last week', 'Headline figures for the last 7×24 hours and the 7×24 hours before, from PostHog and Supabase.'],
  daily: ['Day by day, last 30 days', 'People per UTC day from PostHog, with sign-ups, signed-in learners and learners who came back from Supabase.'],
  lessons: ['Lessons: starts, finishes and quits', 'Last 7 days per lesson from PostHog, with signed-in learners’ average accuracy from Supabase.'],
  sources: ['Where visitors came from', 'People arriving on fifths.io from another site in the last 7 days, by referrer or utm_source (PostHog).'],
  singing: ['Singing lessons and the microphone', 'Per UTC day: singers, microphone failures and how each singing question ended (PostHog sing_attempt).'],
  errors: ['Open Sentry errors', 'Unresolved issues in Sentry project fifths-web seen in the last 7 days.'],
  checks: ['Log of user checks', 'One row per user check, its window and headline numbers, from the skill’s history.md.'],
  growth: ['Growth by week', 'Weekly new learners, activation, retention cohorts, habit learners and the path to paying (PostHog), with sign-up cohorts (Supabase).'],
  channels: ['Channels by first source', 'Last 28 days: people by the site that first brought them, and how far they got (PostHog).'],
  wall: ['The sign-in wall', 'Last 30 days: people who met the sign-in wall after two lessons, and what they did next (PostHog).'],
  watch: ['What we’re watching', 'What each recent change should move and where it stood before, kept by the user check.'],
};

const docs = [];
docs.push({ collection: 'dash', doc_id: 'meta', data: { title: 'Fifths learner pulse', lang: 'en' } });
for (const [id, [title, description]] of Object.entries(DATASETS)) {
  if (!uploads[id]) throw new Error(`no upload for ${id}`);
  docs.push({
    collection: 'datasets', doc_id: id,
    data: {
      title, description,
      source: { kind: 'file', url: uploads[id], name: `${id}.json`, format: 'json' },
      updated: { at: ranAt, by },
      schedule,
      staleAfterHours: 96,
    },
  });
}
docs.push({ collection: 'files', doc_id: 'index.html', data: { text: readFileSync(join(here, 'index.html'), 'utf8') } });

mkdirSync(join(here, 'docs'), { recursive: true });
for (const d of docs) writeFileSync(join(here, 'docs', `${d.collection}__${d.doc_id}.json`), JSON.stringify(d.data, null, 1));
console.log(docs.map((d) => `${d.collection}/${d.doc_id} -> docs/${d.collection}__${d.doc_id}.json`).join('\n'));
