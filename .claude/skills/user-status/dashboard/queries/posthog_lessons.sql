-- PostHog, last 7×24 hours, by lesson.
SELECT properties.level_id AS lesson_id,
  countIf(event = 'session_started') AS started,
  countIf(event = 'session_completed') AS completed,
  countIf(event = 'session_abandoned') AS quit,
  uniqIf(person_id, event = 'session_abandoned') AS quitters
FROM events
WHERE timestamp >= now() - INTERVAL 7 DAY
  AND event IN ('session_started', 'session_completed', 'session_abandoned')
  AND person_id NOT IN (SELECT person_id FROM person_distinct_ids WHERE distinct_id = '31e003ab-f32e-4cd0-b45a-5e355d10aa5a')
GROUP BY lesson_id ORDER BY started DESC
