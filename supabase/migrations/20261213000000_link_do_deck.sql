-- Link do deck: além da lista no formato MTG Arena, o jogador pode cadastrar o
-- endereço do deck no site onde ele está (Moxfield, Archidekt, LigaMagic…),
-- para os outros verem o deck com as cartas.
--
-- O link revela o deck, então segue a regra da lista: secreto até o fim do
-- torneio.
-- - `registrations.deck_url`: inscrição online (o jogador e organizadores leem);
-- - `tournament_entries.deck_url`: só gravado com o torneio encerrado;
-- - no documento público do torneio (`tournaments.data`), `deckUrl` dos
--   jogadores sai antes do fim, como `decklist`;
-- - `my_decklists` devolve também o link, para o jogador ver o próprio antes do
--   fim e reaproveitar numa nova inscrição.
--
-- Formato aceito: http:// ou https://, sem espaços, até 500 caracteres. O site
-- confere o mesmo (`checkDeckUrl`, app/domain/deckUrl.ts) e completa o
-- https:// quando falta. Mudou num lugar, mude no outro.
--
-- Rode esta migração antes de publicar a versão do site que tem o campo: o
-- site novo lê e grava a coluna `deck_url`.

/** Problema do link do deck, ou null se ele pode ser gravado (inclusive vazio). */
create function public.deck_url_error(deck_url text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when deck_url is null or btrim(deck_url) = '' then null
    when length(btrim(deck_url)) > 500 or btrim(deck_url) !~* '^https?://[^[:space:]/?#]+\.[^[:space:]]+$'
      then 'Link inválido: cole o endereço do deck no site (ex.: https://moxfield.com/decks/…).'
  end
$$;

grant execute on function public.deck_url_error(text) to anon, authenticated;

alter table public.registrations
  add column deck_url text constraint registrations_link_do_deck check (public.deck_url_error(deck_url) is null);
alter table public.tournament_entries
  add column deck_url text constraint tournament_entries_link_do_deck check (public.deck_url_error(deck_url) is null);

-- Inscrição online com o link ----------------------------------------------

-- A assinatura muda (novo parâmetro): a versão de 3 parâmetros sai para a
-- chamada do site não ficar ambígua entre as duas.
drop function public.register_for_tournament(text, text, text);

/** Como antes (lista conferida pelo tamanho), agora com o link do deck. */
create function public.register_for_tournament(tid text, commander text default null, decklist text default null, deck_url text default null)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  pid uuid := (public.ensure_profile()).id;
  r public.registrations;
  problem text := coalesce(public.decklist_error(decklist), public.deck_url_error(deck_url));
begin
  if not exists (select 1 from public.tournaments where id = tid and status = 'registration') then
    raise exception 'As inscrições deste torneio estão encerradas.' using errcode = '22023';
  end if;
  if problem is not null then
    raise exception '%', problem using errcode = '22023';
  end if;
  insert into public.registrations (tournament_id, player_id, commander, decklist, deck_url)
  values (tid, pid, nullif(trim(commander), ''), nullif(trim(decklist), ''), nullif(trim(deck_url), ''))
  on conflict (tournament_id, player_id) do update set
    commander = excluded.commander,
    decklist = excluded.decklist,
    deck_url = excluded.deck_url,
    updated_at = now()
  returning * into r;
  return r;
end
$$;

revoke execute on function public.register_for_tournament(text, text, text, text) from public, anon;
grant execute on function public.register_for_tournament(text, text, text, text) to authenticated;

-- Salvar (substitui a versão de 20261202000000_inscricoes_online.sql) --------

/**
 * Como antes, gravando também o link do deck (`deck_url`) com o torneio
 * encerrado e tirando `deckUrl` do documento público antes disso.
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
      tid, e ->> 'id', pid, entry_name, e ->> 'commander',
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

-- Minhas listas, com o link -------------------------------------------------

-- O tipo de retorno muda (nova coluna): a função é recriada.
drop function public.my_decklists();

/**
 * Como antes (listas do jogador logado em torneios não encerrados), com o link
 * do deck. Entram também as inscrições só com o link, sem a lista.
 */
create function public.my_decklists()
returns table (
  tournament_id text,
  entry_id text,
  name text,
  date date,
  status text,
  player_count integer,
  commander text,
  decklist text,
  deck_url text
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.tournament_id, e.id, t.name, t.date, t.status, t.player_count,
         coalesce(p.value ->> 'commander', e.commander),
         nullif(p.value ->> 'decklist', ''), nullif(p.value ->> 'deckUrl', '')
  from public.tournament_entries e
  join public.tournaments t on t.id = e.tournament_id
  join public.tournament_docs d on d.tournament_id = e.tournament_id
  cross join lateral jsonb_array_elements(d.doc -> 'players') p
  where e.player_id = public.my_player_id()
    and t.status <> 'finished'
    and p.value ->> 'id' = e.id
    and (nullif(p.value ->> 'decklist', '') is not null or nullif(p.value ->> 'deckUrl', '') is not null)
  union all
  select r.tournament_id, null, t.name, t.date, t.status, t.player_count, r.commander, r.decklist, r.deck_url
  from public.registrations r
  join public.tournaments t on t.id = r.tournament_id
  where r.player_id = public.my_player_id()
    and t.status <> 'finished'
    and (r.decklist is not null or r.deck_url is not null)
    and not exists (
      select 1 from public.tournament_entries e
      where e.tournament_id = r.tournament_id and e.player_id = r.player_id
    )
$$;

revoke execute on function public.my_decklists() from public, anon;
grant execute on function public.my_decklists() to authenticated;
