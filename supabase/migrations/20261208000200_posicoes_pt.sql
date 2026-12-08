-- Posições em Português de Portugal.
-- Só é preciso correr isto se a migração init foi aplicada ANTES desta alteração
-- (a init atual já cria a restrição com os valores novos). É idempotente.
alter table public.team_members drop constraint if exists team_members_position_check;

update public.team_members set position = case position
  when 'goleiro'    then 'guarda_redes'
  when 'defensor'   then 'defesa'
  when 'meio_campo' then 'medio'
  when 'atacante'   then 'avancado'
  else position
end
where position in ('goleiro', 'defensor', 'meio_campo', 'atacante');

alter table public.team_members
  add constraint team_members_position_check
  check (position in ('guarda_redes', 'defesa', 'medio', 'avancado'));
