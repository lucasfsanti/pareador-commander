-- Página do comandante: retrospecto calculado no banco.
--
-- Antes, a página baixava todos os assentos de todos os torneios em que o
-- comandante jogou para montar o retrospecto no navegador. Com o histórico
-- crescendo, isso vira milhares de linhas. Esta função devolve só uma linha
-- por adversário.

-- A página do comandante busca as inscrições pelo nome do comandante.
create index tournament_entries_commander_idx on public.tournament_entries (commander);

/**
 * Retrospecto do comandante `c` contra cada comandante que já sentou na mesma
 * mesa, só em torneios encerrados. Numa mesa de 4, `c` enfrenta os 3 de uma vez:
 * - cada assento de `c` com resultado (vitória, empate ou derrota) conta uma
 *   mesa para cada comandante adversário da mesa, uma vez só mesmo que ele
 *   apareça duas vezes;
 * - o espelho (o próprio `c` em outro assento) entra como adversário;
 * - wins: `c` venceu; opponent_wins: senão, o adversário venceu;
 *   draws: senão, `c` empatou (a vitória pode ter sido de um terceiro);
 * - byes, mesas sem resultado e assentos sem comandante ficam de fora.
 */
create function public.commander_matchups(c text)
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
      and s.outcome in ('win', 'draw', 'loss')
  ), pairs as (
    -- Um assento de `c` × um comandante adversário da mesma mesa.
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

grant execute on function public.commander_matchups(text) to anon, authenticated;
