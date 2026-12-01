-- PostHog, by Monday-start week: the sign-in wall, the plans, checkout and purchases. People, not events.
SELECT toStartOfWeek(timestamp, 1) AS wk,
  uniqIf(person_id, event = 'signin_gate_shown') AS hit_wall,
  uniqIf(person_id, event = 'paywall_viewed') AS saw_plans,
  uniqIf(person_id, event = 'paywall_plan_selected') AS picked_plan,
  uniqIf(person_id, event = 'purchase_started') AS opened_checkout,
  uniqIf(person_id, event = 'fifths_purchase') AS bought
FROM events
WHERE timestamp >= toDateTime('2026-10-26 00:00:00') AND person_id NOT IN (SELECT person_id FROM person_distinct_ids WHERE distinct_id = '31e003ab-f32e-4cd0-b45a-5e355d10aa5a')
GROUP BY wk ORDER BY wk
