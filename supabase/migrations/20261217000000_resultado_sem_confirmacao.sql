-- Resultado lançado pelos jogadores vale sem o organizador confirmar.
--
-- Regra nova (decidida pelo organizador da Counter em 2026-12-12, substitui
-- "nada vale sem o organizador" da migração `resultados_dos_jogadores`):
-- - o resultado que um jogador lança vale na hora: o app do organizador aplica
--   sozinho no torneio quando busca os lançamentos, e a mesa fica marcada com
--   `"resultBy": "players"` no documento do torneio;
-- - os outros jogadores da mesa podem confirmar (lançar o mesmo resultado) ou
--   lançar outro. Lançar outro é contestar: a mesa volta a ficar sem resultado
--   e o organizador decide;
-- - dá para contestar enquanto a rodada não acaba. Depois que o organizador
--   lança a mesa (sem `resultBy`), os jogadores não lançam mais nela.
--
-- Por isso `my_open_table` só recusa a mesa que tem resultado lançado pelo
-- organizador. A mesa com o resultado que veio dos jogadores continua aberta.
-- As regras do app ficam em `applyPlayerReports` (app/domain/resultReports.ts).
--
-- Pode rodar antes ou depois de publicar o site novo. Até rodar, o resultado
-- já vale sozinho, mas ninguém consegue contestar depois que o app do
-- organizador aplicou.

create or replace function public.my_open_table(tid text, round_no integer)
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
  by_players boolean;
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
    -- O resultado veio dos jogadores (aplicado pelo app do organizador)? Então ainda dá para contestar.
    select coalesce(bool_or(p.value ->> 'resultBy' = 'players'), false) into by_players
    from public.tournaments t,
      jsonb_array_elements(coalesce(t.data -> 'rounds', '[]')) r,
      jsonb_array_elements(coalesce(r.value -> 'pods', '[]')) p
    where t.id = tid
      and (r.value ->> 'number')::integer = current_round
      and (p.value ->> 'table')::integer = tbl;
    if not by_players then
      raise exception 'O organizador já lançou o resultado desta mesa.' using errcode = '22023';
    end if;
  end if;
  return query select me, tbl, stg;
end
$$;

-- `create or replace` mantém as permissões, mas a função continua só interna.
revoke execute on function public.my_open_table(text, integer) from public, anon, authenticated;
