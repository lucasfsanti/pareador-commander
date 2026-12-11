-- Classificação final nos torneios encerrados (veja `finalStandings` em
-- app/domain/standings.ts). O app passa a gravar em `tournament_entries`:
--   * pontos, vitórias, empates, derrotas e mesas somando o top cut
--     (semifinais e final). Na pontuação por colocação, a vitória no top cut
--     vale os pontos de 1º lugar, o resto não pontua e o empate conta como
--     "outros" (derrota);
--   * `rank` = posição final: campeão em 1º, depois quem jogou a final, depois
--     quem jogou o top cut e por fim os demais; em cada grupo, pontos → OW%
--     (só do suíço) → vitórias → sorteio (seed da inscrição).
--
-- Esta migração refaz esses valores dos torneios encerrados que já estão no
-- banco a partir das mesas gravadas (`matches`/`match_seats`), com as mesmas
-- regras. `win_rate` e `opponent_win_rate` continuam sendo os do suíço.
-- Idempotente: rodar de novo não muda nada.

with finished as (
  select id, data -> 'settings' -> 'scoring' as sc, data -> 'players' as players
  from public.tournaments
  where status = 'finished'
),
seat_points as (
  select
    s.tournament_id,
    s.entry_id,
    m.stage,
    s.outcome,
    (f.sc ->> 'type') = 'placement' as by_placement,
    case
      when m.stage = 'swiss' then
        case
          when s.outcome = 'bye' then (f.sc ->> 'bye')::numeric
          when f.sc ->> 'type' = 'placement' then coalesce((f.sc -> 'placement' ->> (s.placement - 1))::numeric, 0)
          when s.outcome = 'win' then (f.sc ->> 'win')::numeric
          when s.outcome = 'draw' then (f.sc ->> 'draw')::numeric
          else (f.sc ->> 'loss')::numeric
        end
      when f.sc ->> 'type' = 'placement' then
        case when s.outcome = 'win' then coalesce((f.sc -> 'placement' ->> 0)::numeric, 0) else 0 end
      when s.outcome = 'win' then (f.sc ->> 'win')::numeric
      when s.outcome = 'draw' then (f.sc ->> 'draw')::numeric
      else (f.sc ->> 'loss')::numeric
    end as points
  from public.match_seats s
  join public.matches m
    on m.tournament_id = s.tournament_id
   and m.round_number = s.round_number
   and m.table_number = s.table_number
  join finished f on f.id = s.tournament_id
  where s.outcome is not null
),
totals as (
  select
    tournament_id,
    entry_id,
    sum(points) as points,
    count(*) filter (where outcome = 'win') as wins,
    count(*) filter (where outcome = 'draw' and not (stage = 'top' and by_placement)) as draws,
    count(*) filter (where outcome = 'loss' or (outcome = 'draw' and stage = 'top' and by_placement)) as losses,
    count(*) filter (where outcome = 'bye') as byes,
    count(*) as matches
  from seat_points
  group by tournament_id, entry_id
),
finalists as (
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
    coalesce(tt.points, 0) as points,
    coalesce(tt.wins, 0)::integer as wins,
    coalesce(tt.draws, 0)::integer as draws,
    coalesce(tt.losses, 0)::integer as losses,
    coalesce(tt.byes, 0)::integer as byes,
    coalesce(tt.matches, 0)::integer as matches,
    row_number() over (
      partition by e.tournament_id
      order by
        e.champion desc,
        (fi.entry_id is not null) desc,
        (e.top_cut_seed is not null) desc,
        coalesce(tt.points, 0) desc,
        e.opponent_win_rate desc,
        coalesce(tt.wins, 0) desc,
        (select (p ->> 'seed')::float8 from jsonb_array_elements(f.players) p where p ->> 'id' = e.id),
        e.id
    )::integer as final_rank
  from public.tournament_entries e
  join finished f on f.id = e.tournament_id
  left join totals tt on tt.tournament_id = e.tournament_id and tt.entry_id = e.id
  left join finalists fi on fi.tournament_id = e.tournament_id and fi.entry_id = e.id
  where e.rank is not null
)
update public.tournament_entries e
set rank = o.final_rank,
    points = o.points,
    wins = o.wins,
    draws = o.draws,
    losses = o.losses,
    byes = o.byes,
    matches = o.matches
from ordered o
where o.tournament_id = e.tournament_id
  and o.id = e.id
  and (e.rank, e.points, e.wins, e.draws, e.losses, e.byes, e.matches)
      is distinct from (o.final_rank, o.points, o.wins, o.draws, o.losses, o.byes, o.matches);
