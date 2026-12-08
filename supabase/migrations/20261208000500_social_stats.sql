-- =====================================================================
--  Takt — Vestiário (feed, reações, comentários, sondagens) e Stats
--  Requer as migrações init, events e lineups.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------
create table if not exists public.posts (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams (id) on delete cascade,
  author_id   uuid references public.profiles (id) on delete set null,
  kind        text not null check (kind in ('announcement', 'photo', 'poll', 'callup')),
  body        text check (char_length(body) <= 2000),
  image_path  text,                                     -- bucket post-images: {team_id}/{user_id}/{ficheiro}
  event_id    uuid references public.events (id) on delete cascade,
  payload     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  check (kind <> 'callup' or event_id is not null),
  check (kind <> 'photo' or image_path is not null)
);
create index if not exists posts_team_created_idx on public.posts (team_id, created_at desc);
create unique index if not exists posts_one_callup_per_event on public.posts (event_id) where kind = 'callup';

create table if not exists public.post_reactions (
  post_id     uuid not null references public.posts (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  team_id     uuid not null references public.teams (id) on delete cascade,
  emoji       text not null check (emoji in ('👍', '🔥', '💪', '👏')),
  created_at  timestamptz not null default now(),
  primary key (post_id, user_id, emoji)
);
create index if not exists post_reactions_team_idx on public.post_reactions (team_id);

create table if not exists public.post_comments (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references public.posts (id) on delete cascade,
  team_id     uuid not null references public.teams (id) on delete cascade,
  author_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body        text not null check (char_length(trim(body)) between 1 and 1000),
  created_at  timestamptz not null default now()
);
create index if not exists post_comments_post_idx on public.post_comments (post_id, created_at);
create index if not exists post_comments_team_idx on public.post_comments (team_id);

create table if not exists public.poll_options (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references public.posts (id) on delete cascade,
  team_id     uuid not null references public.teams (id) on delete cascade,
  label       text not null check (char_length(trim(label)) between 1 and 80),
  position    smallint not null default 0
);
create index if not exists poll_options_post_idx on public.poll_options (post_id, position);

-- Um voto por pessoa e sondagem (pode mudar de opção)
create table if not exists public.poll_votes (
  post_id     uuid not null references public.posts (id) on delete cascade,
  option_id   uuid not null references public.poll_options (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  team_id     uuid not null references public.teams (id) on delete cascade,
  voted_at    timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists poll_votes_team_idx on public.poll_votes (team_id);

-- ---------------------------------------------------------------------
-- Migrar o registo provisório da migração lineups (locker_posts) para posts
-- ---------------------------------------------------------------------
do $$
begin
  if to_regclass('public.locker_posts') is not null then
    insert into public.posts (team_id, author_id, kind, event_id, payload, created_at)
    select team_id, created_by, 'callup', event_id, payload, created_at
    from public.locker_posts
    where kind = 'callup' and event_id is not null
    on conflict (event_id) where kind = 'callup' do nothing;
    drop table public.locker_posts;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Privilégios
-- ---------------------------------------------------------------------
revoke all on public.posts, public.post_reactions, public.post_comments, public.poll_options, public.poll_votes from anon, authenticated;
grant select on public.posts, public.post_reactions, public.post_comments, public.poll_options, public.poll_votes to authenticated;
grant delete on public.posts to authenticated;
grant insert (post_id, user_id, team_id, emoji) on public.post_reactions to authenticated;
grant delete on public.post_reactions to authenticated;
grant insert (post_id, team_id, body) on public.post_comments to authenticated;
grant delete on public.post_comments to authenticated;
-- posts / poll_options / poll_votes: escrita via RPC

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.posts          enable row level security;
alter table public.post_reactions enable row level security;
alter table public.post_comments  enable row level security;
alter table public.poll_options   enable row level security;
alter table public.poll_votes     enable row level security;

drop policy if exists posts_select on public.posts;
create policy posts_select on public.posts for select to authenticated
  using (public.is_team_member(team_id));

drop policy if exists posts_delete on public.posts;
create policy posts_delete on public.posts for delete to authenticated
  using (public.is_team_admin(team_id) or (author_id = auth.uid() and kind <> 'callup'));

drop policy if exists reactions_select on public.post_reactions;
create policy reactions_select on public.post_reactions for select to authenticated
  using (public.is_team_member(team_id));

drop policy if exists reactions_insert on public.post_reactions;
create policy reactions_insert on public.post_reactions for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.is_team_member(team_id)
    and exists (select 1 from public.posts p where p.id = post_id and p.team_id = post_reactions.team_id)
  );

drop policy if exists reactions_delete on public.post_reactions;
create policy reactions_delete on public.post_reactions for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists comments_select on public.post_comments;
create policy comments_select on public.post_comments for select to authenticated
  using (public.is_team_member(team_id));

drop policy if exists comments_insert on public.post_comments;
create policy comments_insert on public.post_comments for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.is_team_member(team_id)
    and exists (select 1 from public.posts p where p.id = post_id and p.team_id = post_comments.team_id)
  );

drop policy if exists comments_delete on public.post_comments;
create policy comments_delete on public.post_comments for delete to authenticated
  using (author_id = auth.uid() or public.is_team_admin(team_id));

drop policy if exists poll_options_select on public.poll_options;
create policy poll_options_select on public.poll_options for select to authenticated
  using (public.is_team_member(team_id));

drop policy if exists poll_votes_select on public.poll_votes;
create policy poll_votes_select on public.poll_votes for select to authenticated
  using (public.is_team_member(team_id));

-- ---------------------------------------------------------------------
-- RPCs do feed
-- ---------------------------------------------------------------------
create or replace function public.create_post(
  p_team uuid,
  p_kind text,
  p_body text,
  p_image_path text default null,
  p_options text[] default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  v_body text := nullif(trim(coalesce(p_body, '')), '');
  v_opts text[];
  v_id   uuid;
begin
  if v_uid is null or not public.is_team_member(p_team) then
    raise exception 'Sem permissão para publicar nesta equipa.' using errcode = '42501';
  end if;
  if p_kind not in ('announcement', 'photo', 'poll') then
    raise exception 'Tipo de publicação inválido.' using errcode = 'P0001';
  end if;
  if p_kind = 'announcement' and v_body is null then
    raise exception 'Escreva o aviso.' using errcode = 'P0001';
  end if;
  if p_kind = 'photo' and (p_image_path is null or p_image_path not like p_team::text || '/' || v_uid::text || '/%') then
    raise exception 'Imagem inválida.' using errcode = 'P0001';
  end if;
  if p_kind = 'poll' then
    if v_body is null then
      raise exception 'Escreva a pergunta da sondagem.' using errcode = 'P0001';
    end if;
    select array_agg(o) into v_opts
    from (select nullif(trim(x), '') o from unnest(coalesce(p_options, '{}')) x) s
    where o is not null;
    if coalesce(array_length(v_opts, 1), 0) not between 2 and 6 then
      raise exception 'A sondagem precisa de 2 a 6 opções.' using errcode = 'P0001';
    end if;
  end if;

  insert into public.posts (team_id, author_id, kind, body, image_path)
  values (p_team, v_uid, p_kind, v_body, case when p_kind = 'photo' then p_image_path end)
  returning id into v_id;

  if p_kind = 'poll' then
    insert into public.poll_options (post_id, team_id, label, position)
    select v_id, p_team, o, (n - 1)::smallint
    from unnest(v_opts) with ordinality as t(o, n);
  end if;

  return v_id;
end;
$$;

create or replace function public.vote_poll(p_option uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_opt public.poll_options;
begin
  select * into v_opt from public.poll_options where id = p_option;
  if not found or v_uid is null or not public.is_team_member(v_opt.team_id) then
    raise exception 'Sondagem não encontrada.' using errcode = 'P0002';
  end if;

  insert into public.poll_votes (post_id, option_id, user_id, team_id)
  values (v_opt.post_id, v_opt.id, v_uid, v_opt.team_id)
  on conflict (post_id, user_id)
  do update set option_id = excluded.option_id, voted_at = now();
end;
$$;

revoke execute on function public.create_post(uuid, text, text, text, text[]) from public, anon;
revoke execute on function public.vote_poll(uuid) from public, anon;
grant execute on function public.create_post(uuid, text, text, text, text[]) to authenticated;
grant execute on function public.vote_poll(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- publish_callup: agora publica o cartão no feed (posts) em vez de locker_posts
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

  insert into public.posts (team_id, author_id, kind, event_id, payload, created_at)
  values (
    v_event.team_id, v_uid, 'callup', p_event,
    jsonb_build_object('titulares', v_tit, 'suplentes', v_sup, 'published_at', v_now),
    v_now
  )
  on conflict (event_id) where kind = 'callup'
  do update set payload = excluded.payload, author_id = excluded.author_id, created_at = excluded.created_at;

  return v_now;
end;
$$;

-- ---------------------------------------------------------------------
-- Stats: assiduidade por jogador (eventos já terminados)
--   Só conta eventos a partir do dia em que o jogador entrou na equipa.
--   Devolve apenas totais (nunca a lista de um evento com presenças ocultas).
-- ---------------------------------------------------------------------
create or replace function public.team_attendance(p_team uuid, p_from timestamptz, p_types text[])
returns table (user_id uuid, eligible int, present int, absent int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_team_member(p_team) then
    raise exception 'Sem acesso a esta equipa.' using errcode = '42501';
  end if;

  return query
  select
    m.user_id,
    count(e.id)::int,
    count(e.id) filter (where r.status = 'present')::int,
    count(e.id) filter (where r.status = 'absent')::int
  from public.team_members m
  left join public.events e
    on e.team_id = m.team_id
   and e.starts_at >= p_from
   and e.ends_at < now()
   and e.event_type = any (p_types)
   and e.starts_at >= date_trunc('day', m.joined_at)
  left join public.event_rsvps r
    on r.event_id = e.id and r.user_id = m.user_id
  where m.team_id = p_team
  group by m.user_id;
end;
$$;

revoke execute on function public.team_attendance(uuid, timestamptz, text[]) from public, anon;
grant execute on function public.team_attendance(uuid, timestamptz, text[]) to authenticated;

-- ---------------------------------------------------------------------
-- Limpeza quando alguém sai da equipa
-- ---------------------------------------------------------------------
create or replace function public.cleanup_member_social()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.post_reactions where team_id = old.team_id and user_id = old.user_id;
  delete from public.poll_votes     where team_id = old.team_id and user_id = old.user_id;
  return old;
end;
$$;

drop trigger if exists team_members_cleanup_social on public.team_members;
create trigger team_members_cleanup_social
  after delete on public.team_members
  for each row execute function public.cleanup_member_social();

-- ---------------------------------------------------------------------
-- Storage: imagens dos posts (bucket PRIVADO, leitura por URL assinado)
--   Caminho: {team_id}/{user_id}/{ficheiro}
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-images', 'post-images', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 2.º segmento do caminho como uuid (sem rebentar)
create or replace function public.path_uuid2(p_name text)
returns uuid language plpgsql immutable as $$
begin
  return ((storage.foldername(p_name))[2])::uuid;
exception when others then
  return null;
end;
$$;

drop policy if exists post_images_select on storage.objects;
create policy post_images_select on storage.objects for select to authenticated
  using (bucket_id = 'post-images' and public.is_team_member(public.path_uuid(name)));

drop policy if exists post_images_insert on storage.objects;
create policy post_images_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'post-images'
    and public.is_team_member(public.path_uuid(name))
    and public.path_uuid2(name) = auth.uid()
  );

drop policy if exists post_images_delete on storage.objects;
create policy post_images_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'post-images'
    and (public.path_uuid2(name) = auth.uid() or public.is_team_admin(public.path_uuid(name)))
  );

-- ---------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------
do $$ begin alter publication supabase_realtime add table public.posts;          exception when duplicate_object or undefined_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.post_reactions; exception when duplicate_object or undefined_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.post_comments;  exception when duplicate_object or undefined_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.poll_votes;     exception when duplicate_object or undefined_object then null; end $$;
