-- Supabase, accounts since the beginning: one row per month they signed up, and one for all of them ("all").
-- Accounts that were deleted since aren't counted.
select coalesce(to_char(date_trunc('month', u.created_at at time zone 'utc'), 'YYYY-MM'), 'all') as period,
  count(*) as signups, count(u.email_confirmed_at) as confirmed,
  count(*) filter (where exists (select 1 from public.sessions s where s.user_id = u.id)) as with_a_lesson
from auth.users u
where u.id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a' and u.created_at < now()
group by grouping sets ((date_trunc('month', u.created_at at time zone 'utc')), ())
order by period;
