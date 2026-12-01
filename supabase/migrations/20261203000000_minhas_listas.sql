-- O jogador vê as próprias listas antes do fim do torneio.
--
-- As tabelas públicas só recebem as listas com o torneio encerrado. Esta
-- função devolve, apenas para o jogador logado, as listas dele em torneios
-- ainda não encerrados:
-- - torneios em que ele já está: a lista como o organizador a mantém
--   (documento completo em `tournament_docs`, que só organizadores leem);
-- - inscrições online que ainda não entraram no torneio: a lista enviada.

create function public.my_decklists()
returns table (
  tournament_id text,
  entry_id text,
  name text,
  date date,
  status text,
  player_count integer,
  commander text,
  decklist text
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.tournament_id, e.id, t.name, t.date, t.status, t.player_count,
         coalesce(p.value ->> 'commander', e.commander), p.value ->> 'decklist'
  from public.tournament_entries e
  join public.tournaments t on t.id = e.tournament_id
  join public.tournament_docs d on d.tournament_id = e.tournament_id
  cross join lateral jsonb_array_elements(d.doc -> 'players') p
  where e.player_id = public.my_player_id()
    and t.status <> 'finished'
    and p.value ->> 'id' = e.id
    and nullif(p.value ->> 'decklist', '') is not null
  union all
  select r.tournament_id, null, t.name, t.date, t.status, t.player_count, r.commander, r.decklist
  from public.registrations r
  join public.tournaments t on t.id = r.tournament_id
  where r.player_id = public.my_player_id()
    and t.status <> 'finished'
    and r.decklist is not null
    and not exists (
      select 1 from public.tournament_entries e
      where e.tournament_id = r.tournament_id and e.player_id = r.player_id
    )
$$;

revoke execute on function public.my_decklists() from public, anon;
grant execute on function public.my_decklists() to authenticated;
