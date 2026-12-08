-- =====================================================================
--  Takt — Eventos e presenças (RSVP)
--  Requer a migração init (usa is_team_member / is_team_admin).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------
create table if not exists public.events (
  id                          uuid primary key default gen_random_uuid(),
  team_id                     uuid not null references public.teams (id) on delete cascade,
  title                       text not null check (char_length(trim(title)) between 1 and 80),
  event_type                  text not null check (event_type in ('treino', 'jogo', 'reuniao', 'social')),
  starts_at                   timestamptz not null,
  ends_at                     timestamptz not null,
  location                    text check (char_length(location) <= 160),
  description                 text check (char_length(description) <= 2000),
  max_participants            smallint check (max_participants between 1 and 999),
  hide_attendance_for_players boolean not null default false,
  recurrence_group_id         uuid,
  recurrence_rule             text not null default 'none' check (recurrence_rule in ('none', 'weekly', 'biweekly')),
  created_by                  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at                  timestamptz not null default now(),
  check (ends_at > starts_at),
  check ((recurrence_rule = 'none') = (recurrence_group_id is null))
);

create index if not exists events_team_starts_idx on public.events (team_id, starts_at);
create index if not exists events_group_idx on public.events (recurrence_group_id, starts_at) where recurrence_group_id is not null;

-- Uma linha por (evento, jogador). status NULL = "sem resposta" (limpo depois de responder).
-- Não apagamos linhas ao limpar: o Realtime não filtra DELETEs, assim os contadores atualizam sempre.
create table if not exists public.event_rsvps (
  event_id    uuid not null references public.events (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  team_id     uuid not null references public.teams (id) on delete cascade,
  status      text check (status in ('present', 'absent')),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles (id) on delete set null,
  primary key (event_id, user_id)
);

create index if not exists event_rsvps_team_idx on public.event_rsvps (team_id);
create index if not exists event_rsvps_user_idx on public.event_rsvps (user_id);

-- ---------------------------------------------------------------------
-- Privilégios
-- ---------------------------------------------------------------------
revoke all on public.events, public.event_rsvps from anon, authenticated;

grant select on public.events, public.event_rsvps to authenticated;
grant insert (team_id, title, event_type, starts_at, ends_at, location, description,
              max_participants, hide_attendance_for_players, recurrence_group_id, recurrence_rule)
  on public.events to authenticated;
grant update (title, event_type, starts_at, ends_at, location, description,
              max_participants, hide_attendance_for_players)
  on public.events to authenticated;
grant delete on public.events to authenticated;
-- event_rsvps: escrita só através de set_rsvp()

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.events      enable row level security;
alter table public.event_rsvps enable row level security;

drop policy if exists events_select on public.events;
create policy events_select on public.events for select to authenticated
  using (public.is_team_member(team_id));

drop policy if exists events_insert on public.events;
create policy events_insert on public.events for insert to authenticated
  with check (public.is_team_admin(team_id));

drop policy if exists events_update on public.events;
create policy events_update on public.events for update to authenticated
  using (public.is_team_admin(team_id)) with check (public.is_team_admin(team_id));

drop policy if exists events_delete on public.events;
create policy events_delete on public.events for delete to authenticated
  using (public.is_team_admin(team_id));

-- Presenças: admin vê tudo; cada um vê a sua; os restantes membros só se o evento não as ocultar
drop policy if exists rsvps_select on public.event_rsvps;
create policy rsvps_select on public.event_rsvps for select to authenticated
  using (
    public.is_team_admin(team_id)
    or user_id = auth.uid()
    or (
      public.is_team_member(team_id)
      and not exists (
        select 1 from public.events e
        where e.id = event_rsvps.event_id and e.hide_attendance_for_players
      )
    )
  );

-- ---------------------------------------------------------------------
-- Presença: única porta de escrita
--   p_status: 'present' | 'absent' | null (limpar)
--   p_user:   null = o próprio; outro id = só admin
-- ---------------------------------------------------------------------
create or replace function public.set_rsvp(p_event uuid, p_status text, p_user uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_target uuid := coalesce(p_user, auth.uid());
  v_event  public.events;
  v_admin  boolean;
  v_count  int;
begin
  if v_uid is null then
    raise exception 'Sessão inválida.' using errcode = '28000';
  end if;

  -- FOR UPDATE serializa confirmações do mesmo evento (limite de vagas sem corridas)
  select * into v_event from public.events where id = p_event for update;
  if not found or not public.is_team_member(v_event.team_id) then
    raise exception 'Evento não encontrado.' using errcode = 'P0002';
  end if;

  v_admin := public.is_team_admin(v_event.team_id);

  if v_target <> v_uid and not v_admin then
    raise exception 'Apenas admins podem alterar a presença de outros jogadores.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.team_members where team_id = v_event.team_id and user_id = v_target) then
    raise exception 'Este jogador não pertence à equipa.' using errcode = 'P0001';
  end if;
  if p_status is not null and p_status not in ('present', 'absent') then
    raise exception 'Estado inválido.' using errcode = 'P0001';
  end if;
  if not v_admin and v_event.ends_at < now() then
    raise exception 'Este evento já terminou.' using errcode = 'P0001';
  end if;

  if p_status = 'present' and v_event.max_participants is not null and not v_admin then
    select count(*) into v_count
    from public.event_rsvps
    where event_id = p_event and status = 'present' and user_id <> v_target;
    if v_count >= v_event.max_participants then
      raise exception 'Evento lotado.' using errcode = 'P0001';
    end if;
  end if;

  insert into public.event_rsvps (event_id, user_id, team_id, status, updated_by)
  values (p_event, v_target, v_event.team_id, p_status, v_uid)
  on conflict (event_id, user_id)
  do update set status = excluded.status, updated_at = now(), updated_by = v_uid;
end;
$$;

-- ---------------------------------------------------------------------
-- Contadores (visíveis a todos os membros, mesmo com lista oculta)
-- ---------------------------------------------------------------------
create or replace function public.event_summary(p_event_ids uuid[])
returns table (event_id uuid, present int, absent int, no_response int, my_status text)
language sql stable security definer set search_path = public as $$
  select
    e.id,
    count(*) filter (where r.status = 'present')::int,
    count(*) filter (where r.status = 'absent')::int,
    (
      (select count(*) from public.team_members tm where tm.team_id = e.team_id)
      - count(*) filter (where r.status is not null)
    )::int,
    max(r.status) filter (where r.user_id = auth.uid())
  from public.events e
  left join public.event_rsvps r
    on r.event_id = e.id
   and exists (select 1 from public.team_members m where m.team_id = e.team_id and m.user_id = r.user_id)
  where e.id = any (p_event_ids)
    and public.is_team_member(e.team_id)
  group by e.id, e.team_id;
$$;

-- ---------------------------------------------------------------------
-- Edição / remoção com âmbito: 'single' (só esta) | 'following' (esta e seguintes)
-- ---------------------------------------------------------------------
create or replace function public.update_event(
  p_event uuid,
  p_scope text,
  p_title text,
  p_event_type text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_location text,
  p_description text,
  p_max_participants smallint,
  p_hide_attendance boolean
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_event public.events;
  v_shift interval;
  v_dur   interval;
begin
  select * into v_event from public.events where id = p_event;
  if not found or not public.is_team_admin(v_event.team_id) then
    raise exception 'Apenas admins podem editar eventos.' using errcode = '42501';
  end if;
  if p_ends_at <= p_starts_at then
    raise exception 'A hora de fim deve ser depois do início.' using errcode = 'P0001';
  end if;

  if p_scope = 'following' and v_event.recurrence_group_id is not null then
    -- Desloca todas as sessões seguintes pelo mesmo intervalo e aplica a nova duração
    v_shift := p_starts_at - v_event.starts_at;
    v_dur   := p_ends_at - p_starts_at;
    update public.events set
      title = trim(p_title),
      event_type = p_event_type,
      starts_at = starts_at + v_shift,
      ends_at = starts_at + v_shift + v_dur,
      location = nullif(trim(p_location), ''),
      description = nullif(trim(p_description), ''),
      max_participants = p_max_participants,
      hide_attendance_for_players = p_hide_attendance
    where recurrence_group_id = v_event.recurrence_group_id
      and team_id = v_event.team_id
      and starts_at >= v_event.starts_at;
  else
    update public.events set
      title = trim(p_title),
      event_type = p_event_type,
      starts_at = p_starts_at,
      ends_at = p_ends_at,
      location = nullif(trim(p_location), ''),
      description = nullif(trim(p_description), ''),
      max_participants = p_max_participants,
      hide_attendance_for_players = p_hide_attendance
    where id = p_event;
  end if;
end;
$$;

create or replace function public.delete_event(p_event uuid, p_scope text)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_event public.events;
  v_n     int;
begin
  select * into v_event from public.events where id = p_event;
  if not found or not public.is_team_admin(v_event.team_id) then
    raise exception 'Apenas admins podem apagar eventos.' using errcode = '42501';
  end if;

  if p_scope = 'following' and v_event.recurrence_group_id is not null then
    delete from public.events
    where recurrence_group_id = v_event.recurrence_group_id
      and team_id = v_event.team_id
      and starts_at >= v_event.starts_at;
  else
    delete from public.events where id = p_event;
  end if;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

revoke execute on function public.set_rsvp(uuid, text, uuid) from public, anon;
revoke execute on function public.event_summary(uuid[]) from public, anon;
revoke execute on function public.update_event(uuid, text, text, text, timestamptz, timestamptz, text, text, smallint, boolean) from public, anon;
revoke execute on function public.delete_event(uuid, text) from public, anon;
grant execute on function public.set_rsvp(uuid, text, uuid) to authenticated;
grant execute on function public.event_summary(uuid[]) to authenticated;
grant execute on function public.update_event(uuid, text, text, text, timestamptz, timestamptz, text, text, smallint, boolean) to authenticated;
grant execute on function public.delete_event(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- Quem sai/é removido da equipa perde as respostas dessa equipa
-- ---------------------------------------------------------------------
create or replace function public.cleanup_member_rsvps()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.event_rsvps where team_id = old.team_id and user_id = old.user_id;
  return old;
end;
$$;

drop trigger if exists team_members_cleanup_rsvps on public.team_members;
create trigger team_members_cleanup_rsvps
  after delete on public.team_members
  for each row execute function public.cleanup_member_rsvps();

-- ---------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.events;
exception when duplicate_object or undefined_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.event_rsvps;
exception when duplicate_object or undefined_object then null;
end $$;
