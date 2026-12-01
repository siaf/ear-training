-- PostHog, last 30 days: everyone who met the sign-in wall, and what they did after it.
WITH wall AS (
  SELECT person_id, min(timestamp) AS t FROM events
  WHERE event = 'signin_gate_shown' AND timestamp >= now() - INTERVAL 30 DAY AND person_id NOT IN (SELECT person_id FROM person_distinct_ids WHERE distinct_id = '31e003ab-f32e-4cd0-b45a-5e355d10aa5a')
  GROUP BY person_id
)
SELECT count() AS hit_wall, countIf(signed > 0) AS signed_up_after,
  countIf(signed = 0 AND later_lessons > 0) AS kept_going_without, countIf(signed = 0 AND later_lessons = 0) AS left_at_wall
FROM (
  SELECT w.person_id, countIf(e.event = 'account_confirmed') AS signed, countIf(e.event = 'session_completed') AS later_lessons
  FROM wall w LEFT JOIN events e ON e.person_id = w.person_id AND e.timestamp > w.t AND e.event IN ('account_confirmed', 'session_completed')
  GROUP BY w.person_id
)
