-- Tamanho da lista conferido também no banco.
--
-- O site já recusa, antes de enviar, listas fora do tamanho. Aqui a mesma
-- regra vale para quem chamar a API direto:
-- - exatamente 100 cartas contando o(s) comandante(s) (partner e Background
--   incluídos), ou 101 com um companion;
-- - sem lista (campo vazio) também vale: só o comandante, ou nada;
-- - sideboard/maybeboard não conta.
--
-- A leitura segue `parseArenaDecklist` (app/domain/decklist.ts): seções
-- About/Sobre, Commander/Comandante, Companion/Companheiro, Deck,
-- Sideboard/Maybeboard; linhas de carta "N Nome (SET) 123", com coleção e
-- número opcionais; linhas em branco e comentários (// ou #) são ignorados.
-- Mudou a regra num lugar, mude no outro.
--
-- Vale para as inscrições online (`registrations`). Os torneios salvos pelo
-- organizador (`save_tournament`) não são recusados por isso: o app dele já
-- bloqueia a inscrição com lista fora do tamanho, e recusar o envio inteiro
-- de um torneio por causa de uma lista antiga ou importada pararia a
-- sincronização do evento.

/**
 * Problema da lista, ou null se ela pode ser inscrita (inclusive vazia).
 * As mensagens são as mesmas do site.
 */
create function public.decklist_error(decklist text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  lines text[];
  line text;
  header text;
  section text := 'deck';
  qty numeric;
  cards integer := 0;
  main_count numeric := 0;
  companion_count numeric := 0;
begin
  if decklist is null or btrim(decklist, E' \t\r\n') = '' then
    return null;
  end if;

  lines := regexp_split_to_array(replace(decklist, E'\r', ''), E'\n');
  for i in 1 .. coalesce(array_length(lines, 1), 0) loop
    line := btrim(lines[i], E' \t');
    continue when line = '' or line like '//%' or line like '#%';

    header := lower(regexp_replace(line, ':$', ''));
    if header in ('about', 'sobre') then section := 'about'; continue; end if;
    if header in ('commander', 'comandante') then section := 'commander'; continue; end if;
    if header in ('companion', 'companheiro') then section := 'companion'; continue; end if;
    if header = 'deck' then section := 'deck'; continue; end if;
    if header in ('sideboard', 'maybeboard') then section := 'sideboard'; continue; end if;
    continue when section = 'about';

    -- "1 Sol Ring", "1x Sol Ring", "1 Sol Ring (C21) 263"
    qty := (regexp_match(line, '^(\d{1,9})\s*x?\s+\S'))[1]::numeric;
    if qty is null then
      return format('Linha %s não reconhecida: “%s”', i, line);
    end if;
    cards := cards + 1;
    if section in ('commander', 'deck') then
      main_count := main_count + qty;
    elsif section = 'companion' then
      companion_count := companion_count + qty;
    end if;
  end loop;

  if cards = 0 then
    return 'Nenhuma carta na lista. Para se inscrever sem lista, deixe o campo em branco.';
  end if;
  if companion_count > 1 then
    return format('%s cartas na seção Companion; só pode haver um companion.', companion_count);
  end if;
  if main_count <> 100 then
    if companion_count > 0 then
      return format('A lista tem %s cartas contando o(s) comandante(s) e o companion; precisa ter exatamente 101.', main_count + companion_count);
    end if;
    return format('A lista tem %s cartas contando o(s) comandante(s); precisa ter exatamente 100 (101 com companion).', main_count);
  end if;
  return null;
end
$$;

grant execute on function public.decklist_error(text) to anon, authenticated;

/** Como antes, recusando a lista fora do tamanho com a mesma mensagem do site. */
create or replace function public.register_for_tournament(tid text, commander text default null, decklist text default null)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  pid uuid := (public.ensure_profile()).id;
  r public.registrations;
  problem text := public.decklist_error(decklist);
begin
  if not exists (select 1 from public.tournaments where id = tid and status = 'registration') then
    raise exception 'As inscrições deste torneio estão encerradas.' using errcode = '22023';
  end if;
  if problem is not null then
    raise exception '%', problem using errcode = '22023';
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

-- Garantia na própria tabela, para qualquer caminho de escrita. `not valid`:
-- inscrições que já existem não são conferidas; só as novas e as alteradas.
alter table public.registrations
  add constraint registrations_tamanho_da_lista check (public.decklist_error(decklist) is null) not valid;
