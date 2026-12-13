-- PostHog, last 28 days: where runs of lessons end.
-- A run is one sitting (no gap over 30 minutes between lesson events) with 3 or more different lessons finished.
-- One row per lesson. ended_* add up over the lessons to every run. "recent" is the last 14 days, "earlier" the 14 before.
-- failed: finished it in the run but never passed. left: never finished it in the run.
-- back_*: started or finished a lesson on a later day within 7 days, only for runs that ended 8 or more days ago.
WITH ev AS (
  SELECT person_id AS p, timestamp AS t, event AS e, toString(properties.level_id) AS l,
    ifNull(toFloat(properties.accuracy), -1) AS acc,
    if(toString(properties.unlocked) IN ('true', '1'), 1, 0) AS unl,
    lagInFrame(timestamp) OVER (PARTITION BY person_id ORDER BY timestamp ASC ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS pt
  FROM events
  WHERE timestamp >= now() - INTERVAL 30 DAY AND timestamp < now()
    AND properties.$host = 'app.fifths.io'
    AND event IN ('session_started', 'session_completed', 'session_abandoned')
    AND person_id NOT IN (SELECT person_id FROM person_distinct_ids WHERE distinct_id = '31e003ab-f32e-4cd0-b45a-5e355d10aa5a')
),
s AS (
  SELECT p, t, e, l, acc, unl,
    sum(if(dateDiff('minute', pt, t) > 30, 1, 0)) OVER (PARTITION BY p ORDER BY t ASC ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS sit
  FROM ev
),
g AS (
  SELECT p, sit, uniqIf(l, e = 'session_completed') AS lessons, argMax(l, t) AS last_l, max(t) AS ended
  FROM s GROUP BY p, sit
  HAVING lessons >= 3 AND ended >= now() - INTERVAL 28 DAY AND ended < now() - INTERVAL 30 MINUTE
),
d AS (SELECT p, groupUniqArray(toDate(t)) AS days FROM s GROUP BY p),
r AS (
  SELECT p, sit, l, countIf(e = 'session_completed') AS fin, maxIf(acc, e = 'session_completed') AS best, max(unl) AS passed
  FROM s GROUP BY p, sit, l
),
x AS (
  SELECT r.l AS lesson_id, r.p AS person, g.last_l = r.l AS ended_here, g.ended >= now() - INTERVAL 14 DAY AS recent,
    multiIf(r.fin = 0, 'left', r.passed = 1 OR r.best >= 80, 'passed', 'failed') AS how,
    g.ended < now() - INTERVAL 8 DAY AS settled,
    arrayExists(y -> y > toDate(g.ended) AND y <= toDate(g.ended) + 7, d.days) AS back
  FROM r JOIN g ON r.p = g.p AND r.sit = g.sit JOIN d ON r.p = d.p
)
SELECT lesson_id,
  count() AS reached,
  countIf(ended_here) AS ended,
  uniqIf(person, ended_here) AS people_ended,
  countIf(ended_here AND how = 'failed') AS ended_failed,
  countIf(ended_here AND how = 'left') AS ended_left,
  countIf(ended_here AND how = 'passed') AS ended_passed,
  countIf(recent) AS reached_recent,
  countIf(recent AND ended_here) AS ended_recent,
  countIf(NOT recent) AS reached_earlier,
  countIf(NOT recent AND ended_here) AS ended_earlier,
  countIf(ended_here AND settled) AS back_of,
  countIf(ended_here AND settled AND back) AS back_7d
FROM x GROUP BY lesson_id ORDER BY ended DESC, reached DESC, lesson_id LIMIT 200
