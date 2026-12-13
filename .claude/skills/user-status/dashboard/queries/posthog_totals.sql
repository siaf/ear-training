-- PostHog, everything since tracking began (3 May 2026): one row per month, and one for all of it ("all").
-- People are counted once per row, so months don't add up to "all". Live sites only (no localhost or previews).
WITH m AS (
  SELECT person_id AS p, arrayJoin(['all', formatDateTime(timestamp, '%Y-%m')]) AS period,
    countIf(properties.$host = 'fifths.io') AS site,
    countIf(properties.$host = 'app.fifths.io') AS app,
    countIf(event = 'session_started') AS started,
    countIf(event = 'session_completed') AS lessons,
    uniqIf(toDate(timestamp), event = 'session_completed') AS days,
    countIf(event = 'paywall_viewed') AS plans,
    countIf(event = 'purchase_started') AS checkout,
    countIf(event = 'fifths_purchase') AS bought
  FROM events
  WHERE timestamp >= toDateTime('2026-05-01 00:00:00') AND timestamp < now()
    AND properties.$host IN ('fifths.io', 'app.fifths.io')
    AND person_id NOT IN (SELECT person_id FROM person_distinct_ids WHERE distinct_id = '31e003ab-f32e-4cd0-b45a-5e355d10aa5a')
  GROUP BY p, period
)
SELECT period, countIf(site > 0) AS site_visitors, countIf(app > 0) AS app_visitors, countIf(started > 0) AS started_lesson,
  countIf(lessons > 0) AS finished_lesson, sum(lessons) AS lessons_completed, countIf(days >= 2) AS practised_2_days,
  countIf(plans > 0) AS saw_plans, countIf(checkout > 0) AS started_checkout, countIf(bought > 0) AS bought
FROM m GROUP BY period ORDER BY period
