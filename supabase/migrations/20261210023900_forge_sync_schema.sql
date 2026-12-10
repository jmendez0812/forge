-- FORGE cloud sync schema (applied to the `forge` Supabase project on 2026-12-10).

-- One row per synced local record. data = the full Dexie row (photos: metadata only).
create table public.forge_records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tbl text not null,
  id text not null,
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, tbl, id)
);

create index forge_records_pull_idx on public.forge_records (user_id, updated_at);

alter table public.forge_records enable row level security;

create policy "forge_records_select_own" on public.forge_records
  for select to authenticated using (user_id = (select auth.uid()));
create policy "forge_records_insert_own" on public.forge_records
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "forge_records_update_own" on public.forge_records
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "forge_records_delete_own" on public.forge_records
  for delete to authenticated using (user_id = (select auth.uid()));

-- Server-assigned modification time drives the pull cursor (clients can't skew it).
create or replace function public.forge_records_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

create trigger forge_records_touch
  before insert or update on public.forge_records
  for each row execute function public.forge_records_touch();

-- Private photo bucket; objects live under <user_id>/<photo_id>.
insert into storage.buckets (id, name, public)
values ('forge-photos', 'forge-photos', false)
on conflict (id) do nothing;

create policy "forge_photos_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'forge-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "forge_photos_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'forge-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "forge_photos_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'forge-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "forge_photos_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'forge-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
