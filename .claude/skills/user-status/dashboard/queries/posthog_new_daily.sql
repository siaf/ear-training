-- PostHog, last 30 UTC days: people by the day they finished their first lesson ever. Days with none are missing.
SELECT first_day AS day, count() AS new_learners
FROM (
  SELECT person_id, min(toDate(timestamp)) AS first_day FROM events
  WHERE event = 'session_completed'
    AND person_id NOT IN (SELECT person_id FROM person_distinct_ids WHERE distinct_id = '31e003ab-f32e-4cd0-b45a-5e355d10aa5a')
  GROUP BY person_id
)
WHERE first_day >= toDate(now()) - 29
GROUP BY day ORDER BY day
