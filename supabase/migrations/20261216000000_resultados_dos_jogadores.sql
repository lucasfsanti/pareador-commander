-- Jogadores lançam o resultado da própria mesa (issue #25).
--
-- Regra (decidida pelo organizador da Counter):
-- - qualquer jogador da mesa, logado na conta, lança o resultado da mesa dele
--   na rodada em andamento;
-- - os outros jogadores da mesa veem o que foi lançado e podem concordar
--   (lançar o mesmo resultado) ou lançar outro;
-- - nada vale sozinho: o resultado fica pendente até o organizador confirmar
--   no app dele. Quando há versões diferentes, ele vê todas e escolhe (ou lança
--   outra);
-- - sem internet no local, o organizador continua lançando como antes.
--
-- Cada jogador tem no máximo um lançamento por rodada (`result_reports`).
-- Concordar = lançar o mesmo resultado. Jogadores só gravam pela função
-- `report_result` (e apagam o próprio lançamento por `withdraw_result_report`).
--
-- A tabela não depende de `matches`: `save_tournament` regrava as mesas a cada
-- envio, e os lançamentos precisam continuar lá.
--
-- As regras do resultado são as de `reportResult` (app/domain/tournament.ts) e
-- `validReport` (app/domain/resultReports.ts). Mudou num lugar, mude no outro.
--
-- Rode esta migração antes de publicar a versão do site que tem o botão
-- "Lançar resultado": o site novo lê `result_reports` e chama `report_result`.

create table public.result_reports (
  tournament_id text not null references public.tournaments (id) on delete cascade,
  round_number integer not null,
  table_number integer not null,
  player_id uuid not null references public.players (id) on delete cascade,
  /** Inscrição do jogador no torneio (`Player.id` no app). */
  entry_id text not null,
  /** Mesmo formato de `matches.result` (`PodResult` no app): win, draw ou ranking. */
  result jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (tournament_id, round_number, player_id)
);
create index result_reports_table_idx on public.result_reports (tournament_id, round_number, table_number);
create index result_reports_player_idx on public.result_reports (player_id);

alter table public.result_reports enable row level security;

-- Leitura: organizadores veem tudo; o jogador vê os lançamentos da mesa em que
-- ele senta naquela rodada (o dele e os dos colegas de mesa).
create policy "mesa ou organizador" on public.result_reports
  for select to authenticated using (
    public.is_organizer()
    or player_id = public.my_player_id()
    or exists (
      select 1
      from public.match_seats s
      join public.tournament_entries e on e.tournament_id = s.tournament_id and e.id = s.entry_id
      where s.tournament_id = result_reports.tournament_id
        and s.round_number = result_reports.round_number
        and s.table_number = result_reports.table_number
        and e.player_id = public.my_player_id()
    )
  );
-- Organizadores apagam lançamentos (ex.: ao desfazer o pareamento da rodada).
create policy "organizadores" on public.result_reports
  for all to authenticated using (public.is_organizer()) with check (public.is_organizer());

grant select, delete on public.result_reports to authenticated;

/**
 * Mesa do jogador logado na rodada em andamento do torneio. Recusa (com a
 * mensagem para o jogador) quando o torneio não está em andamento, a rodada
 * informada não é mais a atual, o jogador não está numa mesa, a mesa é bye ou
 * o organizador já lançou o resultado.
 */
create function public.my_open_table(tid text, round_no integer)
returns table (entry_id text, table_number integer, stage text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pid uuid := public.my_player_id();
  st text;
  current_round integer;
  me text;
  tbl integer;
  stg text;
  is_bye boolean;
  has_result boolean;
begin
  if pid is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  select t.status into st from public.tournaments t where t.id = tid;
  if st is null or st not in ('swiss', 'top') then
    raise exception 'Este torneio não está em andamento.' using errcode = '22023';
  end if;
  select max(mm.round_number) into current_round from public.matches mm where mm.tournament_id = tid;
  if current_round is null or current_round <> round_no then
    raise exception 'Esta rodada já terminou. Atualize a página.' using errcode = '22023';
  end if;
  select s.entry_id, mm.table_number, mm.stage, mm.bye, mm.result is not null
  into me, tbl, stg, is_bye, has_result
  from public.match_seats s
  join public.tournament_entries e on e.tournament_id = s.tournament_id and e.id = s.entry_id
  join public.matches mm on mm.tournament_id = s.tournament_id and mm.round_number = s.round_number and mm.table_number = s.table_number
  where s.tournament_id = tid and s.round_number = current_round and e.player_id = pid;
  if me is null then
    raise exception 'Você não está em nenhuma mesa desta rodada.' using errcode = '22023';
  end if;
  if is_bye then
    raise exception 'Mesa de bye não tem resultado a lançar.' using errcode = '22023';
  end if;
  if has_result then
    raise exception 'O organizador já lançou o resultado desta mesa.' using errcode = '22023';
  end if;
  return query select me, tbl, stg;
end
$$;

/**
 * Lança (ou troca) o resultado da mesa do jogador logado na rodada em
 * andamento. Concordar com o lançamento de um colega é lançar o mesmo
 * resultado. Formato do resultado:
 *   { "kind": "win", "winnerId": "<inscrição>" }
 *   { "kind": "draw", "drawIds": ["<inscrição>", ...] }      (2 ou mais)
 *   { "kind": "ranking", "order": ["<1º>", "<2º>", ...] }     (todos da mesa; só no suíço por colocação)
 */
create function public.report_result(tid text, round_no integer, report jsonb)
returns public.result_reports
language plpgsql
security definer
set search_path = ''
as $$
declare
  pid uuid := public.my_player_id();
  mine record;
  seats text[];
  kind text := report ->> 'kind';
  ids text[];
  placement boolean;
  clean jsonb;
  r public.result_reports;
begin
  select * into mine from public.my_open_table(tid, round_no);

  seats := array(
    select s.entry_id from public.match_seats s
    where s.tournament_id = tid and s.round_number = round_no and s.table_number = mine.table_number
  );
  select mine.stage = 'swiss' and t.data -> 'settings' -> 'scoring' ->> 'type' = 'placement'
  into placement
  from public.tournaments t where t.id = tid;

  if kind = 'win' and jsonb_typeof(report -> 'winnerId') = 'string' then
    ids := array[report ->> 'winnerId'];
    clean := jsonb_build_object('kind', 'win', 'winnerId', ids[1]);
  elsif kind = 'draw' and jsonb_typeof(report -> 'drawIds') = 'array' then
    ids := array(select jsonb_array_elements_text(report -> 'drawIds'));
    if cardinality(ids) < 2 or cardinality(ids) <> (select count(distinct x) from unnest(ids) x) then
      raise exception 'Um empate precisa de pelo menos 2 jogadores.' using errcode = '22023';
    end if;
    clean := jsonb_build_object('kind', 'draw', 'drawIds', to_jsonb(ids));
  elsif kind = 'ranking' and jsonb_typeof(report -> 'order') = 'array' then
    ids := array(select jsonb_array_elements_text(report -> 'order'));
    if cardinality(ids) <> cardinality(seats) or cardinality(ids) <> (select count(distinct x) from unnest(ids) x) then
      raise exception 'A colocação precisa incluir todos os jogadores da mesa, uma vez cada.' using errcode = '22023';
    end if;
    clean := jsonb_build_object('kind', 'ranking', 'order', to_jsonb(ids));
  else
    raise exception 'Resultado inválido.' using errcode = '22023';
  end if;

  if placement and kind <> 'ranking' then
    raise exception 'Este torneio pontua por colocação: informe a ordem da mesa.' using errcode = '22023';
  end if;
  if not placement and kind = 'ranking' then
    raise exception 'Informe vencedor ou empate.' using errcode = '22023';
  end if;
  if not (ids <@ seats) then
    raise exception 'Resultado com jogador fora da mesa.' using errcode = '22023';
  end if;

  insert into public.result_reports (tournament_id, round_number, table_number, player_id, entry_id, result)
  values (tid, round_no, mine.table_number, pid, mine.entry_id, clean)
  on conflict (tournament_id, round_number, player_id) do update set
    table_number = excluded.table_number,
    entry_id = excluded.entry_id,
    result = excluded.result,
    updated_at = now()
  returning * into r;
  return r;
end
$$;

/** Apaga o lançamento do jogador logado na rodada em andamento (enquanto o organizador não lançou a mesa). */
create function public.withdraw_result_report(tid text, round_no integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.my_open_table(tid, round_no);
  delete from public.result_reports r
  where r.tournament_id = tid and r.round_number = round_no and r.player_id = public.my_player_id();
end
$$;

revoke execute on function public.my_open_table(text, integer) from public, anon, authenticated;
revoke execute on function public.report_result(text, integer, jsonb) from public, anon;
revoke execute on function public.withdraw_result_report(text, integer) from public, anon;
grant execute on function public.report_result(text, integer, jsonb) to authenticated;
grant execute on function public.withdraw_result_report(text, integer) to authenticated;
