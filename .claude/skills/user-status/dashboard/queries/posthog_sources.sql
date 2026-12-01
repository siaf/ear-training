-- PostHog, last 7×24 hours: people arriving on fifths.io from another site, by where they came from.
SELECT coalesce(nullIf(properties.utm_source, ''), nullIf(domain(properties.$referrer), ''), 'direct') AS source,
  uniq(person_id) AS people
FROM events
WHERE timestamp >= now() - INTERVAL 7 DAY
  AND event = '$pageview' AND properties.$host = 'fifths.io'
  AND (properties.$referrer IS NULL OR properties.$referrer NOT LIKE '%fifths.io%')
  AND person_id NOT IN (SELECT person_id FROM person_distinct_ids WHERE distinct_id = '31e003ab-f32e-4cd0-b45a-5e355d10aa5a')
GROUP BY source ORDER BY people DESC LIMIT 12
