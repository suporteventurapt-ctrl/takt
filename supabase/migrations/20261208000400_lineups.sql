-- =====================================================================
--  Takt — Convocatória e Escalação (eventos do tipo 'jogo')
--  Requer as migrações init e events.
-- =====================================================================

-- Estado de publicação da convocatória (só alterável via publish_callup)
alter table public.events add column if not exists callup_published_at timestamptz;
alter table public.events add column if not exists callup_published_by uuid references public.profiles (id) on delete set null;

-- ---------------------------------------------------------------------
-- Convocados: cada linha = convocatória publicada (rascunho vive só na app)
-- ---------------------------------------------------------------------
create table if not exists public.event_callups (
  event_id    uuid not null references public.events (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  team_id     uuid not null references public.teams (id) on delete cascade,
  status      text not null check (status in ('titular', 'suplente')),
  created_at  timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists event_callups_team_idx on public.event_callups (team_id);

-- ---------------------------------------------------------------------
-- Escalação: esquema tático + posições no campo
--   positions = [{ "slot": "gk", "user_id": "<uuid>", "x": 50, "y": 90 }, ...]
--   x/y em % do campo (0–100), y = 0 é a baliza adversária.
-- ---------------------------------------------------------------------
create table if not exists public.event_lineups (
  event_id    uuid primary key references public.events (id) on delete cascade,
  team_id     uuid not null references public.teams (id) on delete cascade,
  formation   text not null default '4-3-3' check (formation in ('4-3-3', '4-4-2', '3-5-2', '4-2-3-1')),
  positions   jsonb not null default '[]'::jsonb check (jsonb_typeof(positions) = 'array' and jsonb_array_length(positions) <= 11),
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid() references public.profiles (id) on delete set null
);

-- ---------------------------------------------------------------------
-- Vestiário: registo de cartões automáticos (UI na próxima etapa)
-- ---------------------------------------------------------------------
create table if not exists public.locker_posts (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams (id) on delete cascade,
  event_id    uuid references public.events (id) on delete cascade,
  kind        text not null check (kind in ('callup')),
  payload     jsonb not null default '{}'::jsonb,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (event_id, kind)
);
create index if not exists locker_posts_team_idx on public.locker_posts (team_id, created_at desc);

-- ---------------------------------------------------------------------
-- Privilégios
-- ---------------------------------------------------------------------
revoke all on public.event_callups, public.event_lineups, public.locker_posts from anon, authenticated;
grant select on public.event_callups, public.event_lineups, public.locker_posts to authenticated;
grant insert (event_id, team_id, formation, positions) on public.event_lineups to authenticated;
-- event_id/team_id incluídos porque o upsert do PostgREST reescreve todas as colunas enviadas;
-- a política de UPDATE garante que continuam a apontar para um jogo da própria equipa.
grant update (event_id, team_id, formation, positions, updated_at, updated_by) on public.event_lineups to authenticated;
-- event_callups e locker_posts: escrita só via publish_callup()

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.event_callups enable row level security;
alter table public.event_lineups enable row level security;
alter table public.locker_posts  enable row level security;

drop policy if exists callups_select on public.event_callups;
create policy callups_select on public.event_callups for select to authenticated
  using (public.is_team_member(team_id));

drop policy if exists lineups_select on public.event_lineups;
create policy lineups_select on public.event_lineups for select to authenticated
  using (public.is_team_member(team_id));

-- Só admins escrevem, e só em jogos da própria equipa
drop policy if exists lineups_insert on public.event_lineups;
create policy lineups_insert on public.event_lineups for insert to authenticated
  with check (
    public.is_team_admin(team_id)
    and exists (select 1 from public.events e where e.id = event_id and e.team_id = event_lineups.team_id and e.event_type = 'jogo')
  );

drop policy if exists lineups_update on public.event_lineups;
create policy lineups_update on public.event_lineups for update to authenticated
  using (public.is_team_admin(team_id))
  with check (
    public.is_team_admin(team_id)
    and exists (select 1 from public.events e where e.id = event_id and e.team_id = event_lineups.team_id and e.event_type = 'jogo')
  );

drop policy if exists locker_posts_select on public.locker_posts;
create policy locker_posts_select on public.locker_posts for select to authenticated
  using (public.is_team_member(team_id));

-- ---------------------------------------------------------------------
-- Publicar convocatória
--   p_callups = [{ "user_id": "<uuid>", "status": "titular" | "suplente" }, ...]
--   Substitui a convocatória anterior, limpa da escalação quem deixou de ser
--   titular e cria/atualiza o cartão do Vestiário.
-- ---------------------------------------------------------------------
create or replace function public.publish_callup(p_event uuid, p_callups jsonb)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_event public.events;
  v_now   timestamptz := now();
  v_tit   int;
  v_sup   int;
begin
  select * into v_event from public.events where id = p_event for update;
  if not found or not public.is_team_admin(v_event.team_id) then
    raise exception 'Apenas admins podem publicar a convocatória.' using errcode = '42501';
  end if;
  if v_event.event_type <> 'jogo' then
    raise exception 'A convocatória só existe em jogos.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(coalesce(p_callups, '[]'::jsonb)) <> 'array' then
    raise exception 'Formato inválido.' using errcode = 'P0001';
  end if;

  delete from public.event_callups where event_id = p_event;

  insert into public.event_callups (event_id, user_id, team_id, status)
  select distinct on ((x ->> 'user_id')::uuid)
    p_event, (x ->> 'user_id')::uuid, v_event.team_id, x ->> 'status'
  from jsonb_array_elements(coalesce(p_callups, '[]'::jsonb)) x
  where x ->> 'status' in ('titular', 'suplente')
    and exists (
      select 1 from public.team_members m
      where m.team_id = v_event.team_id and m.user_id = (x ->> 'user_id')::uuid
    );

  select count(*) filter (where status = 'titular'), count(*) filter (where status = 'suplente')
    into v_tit, v_sup
  from public.event_callups where event_id = p_event;

  update public.events
     set callup_published_at = v_now, callup_published_by = v_uid
   where id = p_event;

  -- Escalação: retira quem já não é titular
  update public.event_lineups l
     set positions = coalesce((
           select jsonb_agg(p)
           from jsonb_array_elements(l.positions) p
           where exists (
             select 1 from public.event_callups c
             where c.event_id = p_event and c.status = 'titular'
               and c.user_id::text = p ->> 'user_id'
           )
         ), '[]'::jsonb),
         updated_at = v_now
   where l.event_id = p_event;

  -- Cartão automático do Vestiário (lido na próxima etapa)
  insert into public.locker_posts (team_id, event_id, kind, payload, created_by, created_at)
  values (
    v_event.team_id, p_event, 'callup',
    jsonb_build_object(
      'title', v_event.title,
      'starts_at', v_event.starts_at,
      'location', v_event.location,
      'titulares', v_tit,
      'suplentes', v_sup,
      'published_at', v_now
    ),
    v_uid, v_now
  )
  on conflict (event_id, kind)
  do update set payload = excluded.payload, created_by = excluded.created_by, created_at = excluded.created_at;

  return v_now;
end;
$$;

revoke execute on function public.publish_callup(uuid, jsonb) from public, anon;
grant execute on function public.publish_callup(uuid, jsonb) to authenticated;

-- Quem sai da equipa sai também das convocatórias/escalações dessa equipa
create or replace function public.cleanup_member_callups()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.event_callups where team_id = old.team_id and user_id = old.user_id;
  update public.event_lineups l
     set positions = coalesce((
           select jsonb_agg(p) from jsonb_array_elements(l.positions) p
           where p ->> 'user_id' is distinct from old.user_id::text
         ), '[]'::jsonb)
   where l.team_id = old.team_id
     and l.positions @> jsonb_build_array(jsonb_build_object('user_id', old.user_id::text));
  return old;
end;
$$;

drop trigger if exists team_members_cleanup_callups on public.team_members;
create trigger team_members_cleanup_callups
  after delete on public.team_members
  for each row execute function public.cleanup_member_callups();

-- ---------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------
do $$ begin
  alter publication supabase_realtime add table public.event_callups;
exception when duplicate_object or undefined_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.event_lineups;
exception when duplicate_object or undefined_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.locker_posts;
exception when duplicate_object or undefined_object then null; end $$;
