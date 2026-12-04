-- Filtro por várias tags: torneios com qualquer uma das tags escolhidas ou
-- com todas elas (`match_all`).
--
-- Versões de `player_stats_for`, `commander_stats_for` e `commander_matchups`
-- com `tags text[]` e `match_all boolean` (sem valores padrão, para o
-- PostgREST não confundir com as versões de uma tag só, da migração
-- `tipos_de_torneio`, que continuam valendo para quem ainda chama
-- `{ tag }`). Lista de tags vazia ou nula = todos os torneios.

create function public.tournament_has_tags(data jsonb, tags text[], match_all boolean)
returns boolean
language sql
immutable
set search_path = ''
as $$
  with wanted as (
    select distinct public.tag_key(t) as k
    from unnest(coalesce(tags, '{}'::text[])) t
    where nullif(btrim(t), '') is not null
  ), have as (
    select public.tag_key(v) as k
    from jsonb_array_elements_text(
      case when jsonb_typeof(data -> 'settings' -> 'tags') = 'array' then data -> 'settings' -> 'tags' else '[]'::jsonb end
    ) v
  )
  select case
    when not exists (select 1 from wanted) then true
    when coalesce(match_all, false) then not exists (select 1 from wanted w where not exists (select 1 from have h where h.k = w.k))
    else exists (select 1 from wanted w join have h on h.k = w.k)
  end
$$;

/** Como a view `player_stats`, só com os torneios encerrados que passam no filtro de tags. */
create function public.player_stats_for(tags text[], match_all boolean)
returns setof public.player_stats
language sql
stable
security invoker
set search_path = ''
as $$
  with entries as (
    select e.player_id,
           count(*) as tournaments,
           count(*) filter (where e.champion) as titles,
           count(*) filter (where e.top_cut_seed is not null) as top_cuts,
           max(t.date) as last_played
    from public.tournament_entries e
    join public.tournaments t on t.id = e.tournament_id
    where t.status = 'finished' and public.tournament_has_tags(t.data, tags, match_all)
    group by e.player_id
  ), seats as (
    select e.player_id,
           count(*) filter (where s.outcome in ('win', 'draw', 'loss')) as matches,
           count(*) filter (where s.outcome = 'win') as wins,
           count(*) filter (where s.outcome = 'draw') as draws,
           count(*) filter (where s.outcome = 'loss') as losses
    from public.match_seats s
    join public.tournament_entries e on e.tournament_id = s.tournament_id and e.id = s.entry_id
    join public.tournaments t on t.id = s.tournament_id
    where t.status = 'finished' and public.tournament_has_tags(t.data, tags, match_all)
    group by e.player_id
  )
  select p.id, p.name, en.tournaments, en.titles, en.top_cuts, en.last_played,
         coalesce(se.matches, 0), coalesce(se.wins, 0), coalesce(se.draws, 0), coalesce(se.losses, 0)
  from public.players p
  join entries en on en.player_id = p.id
  left join seats se on se.player_id = p.id
$$;

/** Como a view `commander_stats`, só com os torneios encerrados que passam no filtro de tags. */
create function public.commander_stats_for(tags text[], match_all boolean)
returns setof public.commander_stats
language sql
stable
security invoker
set search_path = ''
as $$
  with seats as (
    select e.commander,
           count(*) filter (where s.outcome in ('win', 'draw', 'loss')) as matches,
           count(*) filter (where s.outcome = 'win') as wins
    from public.match_seats s
    join public.tournament_entries e on e.tournament_id = s.tournament_id and e.id = s.entry_id
    join public.tournaments t on t.id = s.tournament_id
    where e.commander is not null and t.status = 'finished' and public.tournament_has_tags(t.data, tags, match_all)
    group by e.commander
  )
  select e.commander,
         count(*),
         count(distinct e.player_id),
         count(*) filter (where e.champion),
         count(*) filter (where e.top_cut_seed is not null),
         coalesce(max(se.matches), 0),
         coalesce(max(se.wins), 0),
         max(t.date)
  from public.tournament_entries e
  join public.tournaments t on t.id = e.tournament_id
  left join seats se on se.commander = e.commander
  where e.commander is not null and t.status = 'finished' and public.tournament_has_tags(t.data, tags, match_all)
  group by e.commander
$$;

/** Retrospecto do comandante (mesma regra de `commander_matchups(c, tag)`), só com os torneios que passam no filtro de tags. */
create function public.commander_matchups(c text, tags text[], match_all boolean)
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

grant execute on function
  public.tournament_has_tags(jsonb, text[], boolean),
  public.player_stats_for(text[], boolean),
  public.commander_stats_for(text[], boolean),
  public.commander_matchups(text, text[], boolean)
to anon, authenticated;
