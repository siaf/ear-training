-- One row per question a signed-in learner met: what played, what was asked, what they
-- answered (src/lib/questionTrace.ts). Written by the app's sync (src/lib/syncEngine.ts),
-- removed with the account (functions/api/delete-account.js) or by "reset progress".
create table if not exists public.question_traces (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  session_id text not null,
  level_id text not null,
  correct boolean,
  asked_at timestamptz not null,
  trace jsonb not null,
  text text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists question_traces_level_idx on public.question_traces (level_id, asked_at);
create index if not exists question_traces_user_time_idx on public.question_traces (user_id, asked_at);

alter table public.question_traces enable row level security;

create policy question_traces_select_own on public.question_traces
  for select using ((select auth.uid()) = user_id);
create policy question_traces_insert_own on public.question_traces
  for insert with check ((select auth.uid()) = user_id);
create policy question_traces_delete_own on public.question_traces
  for delete using ((select auth.uid()) = user_id);
