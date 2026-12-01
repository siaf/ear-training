-- PostHog, last 30 UTC days. People are counted once per day.
SELECT toDate(timestamp) AS day,
  uniqIf(person_id, properties.$host = 'fifths.io') AS site_visitors,
  uniqIf(person_id, properties.$host = 'app.fifths.io') AS app_visitors,
  uniqIf(person_id, event = 'deep_link_start') AS deep_linked,
  uniqIf(person_id, event = 'session_started') AS started_lesson,
  uniqIf(person_id, event = 'session_completed') AS finished_lesson,
  countIf(event = 'session_completed') AS lessons_completed,
  uniqIf(person_id, event = 'paywall_viewed') AS saw_plans,
  uniqIf(person_id, event = 'purchase_started') AS started_checkout,
  uniqIf(person_id, event = 'fifths_purchase') AS bought
FROM events
WHERE timestamp >= toStartOfDay(now()) - INTERVAL 29 DAY
  AND person_id NOT IN (SELECT person_id FROM person_distinct_ids WHERE distinct_id = '31e003ab-f32e-4cd0-b45a-5e355d10aa5a')
GROUP BY day ORDER BY day
