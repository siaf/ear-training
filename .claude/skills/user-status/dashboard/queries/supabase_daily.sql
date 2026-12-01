-- Supabase, last 30 UTC days. Signed-in learners only (lessons sync once someone signs in).
with days as (
  select generate_series((now() at time zone 'utc')::date - 29, (now() at time zone 'utc')::date, interval '1 day')::date as d
)
select d as day,
  (select count(*) from auth.users u where (u.created_at at time zone 'utc')::date = d and u.id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a') as signups,
  (select count(*) from auth.users u where (u.created_at at time zone 'utc')::date = d and u.email_confirmed_at is not null and u.id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a') as confirmed,
  (select count(distinct s.user_id) from public.sessions s where (s.started_at at time zone 'utc')::date = d and s.user_id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a') as learners,
  (select count(*) from public.sessions s where (s.started_at at time zone 'utc')::date = d and s.user_id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a') as lessons_synced,
  (select count(distinct s.user_id) from public.sessions s join auth.users u on u.id = s.user_id
     where (s.started_at at time zone 'utc')::date = d and (u.created_at at time zone 'utc')::date < d and s.user_id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a') as returning_learners
from days order by d;
