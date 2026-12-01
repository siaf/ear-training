-- PostHog: people grouped by the week they first opened the app, and what they did in their first 7 days.
WITH firsts AS (
  SELECT person_id, min(timestamp) AS first_app FROM events
  WHERE properties.$host = 'app.fifths.io' AND person_id NOT IN (SELECT person_id FROM person_distinct_ids WHERE distinct_id = '31e003ab-f32e-4cd0-b45a-5e355d10aa5a')
  GROUP BY person_id
)
SELECT toStartOfWeek(f.first_app, 1) AS wk, uniq(f.person_id) AS new_app_visitors,
  uniqIf(e.person_id, e.event = 'session_started') AS started_lesson,
  uniqIf(e.person_id, e.event = 'session_completed') AS finished_1,
  uniqIf(e.person_id, e.event = 'signin_gate_shown') AS hit_signin_wall,
  uniqIf(e.person_id, e.event = 'account_confirmed') AS signed_up
FROM firsts f
LEFT JOIN events e ON e.person_id = f.person_id AND e.timestamp >= f.first_app AND e.timestamp < f.first_app + INTERVAL 7 DAY
  AND e.event IN ('session_started', 'session_completed', 'signin_gate_shown', 'account_confirmed')
WHERE f.first_app >= toDateTime('2026-10-26 00:00:00')
GROUP BY wk ORDER BY wk
