-- PostHog: everyone who has finished a lesson, grouped by the week of their first. Came back = finished
-- another on a later day within 7 days of the first; week 2 = finished one 8–14 days after it.
SELECT toStartOfWeek(first_day, 1) AS cohort, count() AS new_learners,
  countIf(arrayExists(d -> d > first_day AND d <= addDays(first_day, 7), days)) AS came_back_within_7d,
  countIf(arrayExists(d -> d > addDays(first_day, 7) AND d <= addDays(first_day, 14), days)) AS active_in_week_2,
  round(avg(n), 1) AS lessons_total_avg
FROM (
  SELECT person_id, min(toDate(timestamp)) AS first_day, groupUniqArray(toDate(timestamp)) AS days, count() AS n
  FROM events
  WHERE event = 'session_completed' AND person_id NOT IN (SELECT person_id FROM person_distinct_ids WHERE distinct_id = '31e003ab-f32e-4cd0-b45a-5e355d10aa5a')
  GROUP BY person_id
)
WHERE first_day >= toDate('2026-10-26')
GROUP BY cohort ORDER BY cohort
