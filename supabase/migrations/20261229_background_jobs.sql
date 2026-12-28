-- Background job queue (reliability batch, 2026-12-29).
-- Run once in Supabase SQL editor. Until it runs, /api/jobs returns
-- 501 and the app falls back to the direct synchronous import.
create table if not exists public.background_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'done', 'failed')),
  input jsonb not null default '{}'::jsonb,
  result jsonb,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists background_jobs_user_created_idx
  on public.background_jobs (user_id, created_at desc);

alter table public.background_jobs enable row level security;

drop policy if exists "Users can read their own jobs" on public.background_jobs;
create policy "Users can read their own jobs"
  on public.background_jobs for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own jobs" on public.background_jobs;
create policy "Users can create their own jobs"
  on public.background_jobs for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- Status/result updates happen server-side with the service role only.
revoke all on public.background_jobs from anon;
grant select, insert on public.background_jobs to authenticated;
