-- =====================================================================
--  Gestão de Equipa — esquema base, RLS e Storage
--  Correr no Supabase: SQL Editor -> colar -> Run  (ou `supabase db push`)
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text check (char_length(full_name) <= 80),
  avatar_url  text,
  created_at  timestamptz not null default now()
);

create table if not exists public.teams (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(trim(name)) between 2 and 60),
  crest_url    text,
  sport        text not null default 'futebol' check (sport in ('futebol')),
  invite_code  text not null unique,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);

create table if not exists public.team_members (
  team_id       uuid not null references public.teams (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  role          text not null default 'player' check (role in ('admin', 'player')),
  position      text check (position in ('guarda_redes', 'defesa', 'medio', 'avancado')),
  shirt_number  smallint check (shirt_number between 1 and 99),
  joined_at     timestamptz not null default now(),
  primary key (team_id, user_id),
  unique (team_id, shirt_number)
);

create index if not exists team_members_user_idx on public.team_members (user_id);

-- ---------------------------------------------------------------------
-- Funções auxiliares (SECURITY DEFINER => não disparam RLS, sem recursão)
-- ---------------------------------------------------------------------
create or replace function public.is_team_member(p_team uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.team_members
    where team_id = p_team and user_id = auth.uid()
  );
$$;

create or replace function public.is_team_admin(p_team uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.team_members
    where team_id = p_team and user_id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.shares_team_with(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.team_members me
    join public.team_members other on other.team_id = me.team_id
    where me.user_id = auth.uid() and other.user_id = p_user
  );
$$;

-- Código de convite: 8 caracteres de um alfabeto de 32 (sem I, O, 0, 1),
-- cada carácter tirado de um UUID aleatório (CSPRNG) => ~1,1e12 combinações.
create or replace function public.generate_invite_code()
returns text language plpgsql volatile set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..8 loop
      code := code || substr(alphabet, (get_byte(uuid_send(gen_random_uuid()), 0) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.teams where invite_code = code);
  end loop;
  return code;
end;
$$;

-- ---------------------------------------------------------------------
-- Perfil automático no registo
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Proteção: uma equipa nunca fica sem admin
-- ---------------------------------------------------------------------
create or replace function public.guard_last_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin') then
    -- Se a própria equipa está a ser apagada (cascade), deixa passar
    if tg_op = 'DELETE' and not exists (select 1 from public.teams where id = old.team_id) then
      return old;
    end if;
    if not exists (
      select 1 from public.team_members
      where team_id = old.team_id and role = 'admin' and user_id <> old.user_id
    ) then
      raise exception 'A equipa precisa de pelo menos um admin.' using errcode = 'P0001';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists team_members_guard_last_admin on public.team_members;
create trigger team_members_guard_last_admin
  before update or delete on public.team_members
  for each row execute function public.guard_last_admin();

-- ---------------------------------------------------------------------
-- RPCs (única forma de criar equipas / entrar em equipas)
-- ---------------------------------------------------------------------
create or replace function public.create_team(p_name text)
returns public.teams language plpgsql security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  v_team public.teams;
begin
  if v_uid is null then
    raise exception 'Sessão inválida.' using errcode = '28000';
  end if;

  insert into public.teams (name, sport, invite_code, created_by)
  values (trim(p_name), 'futebol', public.generate_invite_code(), v_uid)
  returning * into v_team;

  insert into public.team_members (team_id, user_id, role)
  values (v_team.id, v_uid, 'admin');

  return v_team;
end;
$$;

create or replace function public.join_team(p_code text)
returns public.teams language plpgsql security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_team public.teams;
begin
  if v_uid is null then
    raise exception 'Sessão inválida.' using errcode = '28000';
  end if;

  select * into v_team from public.teams where invite_code = v_code;
  if not found then
    raise exception 'Código de convite inválido.' using errcode = 'P0002';
  end if;

  insert into public.team_members (team_id, user_id, role)
  values (v_team.id, v_uid, 'player')
  on conflict (team_id, user_id) do nothing;

  return v_team;
end;
$$;

create or replace function public.regenerate_invite_code(p_team uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_code text;
begin
  if not public.is_team_admin(p_team) then
    raise exception 'Apenas admins podem gerar um novo código.' using errcode = '42501';
  end if;
  v_code := public.generate_invite_code();
  update public.teams set invite_code = v_code where id = p_team;
  return v_code;
end;
$$;

revoke execute on function public.create_team(text)            from public, anon;
revoke execute on function public.join_team(text)              from public, anon;
revoke execute on function public.regenerate_invite_code(uuid) from public, anon;
revoke execute on function public.generate_invite_code()       from public, anon, authenticated;
grant  execute on function public.create_team(text)            to authenticated;
grant  execute on function public.join_team(text)              to authenticated;
grant  execute on function public.regenerate_invite_code(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Privilégios por coluna (o que pode ser alterado diretamente)
-- ---------------------------------------------------------------------
revoke insert, update, delete on public.profiles, public.teams, public.team_members from anon, authenticated;
revoke select on public.profiles, public.teams, public.team_members from anon;
grant select on public.profiles, public.teams, public.team_members to authenticated;

grant update (full_name, avatar_url)             on public.profiles     to authenticated;
grant update (name, crest_url)                   on public.teams        to authenticated;
grant update (role, position, shirt_number)      on public.team_members to authenticated;
grant delete                                     on public.teams        to authenticated;
grant delete                                     on public.team_members to authenticated;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.profiles     enable row level security;
alter table public.teams        enable row level security;
alter table public.team_members enable row level security;

-- profiles: vejo o meu e os de quem partilha equipa comigo; só edito o meu
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_team_with(id));

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- teams: só membros veem; só admins editam/apagam
drop policy if exists teams_select on public.teams;
create policy teams_select on public.teams for select to authenticated
  using (public.is_team_member(id));

drop policy if exists teams_update on public.teams;
create policy teams_update on public.teams for update to authenticated
  using (public.is_team_admin(id)) with check (public.is_team_admin(id));

drop policy if exists teams_delete on public.teams;
create policy teams_delete on public.teams for delete to authenticated
  using (public.is_team_admin(id));

-- team_members: membros veem o plantel; admins editam; admin remove ou o próprio sai
drop policy if exists members_select on public.team_members;
create policy members_select on public.team_members for select to authenticated
  using (public.is_team_member(team_id));

drop policy if exists members_update on public.team_members;
create policy members_update on public.team_members for update to authenticated
  using (public.is_team_admin(team_id)) with check (public.is_team_admin(team_id));

drop policy if exists members_delete on public.team_members;
create policy members_delete on public.team_members for delete to authenticated
  using (public.is_team_admin(team_id) or user_id = auth.uid());

-- ---------------------------------------------------------------------
-- Storage: escudos e avatares
--   crests/{team_id}/...  -> escrita só por admins da equipa
--   avatars/{user_id}/... -> escrita só pelo próprio
--   Leitura pública por URL (buckets públicos); SVG bloqueado (XSS).
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('crests',  'crests',  true, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Converte o 1.º segmento do caminho em uuid sem rebentar se não for válido
create or replace function public.path_uuid(p_name text)
returns uuid language plpgsql immutable as $$
begin
  return ((storage.foldername(p_name))[1])::uuid;
exception when others then
  return null;
end;
$$;

drop policy if exists crests_select on storage.objects;
create policy crests_select on storage.objects for select to authenticated
  using (bucket_id = 'crests' and public.is_team_member(public.path_uuid(name)));

drop policy if exists crests_insert on storage.objects;
create policy crests_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'crests' and public.is_team_admin(public.path_uuid(name)));

drop policy if exists crests_update on storage.objects;
create policy crests_update on storage.objects for update to authenticated
  using (bucket_id = 'crests' and public.is_team_admin(public.path_uuid(name)));

drop policy if exists crests_delete on storage.objects;
create policy crests_delete on storage.objects for delete to authenticated
  using (bucket_id = 'crests' and public.is_team_admin(public.path_uuid(name)));

drop policy if exists avatars_select on storage.objects;
create policy avatars_select on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and public.path_uuid(name) = auth.uid());

drop policy if exists avatars_insert on storage.objects;
create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and public.path_uuid(name) = auth.uid());

drop policy if exists avatars_update on storage.objects;
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and public.path_uuid(name) = auth.uid());

drop policy if exists avatars_delete on storage.objects;
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and public.path_uuid(name) = auth.uid());

-- ---------------------------------------------------------------------
-- Realtime no plantel (respeita RLS): a lista atualiza sozinha
-- ---------------------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.team_members;
exception when duplicate_object or undefined_object then null;
end $$;
