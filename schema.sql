-- Two sleepy pups: tables and access rules.
-- Only people with a row in profiles can see or save anything. The website can't
-- add profile rows, so a stranger who makes a login still gets nothing.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  pup text not null unique check (pup in ('biscuit', 'plum')),
  hat text check (hat in ('nightcap', 'daisies', 'beret')),
  blanket text check (blanket in ('gingham', 'patchwork', 'starry')),
  bed text check (bed in ('cloud', 'teacup', 'moon'))
);

create table public.sleep (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  date date not null,
  bed_time time,
  wake_time time,
  nap_minutes smallint not null default 0 check (nap_minutes between 0 and 180 and nap_minutes % 15 = 0),
  mood smallint check (mood between 1 and 4),
  note text not null default '' check (char_length(note) <= 200),
  primary key (user_id, date),
  check ((bed_time is null) = (wake_time is null)),
  check (bed_time is not null or nap_minutes > 0),
  check (bed_time <> wake_time),
  -- Over 14 hours is nearly always an am/pm slip. An earlier wake time means the next day.
  check (
    case when wake_time > bed_time then wake_time - bed_time
         else wake_time - bed_time + interval '24 hours' end <= interval '14 hours'
  )
);

-- Lives outside public so it isn't callable from the website. It runs as its owner
-- because a profiles rule that reads profiles directly would loop.
create schema if not exists private;
grant usage on schema private to authenticated;

create function private.is_member() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = (select auth.uid())) $$;

revoke all on function private.is_member() from public;
grant execute on function private.is_member() to authenticated;

alter table public.profiles enable row level security;
alter table public.sleep enable row level security;

revoke all on public.profiles, public.sleep from anon, authenticated;
grant select on public.profiles, public.sleep to authenticated;
grant update (hat, blanket, bed) on public.profiles to authenticated;
grant insert, update on public.sleep to authenticated;

create policy "members read both profiles" on public.profiles
  for select to authenticated using ((select private.is_member()));
create policy "change your own outfit" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "members read both people's sleep" on public.sleep
  for select to authenticated using ((select private.is_member()));
create policy "log your own sleep" on public.sleep
  for insert to authenticated with check (user_id = (select auth.uid()) and (select private.is_member()));
create policy "edit your own sleep" on public.sleep
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
