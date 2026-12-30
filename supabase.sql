create table public.darts_records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  path text not null check (length(path) <= 300),
  coll text not null,
  start bigint,
  upd bigint not null,
  data jsonb not null,
  primary key (user_id, path)
);
create index darts_records_coll on public.darts_records (user_id, coll, start);
alter table public.darts_records enable row level security;
revoke all on public.darts_records from anon;
grant select, insert, update on public.darts_records to authenticated;
create policy "eigene lesen" on public.darts_records for select to authenticated using ((select auth.uid()) = user_id);
create policy "eigene anlegen" on public.darts_records for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "eigene aendern" on public.darts_records for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- Ein älterer Stand überschreibt nie einen neueren.
create function public.darts_keep_newer() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.upd < old.upd then return old; end if;
  return new;
end $$;
create trigger darts_keep_newer before update on public.darts_records for each row execute function public.darts_keep_newer();
