-- Remove as funções de filtro por uma tag só (migração `tipos_de_torneio`),
-- substituídas pelas de várias tags (`filtro_por_varias_tags`): o app não as
-- chama mais.
--
-- `commander_matchups(c)` sem filtro (página do comandante) era atendida pela
-- versão de uma tag (`tag` tinha valor padrão). Sem ela, a versão de várias
-- tags ganha valores padrão — sem tags, todos os torneios —, e a chamada
-- `{ c }` continua funcionando.

drop function public.player_stats_for(text);
drop function public.commander_stats_for(text);
drop function public.commander_matchups(text, text);
drop function public.tournament_has_tag(jsonb, text);

create or replace function public.commander_matchups(c text, tags text[] default null, match_all boolean default false)
returns table (opponent text, matches integer, wins integer, opponent_wins integer, draws integer)
language sql
stable
security invoker
set search_path = ''
as $$
  with mine as (
    select s.tournament_id, s.round_number, s.table_number, s.entry_id, s.outcome
    from public.match_seats s
    join public.tournament_entries e on e.tournament_id = s.tournament_id and e.id = s.entry_id
    join public.tournaments t on t.id = s.tournament_id
    where e.commander = c
      and t.status = 'finished'
      and public.tournament_has_tags(t.data, tags, match_all)
      and s.outcome in ('win', 'draw', 'loss')
  ), pairs as (
    select m.tournament_id, m.round_number, m.table_number, m.entry_id, m.outcome,
           oe.commander as opponent,
           bool_or(o.outcome = 'win') as opponent_won
    from mine m
    join public.match_seats o
      on o.tournament_id = m.tournament_id
     and o.round_number = m.round_number
     and o.table_number = m.table_number
     and o.entry_id <> m.entry_id
     and o.outcome in ('win', 'draw', 'loss')
    join public.tournament_entries oe on oe.tournament_id = o.tournament_id and oe.id = o.entry_id
    where oe.commander is not null
    group by m.tournament_id, m.round_number, m.table_number, m.entry_id, m.outcome, oe.commander
  )
  select opponent,
         count(*)::integer as matches,
         count(*) filter (where outcome = 'win')::integer as wins,
         count(*) filter (where outcome <> 'win' and opponent_won)::integer as opponent_wins,
         count(*) filter (where outcome = 'draw' and not opponent_won)::integer as draws
  from pairs
  group by opponent
  order by matches desc, wins desc, opponent
$$;
