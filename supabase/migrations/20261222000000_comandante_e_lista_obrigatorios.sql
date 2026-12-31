-- Comandante e lista obrigatórios na inscrição.
--
-- O organizador escolhe, nas regras do torneio, o que é obrigatório
-- (`settings.deckRequirement`, no documento público `tournaments.data`):
-- `none` (Livre, ou ausente), `commander` (o comandante) ou `decklist` (a lista
-- e o comandante). A inscrição online confere o mesmo que o site (`missingRequirements`,
-- app/domain/requirements.ts): o comandante precisa vir preenchido (o site o
-- manda quando foi escolhido ou lido da lista) e a lista conta com o texto ou
-- só com o link do deck. Mudou num lugar, mude no outro.
--
-- No nível Livre, nada muda. Inscrições feitas antes da regra continuam
-- valendo; o organizador é avisado ao parear a 1ª rodada.

-- Inscrição online (substitui a versão de 20261213000000_link_do_deck.sql) ---

/** Como antes, recusando a inscrição sem o comandante ou a lista quando o torneio os exige. */
create or replace function public.register_for_tournament(tid text, commander text default null, decklist text default null, deck_url text default null)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  pid uuid := (public.ensure_profile()).id;
  r public.registrations;
  problem text := coalesce(public.decklist_error(decklist), public.deck_url_error(deck_url));
  settings jsonb;
  needs_commander boolean;
  needs_list boolean;
  has_list boolean := nullif(trim(decklist), '') is not null or nullif(trim(deck_url), '') is not null;
begin
  select t.data -> 'settings' into settings from public.tournaments t where t.id = tid and t.status = 'registration';
  if not found then
    raise exception 'As inscrições deste torneio estão encerradas.' using errcode = '22023';
  end if;
  if problem is not null then
    raise exception '%', problem using errcode = '22023';
  end if;
  needs_commander := coalesce(settings ->> 'deckRequirement', 'none') in ('commander', 'decklist') and nullif(trim(commander), '') is null;
  needs_list := coalesce(settings ->> 'deckRequirement', 'none') = 'decklist' and not has_list;
  if needs_commander and needs_list then
    raise exception 'Falta o comandante e a lista do deck (ou o link dele), obrigatórios neste torneio.' using errcode = '22023';
  elsif needs_commander then
    raise exception 'Falta o comandante, obrigatório neste torneio.' using errcode = '22023';
  elsif needs_list then
    raise exception 'Falta a lista do deck (ou o link dele), obrigatória neste torneio.' using errcode = '22023';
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
