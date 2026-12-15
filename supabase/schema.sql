-- ClassPulse School: cloud sync for each teacher's workspace.
-- Run once in the Supabase SQL editor (or as a migration).
-- Each teacher can read and write only their own row.

create table if not exists public.teacher_workspaces (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.teacher_workspaces enable row level security;

drop policy if exists "own workspace: read" on public.teacher_workspaces;
create policy "own workspace: read" on public.teacher_workspaces
  for select to authenticated using ((select auth.uid()) = owner_id);

drop policy if exists "own workspace: insert" on public.teacher_workspaces;
create policy "own workspace: insert" on public.teacher_workspaces
  for insert to authenticated with check ((select auth.uid()) = owner_id);

drop policy if exists "own workspace: update" on public.teacher_workspaces;
create policy "own workspace: update" on public.teacher_workspaces
  for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

drop policy if exists "own workspace: delete" on public.teacher_workspaces;
create policy "own workspace: delete" on public.teacher_workspaces
  for delete to authenticated using ((select auth.uid()) = owner_id);
