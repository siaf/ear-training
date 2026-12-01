-- PostHog, the last 7×24 hours ("this") against the 7×24 hours before ("last"). Distinct people.
SELECT
  uniqIf(person_id, properties.$host = 'fifths.io' AND timestamp >= now() - INTERVAL 7 DAY) AS site_visitors_this,
  uniqIf(person_id, properties.$host = 'fifths.io' AND timestamp < now() - INTERVAL 7 DAY) AS site_visitors_last,
  uniqIf(person_id, properties.$host = 'app.fifths.io' AND timestamp >= now() - INTERVAL 7 DAY) AS app_visitors_this,
  uniqIf(person_id, properties.$host = 'app.fifths.io' AND timestamp < now() - INTERVAL 7 DAY) AS app_visitors_last,
  uniqIf(person_id, event = 'session_completed' AND timestamp >= now() - INTERVAL 7 DAY) AS finished_lesson_this,
  uniqIf(person_id, event = 'session_completed' AND timestamp < now() - INTERVAL 7 DAY) AS finished_lesson_last,
  countIf(event = 'session_completed' AND timestamp >= now() - INTERVAL 7 DAY) AS lessons_completed_this,
  countIf(event = 'session_completed' AND timestamp < now() - INTERVAL 7 DAY) AS lessons_completed_last,
  uniqIf(person_id, event = 'paywall_viewed' AND timestamp >= now() - INTERVAL 7 DAY) AS saw_plans_this,
  uniqIf(person_id, event = 'paywall_viewed' AND timestamp < now() - INTERVAL 7 DAY) AS saw_plans_last,
  uniqIf(person_id, event = 'purchase_started' AND timestamp >= now() - INTERVAL 7 DAY) AS started_checkout_this,
  uniqIf(person_id, event = 'purchase_started' AND timestamp < now() - INTERVAL 7 DAY) AS started_checkout_last,
  uniqIf(person_id, event = 'fifths_purchase' AND timestamp >= now() - INTERVAL 7 DAY) AS bought_this,
  uniqIf(person_id, event = 'fifths_purchase' AND timestamp < now() - INTERVAL 7 DAY) AS bought_last
FROM events
WHERE timestamp >= now() - INTERVAL 14 DAY
  AND person_id NOT IN (SELECT person_id FROM person_distinct_ids WHERE distinct_id = '31e003ab-f32e-4cd0-b45a-5e355d10aa5a')
