-- Long Conquest. The database stores accounts and timestamped orders; every screen replays them.
create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 2 and 18),
  banned boolean not null default false
);
create unique index profiles_name on public.profiles (lower(name));
create table public.world (
  id int primary key default 12 check (id = 1),
  season bigint not null,
  speed int not null default 12 check (speed in (1,12,60)),
  owner uuid references auth.users on delete set null,
  hall jsonb not null default '[]'
);
insert into public.world (season) values ((extract(epoch from now())*1000)::bigint);
create table public.orders (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  season bigint not null,
  t timestamptz not null default now(),
  body jsonb not null check (jsonb_typeof(body) = 'object' and pg_column_size(body) < 2000),
  to_user uuid
);
create index orders_season on public.orders (season, id);
create index orders_user on public.orders (user_id, season);

alter table public.profiles enable row level security;
alter table public.world enable row level security;
alter table public.orders enable row level security;
revoke all on public.profiles, public.world, public.orders from anon, authenticated;
grant select on public.profiles, public.world, public.orders to authenticated;
grant insert (season, body) on public.orders to authenticated;
create policy read_profiles on public.profiles for select to authenticated using (true);
create policy read_world on public.world for select to authenticated using (true);
-- private messages are only readable by the two people in them
create policy read_orders on public.orders for select to authenticated
  using (to_user is null or to_user = (select auth.uid()) or user_id = (select auth.uid()));
create policy add_orders on public.orders for insert to authenticated
  with check (user_id = (select auth.uid()));

-- the server, not the player's device, decides who sent an order and when
create function public.stamp_order() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.user_id := auth.uid();
  new.t := clock_timestamp();
  new.to_user := null;
  if new.body->>'k' = 'chat' and coalesce(new.body->>'who','') <> '' then new.to_user := (new.body->>'who')::uuid; end if;
  if not exists (select 1 from public.profiles p where p.user_id = new.user_id and not p.banned) then raise exception 'You cannot play on this account'; end if;
  if new.season is distinct from (select season from public.world where id = 1) then raise exception 'The season changed. Reload.'; end if;
  if (select count(*) from public.orders o where o.user_id = new.user_id and o.season = new.season) >= 5000 then raise exception 'Order limit reached for this season'; end if;
  if (select count(*) from public.orders o where o.user_id = new.user_id and o.t > now() - interval '1 minute') >= 60 then raise exception 'Slow down'; end if;
  return new;
end $$;
create trigger stamp_order before insert on public.orders for each row execute function public.stamp_order();

-- first account to pick a name runs the world
create function public.set_name(new_name text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.profiles (user_id, name) values (auth.uid(), trim(new_name))
    on conflict (user_id) do update set name = excluded.name;
  update public.world set owner = auth.uid() where id = 1 and owner is null;
end $$;
create function public.new_season(new_speed int, winner text) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.world set
    season = (extract(epoch from clock_timestamp())*1000)::bigint,
    speed = new_speed,
    hall = case when coalesce(winner,'') = '' then hall else (jsonb_build_array(left(winner,80)) || hall) end
  where id = 1 and owner = auth.uid();
  if not found then raise exception 'Only the world owner can do that'; end if;
end $$;
create function public.set_ban(target uuid, is_banned boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.world where id = 1 and owner = auth.uid()) then raise exception 'Only the world owner can do that'; end if;
  update public.profiles set banned = is_banned where user_id = target and target <> auth.uid();
end $$;
create function public.server_now() returns bigint language sql stable set search_path = '' as $$ select (extract(epoch from clock_timestamp())*1000)::bigint $$;
revoke execute on function public.set_name(text), public.new_season(int,text), public.set_ban(uuid,boolean), public.stamp_order() from public, anon;
grant execute on function public.set_name(text), public.new_season(int,text), public.set_ban(uuid,boolean) to authenticated;

-- block common throwaway email services
create function public.block_throwaway() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if split_part(lower(new.email),'@',2) = any (array['mailinator.com','guerrillamail.com','10minutemail.com','tempmail.com','temp-mail.org','yopmail.com','trashmail.com','sharklasers.com','getnada.com','dispostable.com','maildrop.cc','throwawaymail.com','fakeinbox.com','mintemail.com','emailondeck.com','moakt.com','tempail.com','mohmal.com','1secmail.com','guerrillamailblock.com']) then
    raise exception 'Use a real email address';
  end if;
  return new;
end $$;
revoke execute on function public.block_throwaway() from public, anon, authenticated;
create trigger block_throwaway before insert on auth.users for each row execute function public.block_throwaway();

alter publication supabase_realtime add table public.orders, public.world, public.profiles;
