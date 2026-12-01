-- Histórico dos torneios de Commander no Supabase.
--
-- O app continua local-first: o torneio vive no navegador (localStorage) e,
-- quando há internet e um organizador logado, é enviado inteiro para
-- `save_tournament(payload)`, que atualiza tudo numa transação:
--
--   players            cadastro de jogadores entre torneios (só o nome é público)
--   player_contacts    e-mail / id do EventLink de cada jogador (só organizadores)
--   tournaments        torneio + documento público (sem e-mails) para as páginas de histórico
--   tournament_docs    documento completo do app (com e-mails), para abrir em outro computador
--   tournament_entries inscrição de um jogador num torneio: comandante, lista, classificação final
--   matches            mesas de cada rodada, com o resultado
--   match_seats        quem sentou em cada mesa, em que assento e como terminou
--
-- Leitura pública: torneios encerrados (e as inscrições, listas e partidas deles).
-- Escrita: só usuários cadastrados em `organizers`.

-- Organizadores --------------------------------------------------------------

create table public.organizers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text,
  created_at timestamptz not null default now()
);

create function public.is_organizer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.organizers where user_id = auth.uid())
$$;

-- Tabelas --------------------------------------------------------------------

create table public.players (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
create index players_name_idx on public.players (lower(name));

create table public.player_contacts (
  player_id uuid primary key references public.players (id) on delete cascade,
  email text unique,
  eventlink_id text unique
);

create table public.tournaments (
  id text primary key,
  name text not null,
  date date,
  status text not null check (status in ('registration', 'swiss', 'top', 'finished')),
  player_count integer not null default 0,
  champion_entry_id text,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
create index tournaments_date_idx on public.tournaments (date desc);

create table public.tournament_docs (
  tournament_id text primary key references public.tournaments (id) on delete cascade,
  doc jsonb not null
);

create table public.tournament_entries (
  tournament_id text not null references public.tournaments (id) on delete cascade,
  id text not null,
  player_id uuid not null references public.players (id),
  name text not null,
  commander text,
  decklist text,
  dropped_after_round integer,
  rank integer,
  points numeric not null default 0,
  wins integer not null default 0,
  draws integer not null default 0,
  losses integer not null default 0,
  byes integer not null default 0,
  matches integer not null default 0,
  win_rate numeric not null default 0,
  opponent_win_rate numeric not null default 0,
  top_cut_seed integer,
  champion boolean not null default false,
  primary key (tournament_id, id)
);
create index tournament_entries_player_idx on public.tournament_entries (player_id);

create table public.matches (
  tournament_id text not null references public.tournaments (id) on delete cascade,
  round_number integer not null,
  table_number integer not null,
  stage text not null check (stage in ('swiss', 'top')),
  label text not null,
  bye boolean not null default false,
  result jsonb,
  started_at timestamptz,
  primary key (tournament_id, round_number, table_number)
);

create table public.match_seats (
  tournament_id text not null,
  round_number integer not null,
  table_number integer not null,
  entry_id text not null,
  seat integer not null,
  outcome text check (outcome in ('win', 'draw', 'loss', 'bye')),
  placement integer,
  primary key (tournament_id, round_number, table_number, entry_id),
  foreign key (tournament_id, round_number, table_number)
    references public.matches (tournament_id, round_number, table_number) on delete cascade,
  foreign key (tournament_id, entry_id)
    references public.tournament_entries (tournament_id, id) on delete cascade
);
create index match_seats_entry_idx on public.match_seats (tournament_id, entry_id);

-- Segurança (RLS) ------------------------------------------------------------

alter table public.organizers enable row level security;
alter table public.players enable row level security;
alter table public.player_contacts enable row level security;
alter table public.tournaments enable row level security;
alter table public.tournament_docs enable row level security;
alter table public.tournament_entries enable row level security;
alter table public.matches enable row level security;
alter table public.match_seats enable row level security;

create function public.is_public_tournament(tid text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.tournaments where id = tid and status = 'finished')
$$;

create policy "organizador vê o próprio cadastro" on public.organizers
  for select to authenticated using (user_id = auth.uid());

-- Leitura: torneios encerrados para todos; tudo para organizadores.
create policy "leitura" on public.tournaments
  for select using (status = 'finished' or public.is_organizer());
create policy "leitura" on public.tournament_entries
  for select using (public.is_public_tournament(tournament_id) or public.is_organizer());
create policy "leitura" on public.matches
  for select using (public.is_public_tournament(tournament_id) or public.is_organizer());
create policy "leitura" on public.match_seats
  for select using (public.is_public_tournament(tournament_id) or public.is_organizer());
create policy "leitura" on public.players
  for select using (
    public.is_organizer()
    or exists (
      select 1 from public.tournament_entries e
      where e.player_id = players.id and public.is_public_tournament(e.tournament_id)
    )
  );

-- Dados pessoais e escrita: só organizadores.
create policy "organizadores" on public.player_contacts
  for all to authenticated using (public.is_organizer()) with check (public.is_organizer());
create policy "organizadores" on public.tournament_docs
  for all to authenticated using (public.is_organizer()) with check (public.is_organizer());
create policy "escrita" on public.players
  for all to authenticated using (public.is_organizer()) with check (public.is_organizer());
create policy "escrita" on public.tournaments
  for all to authenticated using (public.is_organizer()) with check (public.is_organizer());
create policy "escrita" on public.tournament_entries
  for all to authenticated using (public.is_organizer()) with check (public.is_organizer());
create policy "escrita" on public.matches
  for all to authenticated using (public.is_organizer()) with check (public.is_organizer());
create policy "escrita" on public.match_seats
  for all to authenticated using (public.is_organizer()) with check (public.is_organizer());

-- Estatísticas ----------------------------------------------------------------
-- `security_invoker`: as views respeitam o RLS de quem consulta (o público só
-- soma torneios encerrados).

create view public.player_stats with (security_invoker = true) as
with entries as (
  select e.player_id,
         count(*) as tournaments,
         count(*) filter (where e.champion) as titles,
         count(*) filter (where e.top_cut_seed is not null) as top_cuts,
         max(t.date) as last_played
  from public.tournament_entries e
  join public.tournaments t on t.id = e.tournament_id
  group by e.player_id
), seats as (
  select e.player_id,
         count(*) filter (where s.outcome in ('win', 'draw', 'loss')) as matches,
         count(*) filter (where s.outcome = 'win') as wins,
         count(*) filter (where s.outcome = 'draw') as draws,
         count(*) filter (where s.outcome = 'loss') as losses
  from public.match_seats s
  join public.tournament_entries e on e.tournament_id = s.tournament_id and e.id = s.entry_id
  group by e.player_id
)
select p.id, p.name, en.tournaments, en.titles, en.top_cuts, en.last_played,
       coalesce(se.matches, 0) as matches, coalesce(se.wins, 0) as wins,
       coalesce(se.draws, 0) as draws, coalesce(se.losses, 0) as losses
from public.players p
join entries en on en.player_id = p.id
left join seats se on se.player_id = p.id;

create view public.commander_stats with (security_invoker = true) as
with seats as (
  select e.commander,
         count(*) filter (where s.outcome in ('win', 'draw', 'loss')) as matches,
         count(*) filter (where s.outcome = 'win') as wins
  from public.match_seats s
  join public.tournament_entries e on e.tournament_id = s.tournament_id and e.id = s.entry_id
  where e.commander is not null
  group by e.commander
)
select e.commander,
       count(*) as entries,
       count(distinct e.player_id) as players,
       count(*) filter (where e.champion) as titles,
       count(*) filter (where e.top_cut_seed is not null) as top_cuts,
       coalesce(max(se.matches), 0) as matches,
       coalesce(max(se.wins), 0) as wins,
       max(t.date) as last_played
from public.tournament_entries e
join public.tournaments t on t.id = e.tournament_id
left join seats se on se.commander = e.commander
where e.commander is not null
group by e.commander;

grant select on public.player_stats, public.commander_stats to anon, authenticated;

-- Salvar / excluir -----------------------------------------------------------

/** Remove jogadores que ficaram sem nenhuma inscrição. */
create function public.delete_orphan_players()
returns void
language sql
security invoker
set search_path = public
as $$
  delete from players p where not exists (select 1 from tournament_entries e where e.player_id = p.id)
$$;

/**
 * Salva o torneio inteiro (formato de `toCloudPayload` em app/domain/cloud.ts).
 * Cada inscrição é ligada a um jogador do cadastro: a ligação já existente,
 * senão pelo e-mail, senão pelo id do EventLink, senão pelo nome. Uma
 * inscrição com e-mail só se liga pelo nome a um jogador ainda sem e-mail (e
 * o e-mail passa a ser dele); sem nenhuma correspondência, cria um jogador novo.
 * Retorna o `updated_at` gravado.
 */
create function public.save_tournament(payload jsonb)
returns timestamptz
language plpgsql
security invoker
set search_path = public
as $$
declare
  t jsonb := payload -> 'tournament';
  tid text := t ->> 'id';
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

  insert into tournaments (id, name, date, status, player_count, champion_entry_id, data, created_at, updated_at, updated_by)
  values (
    tid,
    t ->> 'name',
    case when t ->> 'date' ~ '^\d{4}-\d{2}-\d{2}$' then (t ->> 'date')::date end,
    t ->> 'status',
    coalesce((t ->> 'player_count')::int, 0),
    t ->> 'champion_entry_id',
    t -> 'data',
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

  -- Partidas são regravadas por inteiro; inscrições que saíram do torneio são apagadas.
  delete from matches where tournament_id = tid;
  delete from tournament_entries
  where tournament_id = tid
    and id not in (select x ->> 'id' from jsonb_array_elements(coalesce(payload -> 'entries', '[]')) x);

  for e in select * from jsonb_array_elements(coalesce(payload -> 'entries', '[]')) loop
    entry_name := trim(e ->> 'name');
    mail := nullif(lower(trim(e ->> 'email')), '');
    ext := nullif(trim(e ->> 'external_id'), '');
    pid := null;

    select te.player_id into pid from tournament_entries te where te.tournament_id = tid and te.id = e ->> 'id';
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
      tournament_id, id, player_id, name, commander, decklist, dropped_after_round, rank, points,
      wins, draws, losses, byes, matches, win_rate, opponent_win_rate, top_cut_seed, champion
    )
    values (
      tid, e ->> 'id', pid, entry_name, e ->> 'commander', e ->> 'decklist', (e ->> 'dropped_after_round')::int,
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

  -- O cadastro mostra o nome usado na inscrição mais recente do jogador.
  update players p set name = latest.name
  from (
    select distinct on (te.player_id) te.player_id, te.name
    from tournament_entries te
    join tournaments tt on tt.id = te.tournament_id
    where te.player_id in (select player_id from tournament_entries where tournament_id = tid)
    order by te.player_id, tt.date desc nulls last, tt.created_at desc
  ) latest
  where p.id = latest.player_id and p.name <> latest.name;

  perform public.delete_orphan_players();
  return saved_at;
end
$$;

create function public.delete_tournament(tid text)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.is_organizer() then
    raise exception 'Apenas organizadores podem excluir torneios.' using errcode = '42501';
  end if;
  delete from tournaments where id = tid;
  perform public.delete_orphan_players();
end
$$;

-- Funções: leitura de permissão para todos; escrita só para usuários logados
-- (e, dentro delas, só organizadores).
revoke execute on function public.save_tournament(jsonb) from public, anon;
revoke execute on function public.delete_tournament(text) from public, anon;
revoke execute on function public.delete_orphan_players() from public, anon;
grant execute on function public.save_tournament(jsonb) to authenticated;
grant execute on function public.delete_tournament(text) to authenticated;
grant execute on function public.delete_orphan_players() to authenticated;
grant execute on function public.is_organizer() to anon, authenticated;
grant execute on function public.is_public_tournament(text) to anon, authenticated;
