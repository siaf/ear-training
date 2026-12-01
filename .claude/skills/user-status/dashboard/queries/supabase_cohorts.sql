-- Supabase: confirmed accounts by the Monday-start week they signed up. Came back = a lesson 20 hours to
-- 8 days after signing up; week 2 = a lesson 8–15 days after.
with u as (
  select u.id, u.created_at, date_trunc('week', u.created_at) as cohort
  from auth.users u
  where u.id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a' and u.email_confirmed_at is not null
    and u.created_at >= '2026-10-26'
)
select cohort::date as cohort_week,
  count(*) as confirmed_signups,
  count(*) filter (where exists (select 1 from public.sessions s where s.user_id = u.id)) as did_a_lesson,
  count(*) filter (where exists (select 1 from public.sessions s where s.user_id = u.id and s.started_at >= u.created_at + interval '20 hours' and s.started_at < u.created_at + interval '8 days')) as came_back_within_7d,
  count(*) filter (where exists (select 1 from public.sessions s where s.user_id = u.id and s.started_at >= u.created_at + interval '8 days' and s.started_at < u.created_at + interval '15 days')) as active_in_week_2,
  round(avg((select count(*) from public.sessions s where s.user_id = u.id and s.started_at < u.created_at + interval '1 day'))::numeric, 1) as lessons_first_24h
from u group by 1 order by 1;
