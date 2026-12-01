-- Contas de jogadores, inscrição online e acompanhamento ao vivo.
--
-- - Cada jogador tem uma conta (Supabase Auth) ligada a um registro em
--   `players`: o nome vem do cadastro; o e-mail, da conta.
-- - O jogador se inscreve no torneio pela página pública (`registrations`);
--   o app do organizador baixa as inscrições e as aplica ao torneio.
-- - Torneios, mesas e classificação ficam públicos desde a abertura das
--   inscrições, para acompanhar as rodadas pelo celular. As listas só ficam
--   públicas com o torneio encerrado: antes disso `save_tournament` não as
--   grava nas tabelas públicas.

-- Cadastro ligado à conta ----------------------------------------------------

alter table public.players add column user_id uuid unique references auth.users (id) on delete set null;

create function public.my_player_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.players where user_id = auth.uid()
$$;

-- Leitura pública ao vivo ----------------------------------------------------

drop policy "leitura" on public.tournaments;
drop policy "leitura" on public.tournament_entries;
drop policy "leitura" on public.matches;
drop policy "leitura" on public.match_seats;
drop policy "leitura" on public.players;
drop function public.is_public_tournament(text);

create policy "leitura" on public.tournaments for select using (true);
create policy "leitura" on public.tournament_entries for select using (true);
create policy "leitura" on public.matches for select using (true);
create policy "leitura" on public.match_seats for select using (true);
create policy "leitura" on public.players for select using (true);

-- Estatísticas contam só torneios encerrados.
create or replace view public.player_stats with (security_invoker = true) as
with entries as (
  select e.player_id,
         count(*) as tournaments,
         count(*) filter (where e.champion) as titles,
         count(*) filter (where e.top_cut_seed is not null) as top_cuts,
         max(t.date) as last_played
  from public.tournament_entries e
  join public.tournaments t on t.id = e.tournament_id
  where t.status = 'finished'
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
  where t.status = 'finished'
  group by e.player_id
)
select p.id, p.name, en.tournaments, en.titles, en.top_cuts, en.last_played,
       coalesce(se.matches, 0) as matches, coalesce(se.wins, 0) as wins,
       coalesce(se.draws, 0) as draws, coalesce(se.losses, 0) as losses
from public.players p
join entries en on en.player_id = p.id
left join seats se on se.player_id = p.id;

create or replace view public.commander_stats with (security_invoker = true) as
with seats as (
  select e.commander,
         count(*) filter (where s.outcome in ('win', 'draw', 'loss')) as matches,
         count(*) filter (where s.outcome = 'win') as wins
  from public.match_seats s
  join public.tournament_entries e on e.tournament_id = s.tournament_id and e.id = s.entry_id
  join public.tournaments t on t.id = s.tournament_id
  where e.commander is not null and t.status = 'finished'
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
where e.commander is not null and t.status = 'finished'
group by e.commander;

-- Perfil ---------------------------------------------------------------------

/**
 * Garante o cadastro do jogador logado e o retorna. Na primeira vez, se já
 * existir no histórico um jogador com o e-mail (confirmado) da conta, a conta
 * assume esse jogador — e o histórico dele. Nome: o informado, senão o dado
 * no cadastro da conta, senão o início do e-mail.
 */
create function public.ensure_profile(display_name text default null)
returns public.players
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  p public.players;
  mail text;
  confirmed timestamptz;
  meta_name text;
  wanted text := nullif(left(trim(display_name), 60), '');
begin
  if uid is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;

  select * into p from public.players where user_id = uid;
  if found then
    if wanted is not null and wanted <> p.name then
      update public.players set name = wanted where id = p.id returning * into p;
    end if;
    return p;
  end if;

  select lower(u.email), u.email_confirmed_at, u.raw_user_meta_data ->> 'name'
  into mail, confirmed, meta_name
  from auth.users u where u.id = uid;

  wanted := coalesce(wanted, nullif(left(trim(meta_name), 60), ''), split_part(mail, '@', 1), 'Jogador');

  if mail is not null and confirmed is not null then
    select pl.* into p
    from public.player_contacts c
    join public.players pl on pl.id = c.player_id
    where c.email = mail and pl.user_id is null;
  end if;

  if p.id is not null then
    update public.players set user_id = uid, name = wanted where id = p.id returning * into p;
  else
    insert into public.players (name, user_id) values (wanted, uid) returning * into p;
    if mail is not null and not exists (select 1 from public.player_contacts where email = mail) then
      insert into public.player_contacts (player_id, email) values (p.id, mail);
    end if;
  end if;
  return p;
end
$$;

/** Troca o nome do jogador logado (aparece nas mesas e no histórico). */
create function public.update_profile(display_name text)
returns public.players
language plpgsql
security definer
set search_path = ''
as $$
begin
  if nullif(trim(display_name), '') is null then
    raise exception 'Informe seu nome.' using errcode = '22023';
  end if;
  return public.ensure_profile(display_name);
end
$$;

-- Inscrições -----------------------------------------------------------------

create table public.registrations (
  tournament_id text not null references public.tournaments (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  commander text check (length(commander) <= 300),
  decklist text check (length(decklist) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (tournament_id, player_id)
);
create index registrations_player_idx on public.registrations (player_id);

alter table public.registrations enable row level security;

-- A lista é secreta: cada jogador vê só a própria inscrição; organizadores veem todas.
create policy "própria ou organizador" on public.registrations
  for select to authenticated using (player_id = public.my_player_id() or public.is_organizer());
create policy "organizadores" on public.registrations
  for all to authenticated using (public.is_organizer()) with check (public.is_organizer());

/** Inscreve o jogador logado (ou atualiza a inscrição) enquanto as inscrições estiverem abertas. */
create function public.register_for_tournament(tid text, commander text default null, decklist text default null)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  pid uuid := (public.ensure_profile()).id;
  r public.registrations;
begin
  if not exists (select 1 from public.tournaments where id = tid and status = 'registration') then
    raise exception 'As inscrições deste torneio estão encerradas.' using errcode = '22023';
  end if;
  insert into public.registrations (tournament_id, player_id, commander, decklist)
  values (tid, pid, nullif(trim(commander), ''), nullif(trim(decklist), ''))
  on conflict (tournament_id, player_id) do update set
    commander = excluded.commander,
    decklist = excluded.decklist,
    updated_at = now()
  returning * into r;
  return r;
end
$$;

/** Cancela a inscrição do jogador logado enquanto as inscrições estiverem abertas. */
create function public.withdraw_registration(tid text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.tournaments where id = tid and status = 'registration') then
    raise exception 'As inscrições deste torneio estão encerradas; fale com o organizador.' using errcode = '22023';
  end if;
  delete from public.registrations where tournament_id = tid and player_id = public.my_player_id();
end
$$;

/** Quem se inscreveu online (sem a lista), para a página pública do evento. */
create function public.registered_players(tid text)
returns table (player_id uuid, name text, commander text, registered_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.player_id, p.name, r.commander, r.created_at
  from public.registrations r
  join public.players p on p.id = r.player_id
  where r.tournament_id = tid
  order by r.created_at
$$;

-- Salvar (substitui a versão da primeira migração) ----------------------------

/**
 * Como antes, com três mudanças:
 * - a inscrição que vem com `player_id` (jogador inscrito pela conta) é ligada direto a ele;
 * - listas só são gravadas nas tabelas públicas com o torneio encerrado;
 * - jogadores com conta mantêm o nome do cadastro (não o da última inscrição).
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
      (select jsonb_agg(p.value - 'decklist' order by p.ordinality) from jsonb_array_elements(public_data -> 'players') with ordinality p),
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
      tournament_id, id, player_id, name, commander, decklist, dropped_after_round, rank, points,
      wins, draws, losses, byes, matches, win_rate, opponent_win_rate, top_cut_seed, champion
    )
    values (
      tid, e ->> 'id', pid, entry_name, e ->> 'commander',
      case when lists_public then e ->> 'decklist' end,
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

/** Jogadores sem inscrição em torneio nem conta são removidos. */
create or replace function public.delete_orphan_players()
returns void
language sql
security invoker
set search_path = public
as $$
  delete from players p
  where p.user_id is null
    and not exists (select 1 from tournament_entries e where e.player_id = p.id)
    and not exists (select 1 from registrations r where r.player_id = p.id)
$$;

revoke execute on function public.ensure_profile(text) from public, anon;
revoke execute on function public.update_profile(text) from public, anon;
revoke execute on function public.register_for_tournament(text, text, text) from public, anon;
revoke execute on function public.withdraw_registration(text) from public, anon;
grant execute on function public.ensure_profile(text) to authenticated;
grant execute on function public.update_profile(text) to authenticated;
grant execute on function public.register_for_tournament(text, text, text) to authenticated;
grant execute on function public.withdraw_registration(text) to authenticated;
grant execute on function public.my_player_id() to anon, authenticated;
grant execute on function public.registered_players(text) to anon, authenticated;
