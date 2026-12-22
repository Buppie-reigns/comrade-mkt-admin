-- COMRADE MKT admin activity log
-- Run once in Supabase SQL Editor. This records actions performed in the CEO portal.
create table if not exists public.admin_activity_logs (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid not null references auth.users(id) on delete restrict,
 action text not null check (char_length(action) between 2 and 80),
 target_type text not null check (char_length(target_type) between 2 and 80),
 target_id text,
 summary text not null check (char_length(summary) between 2 and 500),
 metadata jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists admin_activity_logs_created_idx on public.admin_activity_logs(created_at desc);
create index if not exists admin_activity_logs_actor_idx on public.admin_activity_logs(actor_id,created_at desc);
alter table public.admin_activity_logs enable row level security;
grant select,insert on public.admin_activity_logs to authenticated;
drop policy if exists "Admins read activity logs" on public.admin_activity_logs;
create policy "Admins read activity logs" on public.admin_activity_logs for select to authenticated using (exists(select 1 from public.admin_users a where a.id=auth.uid()));
drop policy if exists "Admins write activity logs" on public.admin_activity_logs;
create policy "Admins write activity logs" on public.admin_activity_logs for insert to authenticated with check (actor_id=auth.uid() and exists(select 1 from public.admin_users a where a.id=auth.uid()));
