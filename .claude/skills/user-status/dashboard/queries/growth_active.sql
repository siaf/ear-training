-- PostHog, by Monday-start week from 26 Oct: people who finished a lesson, and those who did on 2+ different days (the habit).
SELECT wk, count() AS active_learners, countIf(days >= 2) AS habit_learners, sum(lessons) AS lessons
FROM (
  SELECT toStartOfWeek(timestamp, 1) AS wk, person_id, uniq(toDate(timestamp)) AS days, count() AS lessons
  FROM events
  WHERE event = 'session_completed' AND timestamp >= toDateTime('2026-10-26 00:00:00')
    AND person_id NOT IN (SELECT person_id FROM person_distinct_ids WHERE distinct_id = '31e003ab-f32e-4cd0-b45a-5e355d10aa5a')
  GROUP BY wk, person_id
)
GROUP BY wk ORDER BY wk
