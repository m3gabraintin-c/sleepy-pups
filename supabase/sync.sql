-- The shared jar for two phones. There is no login: each jar has a long random code in its
-- private link, and the only thing the website can call is pups_sync with that code.
-- The table is outside the schemas the website can reach, and stores a hash of the code.

create schema if not exists private;

create table private.pup_items (
  jar bytea not null,
  kind text not null check (kind in ('entry', 'profile', 'sleeping', 'note')),
  id text not null check (char_length(id) between 1 and 40),
  value jsonb not null check (pg_column_size(value) <= 2000),
  stamp bigint not null,                 -- when the phone made the change, in ms; newest wins
  seen timestamptz not null default now(), -- when it arrived here, so phones only fetch what's new
  primary key (jar, kind, id)
);
alter table private.pup_items enable row level security;

-- Saves the newer of each change, then returns what arrived since last time.
create function public.pups_sync(secret text, changes jsonb default '[]', since timestamptz default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  key bytea;
  started timestamptz := clock_timestamp();
begin
  if secret is null or secret !~ '^[A-Za-z0-9_-]{32}$' then raise exception 'bad code'; end if;
  if jsonb_typeof(changes) is distinct from 'array' or jsonb_array_length(changes) > 1000 then
    raise exception 'bad changes';
  end if;
  key := sha256(convert_to(secret, 'UTF8'));

  if jsonb_array_length(changes) > 0 then
    -- Limits, so a stranger can't fill the database from the public website.
    if not exists (select 1 from private.pup_items where jar = key)
       and (select count(distinct jar) from private.pup_items) >= 50 then
      raise exception 'no room for more jars';
    end if;
    insert into private.pup_items as item (jar, kind, id, value, stamp, seen)
    select key, c ->> 'kind', c ->> 'id', c -> 'value', (c ->> 'at')::bigint, started
    from jsonb_array_elements(changes) as c
    on conflict (jar, kind, id) do update
      set value = excluded.value, stamp = excluded.stamp, seen = excluded.seen
      where excluded.stamp > item.stamp;
    if (select count(*) from private.pup_items where jar = key) > 4000 then
      raise exception 'jar is full';
    end if;
  end if;

  return jsonb_build_object('now', started, 'items', coalesce((
    select jsonb_agg(jsonb_build_object('kind', kind, 'id', id, 'value', value, 'at', stamp))
    from private.pup_items
    -- A minute of overlap covers a save that was still in flight last time.
    where jar = key and (since is null or seen > since - interval '1 minute')
  ), '[]'::jsonb));
end $$;

revoke all on function public.pups_sync(text, jsonb, timestamptz) from public, authenticated;
grant execute on function public.pups_sync(text, jsonb, timestamptz) to anon;
