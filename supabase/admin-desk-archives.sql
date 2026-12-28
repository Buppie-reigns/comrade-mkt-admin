-- Per-admin personal desk archive. Does not delete source records.
create table if not exists public.admin_desk_archives (
 id uuid primary key default gen_random_uuid(),
 admin_id uuid not null references auth.users(id) on delete cascade,
 item_type text not null check (item_type in ('listing','profile_report','suspension_appeal')),
 item_id uuid not null,
 created_at timestamptz not null default now(),
 unique (admin_id,item_type,item_id)
);
alter table public.admin_desk_archives enable row level security;

-- Supabase does not automatically grant table privileges to authenticated users.
-- RLS policies still restrict these permissions to the signed-in CEO/admin's own rows.
grant select, insert, delete on table public.admin_desk_archives to authenticated;
drop policy if exists "Admins read own desk archives" on public.admin_desk_archives;
create policy "Admins read own desk archives" on public.admin_desk_archives for select to authenticated
using (admin_id=auth.uid() and exists(select 1 from public.admin_users a where a.id=auth.uid()));
drop policy if exists "Admins create own desk archives" on public.admin_desk_archives;
create policy "Admins create own desk archives" on public.admin_desk_archives for insert to authenticated
with check (admin_id=auth.uid() and exists(select 1 from public.admin_users a where a.id=auth.uid()));
drop policy if exists "Admins remove own desk archives" on public.admin_desk_archives;
create policy "Admins remove own desk archives" on public.admin_desk_archives for delete to authenticated
using (admin_id=auth.uid() and exists(select 1 from public.admin_users a where a.id=auth.uid()));
