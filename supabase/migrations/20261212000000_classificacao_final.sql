-- Classificação final nos torneios encerrados: o app passa a gravar em
-- `tournament_entries.rank` a posição final — campeão em 1º, depois quem jogou
-- a final, depois quem jogou o top cut e por fim os demais, cada grupo na
-- ordem do suíço — em vez da posição no suíço (veja `finalStandings` em
-- app/domain/standings.ts).
--
-- Esta migração refaz o `rank` dos torneios encerrados que já estão no banco
-- com a mesma regra. O `rank` gravado até aqui é a posição no suíço, então ele
-- serve de desempate dentro de cada grupo. Idempotente: rodar de novo não muda nada.

with finalists as (
  select distinct s.tournament_id, s.entry_id
  from public.match_seats s
  join public.matches m
    on m.tournament_id = s.tournament_id
   and m.round_number = s.round_number
   and m.table_number = s.table_number
  where m.stage = 'top' and m.label = 'Final'
),
ordered as (
  select
    e.tournament_id,
    e.id,
    row_number() over (
      partition by e.tournament_id
      order by
        e.champion desc,
        (f.entry_id is not null) desc,
        (e.top_cut_seed is not null) desc,
        e.rank,
        e.id
    ) as final_rank
  from public.tournament_entries e
  join public.tournaments t on t.id = e.tournament_id and t.status = 'finished'
  left join finalists f on f.tournament_id = e.tournament_id and f.entry_id = e.id
  where e.rank is not null
)
update public.tournament_entries e
set rank = o.final_rank
from ordered o
where o.tournament_id = e.tournament_id
  and o.id = e.id
  and e.rank is distinct from o.final_rank;
