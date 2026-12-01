-- Supabase, last 7×24 hours: signed-in learners' average accuracy by lesson.
select level_id as lesson_id, count(*) as synced_runs, round(avg(accuracy)::numeric, 0) as avg_accuracy
from public.sessions
where started_at >= now() - interval '7 days' and user_id <> '31e003ab-f32e-4cd0-b45a-5e355d10aa5a'
group by 1 order by 2 desc;
