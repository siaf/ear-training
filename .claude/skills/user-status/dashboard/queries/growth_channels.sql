-- PostHog, last 28 days: people by the site that first brought them (their first visit ever), and how far they got.
SELECT coalesce(nullIf(person.properties.$initial_utm_source, ''), nullIf(person.properties.$initial_referring_domain, ''), '$direct') AS first_source,
  uniq(person_id) AS people,
  uniqIf(person_id, properties.$host = 'app.fifths.io') AS reached_app,
  uniqIf(person_id, event = 'session_completed') AS finished_lesson,
  uniqIf(person_id, event = 'account_confirmed') AS signed_up,
  uniqIf(person_id, event = 'paywall_viewed') AS saw_plans
FROM events
WHERE timestamp >= now() - INTERVAL 28 DAY AND person_id NOT IN (SELECT person_id FROM person_distinct_ids WHERE distinct_id = '31e003ab-f32e-4cd0-b45a-5e355d10aa5a')
GROUP BY first_source ORDER BY people DESC LIMIT 15
