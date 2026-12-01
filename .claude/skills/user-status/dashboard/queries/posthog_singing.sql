-- PostHog, last 30 UTC days: singing lessons (ids starting voice_), the mic, and sing_attempt outcomes.
SELECT toDate(timestamp) AS day,
  uniqIf(person_id, event = 'session_started' AND startsWith(properties.level_id, 'voice_')) AS singers_started,
  uniqIf(person_id, event = 'session_completed' AND startsWith(properties.level_id, 'voice_')) AS singers_finished,
  uniqIf(person_id, event = 'mic_failed') AS mic_failed_people,
  uniqIf(person_id, event = 'mic_ask_again') AS asked_again_people,
  countIf(event = 'sing_attempt' AND properties.outcome = 'matched') AS questions_matched,
  countIf(event = 'sing_attempt' AND properties.outcome IN ('skipped', 'missed')) AS questions_skipped,
  countIf(event = 'sing_attempt' AND properties.outcome = 'left') AS questions_left
FROM events
WHERE timestamp >= toStartOfDay(now()) - INTERVAL 29 DAY
  AND event IN ('session_started', 'session_completed', 'mic_failed', 'mic_ask_again', 'sing_attempt')
  AND person_id NOT IN (SELECT person_id FROM person_distinct_ids WHERE distinct_id = '31e003ab-f32e-4cd0-b45a-5e355d10aa5a')
GROUP BY day ORDER BY day
