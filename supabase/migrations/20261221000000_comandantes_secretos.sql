-- Comandantes secretos até o sorteio da 1ª rodada.
--
-- Enquanto o torneio está nas inscrições (status `registration`), ninguém vê o
-- comandante dos outros, nem o organizador: cada um vê só o próprio. Quando a
-- 1ª rodada é sorteada, os comandantes aparecem como antes. As listas e os
-- links continuam secretos até o fim do torneio.
--
-- O app do organizador ainda recebe os comandantes (pela tabela
-- `registrations` e pelo documento completo em `tournament_docs`), porque é ele
-- quem os publica no sorteio; as telas dele é que não os mostram
-- (`app/domain/secrecy.ts`).
--
-- No banco:
-- - no documento público do torneio (`tournaments.data`), `commander` dos
--   jogadores e `artFocus` (chave = nome da carta) saem antes do sorteio;
-- - `tournament_entries.commander`: só gravado depois do sorteio;
-- - `registered_players` (página pública) devolve o comandante só depois do
--   sorteio ou o do próprio jogador;
-- - `my_commanders` devolve os comandantes do jogador logado nos torneios ainda
--   nas inscrições, para ele ver o próprio na página do evento e na dele.
--
-- O site faz o mesmo (`commandersArePublic`, app/domain/secrecy.ts, e
-- `publicTournament`, app/domain/cloud.ts). Mudou num lugar, mude no outro.

-- Salvar (substitui a versão de 20261213000000_link_do_deck.sql) -------------

/**
 * Como antes, sem os comandantes nas partes públicas enquanto o torneio está
 * nas inscrições.
 */
create or replace function public.save_tournament(payload jsonb)
returns timestamptz
language plpgsql
security invoker
set search_path = public
as $$
declare
  t jsonb := payload -> 'tournament';
  tid text := t ->> 'id';
  lists_public boolean := (payload -> 'tournament' ->> 'status') = 'finished';
  commanders_public boolean := (payload -> 'tournament' ->> 'status') is distinct from 'registration';
  public_data jsonb;
  e jsonb;
  pid uuid;
  mail text;
  ext text;
  entry_name text;
  saved_at timestamptz := now();
begin
  if not public.is_organizer() then
    raise exception 'Apenas organizadores podem salvar torneios.' using errcode = '42501';
  end if;
  if tid is null or t ->> 'name' is null then
    raise exception 'Torneio inválido.' using errcode = '22023';
  end if;

  public_data := t -> 'data';
  if not lists_public and jsonb_typeof(public_data -> 'players') = 'array' then
    public_data := jsonb_set(public_data, '{players}', coalesce(
      (select jsonb_agg(p.value - 'decklist' - 'deckUrl' order by p.ordinality) from jsonb_array_elements(public_data -> 'players') with ordinality p),
      '[]'::jsonb
    ));
  end if;
  -- Antes do sorteio da 1ª rodada, saem os comandantes e o foco das artes (que é guardado pelo nome da carta).
  if not commanders_public then
    public_data := public_data - 'artFocus';
    if jsonb_typeof(public_data -> 'players') = 'array' then
      public_data := jsonb_set(public_data, '{players}', coalesce(
        (select jsonb_agg(p.value - 'commander' order by p.ordinality) from jsonb_array_elements(public_data -> 'players') with ordinality p),
        '[]'::jsonb
      ));
    end if;
  end if;

  insert into tournaments (id, name, date, status, player_count, champion_entry_id, data, created_at, updated_at, updated_by)
  values (
    tid,
    t ->> 'name',
    case when t ->> 'date' ~ '^\d{4}-\d{2}-\d{2}$' then (t ->> 'date')::date end,
    t ->> 'status',
    coalesce((t ->> 'player_count')::int, 0),
    t ->> 'champion_entry_id',
    public_data,
    coalesce((t ->> 'created_at')::timestamptz, saved_at),
    saved_at,
    auth.uid()
  )
  on conflict (id) do update set
    name = excluded.name,
    date = excluded.date,
    status = excluded.status,
    player_count = excluded.player_count,
    champion_entry_id = excluded.champion_entry_id,
    data = excluded.data,
    updated_at = excluded.updated_at,
    updated_by = excluded.updated_by;

  insert into tournament_docs (tournament_id, doc) values (tid, payload -> 'doc')
  on conflict (tournament_id) do update set doc = excluded.doc;

  delete from matches where tournament_id = tid;
  delete from tournament_entries
  where tournament_id = tid
    and id not in (select x ->> 'id' from jsonb_array_elements(coalesce(payload -> 'entries', '[]')) x);

  for e in select * from jsonb_array_elements(coalesce(payload -> 'entries', '[]')) loop
    entry_name := trim(e ->> 'name');
    mail := nullif(lower(trim(e ->> 'email')), '');
    ext := nullif(trim(e ->> 'external_id'), '');
    pid := null;

    if e ->> 'player_id' ~ '^[0-9a-fA-F-]{36}$' then
      select p.id into pid from players p where p.id = (e ->> 'player_id')::uuid;
    end if;
    if pid is null then
      select te.player_id into pid from tournament_entries te where te.tournament_id = tid and te.id = e ->> 'id';
    end if;
    if pid is null and mail is not null then
      select c.player_id into pid from player_contacts c where c.email = mail;
    end if;
    if pid is null and ext is not null then
      select c.player_id into pid from player_contacts c where c.eventlink_id = ext;
    end if;
    if pid is null then
      select p.id into pid from players p
      where lower(p.name) = lower(entry_name)
        and (mail is null or not exists (select 1 from player_contacts c where c.player_id = p.id and c.email is not null))
      order by p.created_at
      limit 1;
    end if;
    if pid is null then
      insert into players (name) values (entry_name) returning id into pid;
    end if;

    if mail is not null and not exists (select 1 from player_contacts c where c.email = mail) then
      insert into player_contacts (player_id, email) values (pid, mail)
      on conflict (player_id) do update set email = excluded.email where player_contacts.email is null;
    end if;
    if ext is not null and not exists (select 1 from player_contacts c where c.eventlink_id = ext) then
      insert into player_contacts (player_id, eventlink_id) values (pid, ext)
      on conflict (player_id) do update set eventlink_id = excluded.eventlink_id where player_contacts.eventlink_id is null;
    end if;

    insert into tournament_entries (
      tournament_id, id, player_id, name, commander, decklist, deck_url, dropped_after_round, rank, points,
      wins, draws, losses, byes, matches, win_rate, opponent_win_rate, top_cut_seed, champion
    )
    values (
      tid, e ->> 'id', pid, entry_name, case when commanders_public then e ->> 'commander' end,
      case when lists_public then e ->> 'decklist' end,
      -- Link fora do formato não derruba o envio do torneio: só não é gravado.
      case when lists_public and public.deck_url_error(e ->> 'deck_url') is null then nullif(trim(e ->> 'deck_url'), '') end,
      (e ->> 'dropped_after_round')::int,
      (e ->> 'rank')::int, coalesce((e ->> 'points')::numeric, 0),
      coalesce((e ->> 'wins')::int, 0), coalesce((e ->> 'draws')::int, 0), coalesce((e ->> 'losses')::int, 0),
      coalesce((e ->> 'byes')::int, 0), coalesce((e ->> 'matches')::int, 0),
      coalesce((e ->> 'win_rate')::numeric, 0), coalesce((e ->> 'opponent_win_rate')::numeric, 0),
      (e ->> 'top_cut_seed')::int, coalesce((e ->> 'champion')::boolean, false)
    )
    on conflict (tournament_id, id) do update set
      player_id = excluded.player_id,
      name = excluded.name,
      commander = excluded.commander,
      decklist = excluded.decklist,
      deck_url = excluded.deck_url,
      dropped_after_round = excluded.dropped_after_round,
      rank = excluded.rank,
      points = excluded.points,
      wins = excluded.wins,
      draws = excluded.draws,
      losses = excluded.losses,
      byes = excluded.byes,
      matches = excluded.matches,
      win_rate = excluded.win_rate,
      opponent_win_rate = excluded.opponent_win_rate,
      top_cut_seed = excluded.top_cut_seed,
      champion = excluded.champion;
  end loop;

  insert into matches (tournament_id, round_number, table_number, stage, label, bye, result, started_at)
  select tid, (m ->> 'round_number')::int, (m ->> 'table_number')::int, m ->> 'stage', m ->> 'label',
         coalesce((m ->> 'bye')::boolean, false), nullif(m -> 'result', 'null'::jsonb), (m ->> 'started_at')::timestamptz
  from jsonb_array_elements(coalesce(payload -> 'matches', '[]')) m
  on conflict do nothing;

  insert into match_seats (tournament_id, round_number, table_number, entry_id, seat, outcome, placement)
  select tid, (m ->> 'round_number')::int, (m ->> 'table_number')::int, s ->> 'entry_id', (s ->> 'seat')::int,
         s ->> 'outcome', (s ->> 'placement')::int
  from jsonb_array_elements(coalesce(payload -> 'matches', '[]')) m,
       jsonb_array_elements(coalesce(m -> 'seats', '[]')) s
  where exists (select 1 from tournament_entries te where te.tournament_id = tid and te.id = s ->> 'entry_id')
  on conflict do nothing;

  -- Sem conta: o cadastro mostra o nome usado na inscrição mais recente.
  update players p set name = latest.name
  from (
    select distinct on (te.player_id) te.player_id, te.name
    from tournament_entries te
    join tournaments tt on tt.id = te.tournament_id
    where te.player_id in (select player_id from tournament_entries where tournament_id = tid)
    order by te.player_id, tt.date desc nulls last, tt.created_at desc
  ) latest
  where p.id = latest.player_id and p.user_id is null and p.name <> latest.name;

  perform public.delete_orphan_players();
  return saved_at;
end
$$;

-- Inscritos online (substitui a versão de 20261202000000_inscricoes_online.sql)

/** Quem se inscreveu online (sem a lista), com o comandante só depois do sorteio da 1ª rodada. */
create or replace function public.registered_players(tid text)
returns table (player_id uuid, name text, commander text, registered_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.player_id, p.name,
         case
           when t.status <> 'registration' or r.player_id = public.my_player_id() then r.commander
         end,
         r.created_at
  from public.registrations r
  join public.players p on p.id = r.player_id
  join public.tournaments t on t.id = r.tournament_id
  where r.tournament_id = tid
  order by r.created_at
$$;

-- Meus comandantes -----------------------------------------------------------

/**
 * Comandantes do jogador logado nos torneios ainda nas inscrições: os do
 * documento do organizador (inscrição digitada ou já sincronizada) e os das
 * inscrições online ainda não sincronizadas.
 */
create function public.my_commanders()
returns table (tournament_id text, entry_id text, commander text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.tournament_id, e.id, nullif(p.value ->> 'commander', '')
  from public.tournament_entries e
  join public.tournaments t on t.id = e.tournament_id
  join public.tournament_docs d on d.tournament_id = e.tournament_id
  cross join lateral jsonb_array_elements(d.doc -> 'players') p
  where e.player_id = public.my_player_id()
    and t.status = 'registration'
    and p.value ->> 'id' = e.id
    and nullif(p.value ->> 'commander', '') is not null
  union all
  select r.tournament_id, null, r.commander
  from public.registrations r
  join public.tournaments t on t.id = r.tournament_id
  where r.player_id = public.my_player_id()
    and t.status = 'registration'
    and r.commander is not null
    and not exists (
      select 1 from public.tournament_entries e
      where e.tournament_id = r.tournament_id and e.player_id = r.player_id
    )
$$;

revoke execute on function public.my_commanders() from public, anon;
grant execute on function public.my_commanders() to authenticated;

-- Torneios que já estão nas inscrições ---------------------------------------

update public.tournaments t
set data = jsonb_set(t.data - 'artFocus', '{players}', coalesce(
  (select jsonb_agg(p.value - 'commander' order by p.ordinality) from jsonb_array_elements(t.data -> 'players') with ordinality p),
  '[]'::jsonb
))
where t.status = 'registration' and jsonb_typeof(t.data -> 'players') = 'array';

update public.tournament_entries e
set commander = null
from public.tournaments t
where t.id = e.tournament_id and t.status = 'registration' and e.commander is not null;
