-- Supabase, the last 7×24 hours against the 7×24 hours before. A returning learner did a lesson
-- in the window and signed up before it started.
select
  (select count(*) from auth.users where created_at >= now() - interval '7 days' and id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a') as signups_this,
  (select count(*) from auth.users where created_at >= now() - interval '14 days' and created_at < now() - interval '7 days' and id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a') as signups_last,
  (select count(distinct user_id) from public.sessions where started_at >= now() - interval '7 days' and user_id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a') as learners_this,
  (select count(distinct user_id) from public.sessions where started_at >= now() - interval '14 days' and started_at < now() - interval '7 days' and user_id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a') as learners_last,
  (select count(*) from public.sessions where started_at >= now() - interval '7 days' and user_id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a') as lessons_synced_this,
  (select count(*) from public.sessions where started_at >= now() - interval '14 days' and started_at < now() - interval '7 days' and user_id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a') as lessons_synced_last,
  (select count(distinct s.user_id) from public.sessions s join auth.users u on u.id = s.user_id
     where s.started_at >= now() - interval '7 days' and u.created_at < now() - interval '7 days' and s.user_id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a') as returning_learners_this,
  (select count(distinct s.user_id) from public.sessions s join auth.users u on u.id = s.user_id
     where s.started_at >= now() - interval '14 days' and s.started_at < now() - interval '7 days' and u.created_at < now() - interval '14 days' and s.user_id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a') as returning_learners_last,
  (select count(*) from auth.users where id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a') as accounts_total;
