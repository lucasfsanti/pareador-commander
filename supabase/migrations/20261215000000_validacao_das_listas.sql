-- Validação das listas: mais formatos de exportação (issue #24).
--
-- Mesma leitura de `parseArenaDecklist` (app/domain/decklist.ts), que agora
-- também aceita:
-- - cabeçalhos Commanders/Comandantes, Companions, Main/Mainboard/Main deck,
--   Side, Maybe/Considering e Tokens; com ":" ou "(N)" no fim ou "//" no
--   começo ("Commander (1)", "//Main" do Deckstats). Sideboard, maybeboard e
--   tokens não contam;
-- - marcas no fim da linha: `*F*`, `*E*`, `*CMDR*`, `[Categoria]` e
--   `^etiqueta^` (Archidekt). Cartas com `{noDeck}` na categoria (Maybeboard
--   e Sideboard do Archidekt) não contam;
-- - formato MTGO: sem seção Commander (nem comandante marcado) e sem
--   companion, um Sideboard de 1 ou 2 cartas que completa exatamente 100 é
--   o(s) comandante(s) e conta;
-- - quantidade 0 é erro.
-- Mudou a regra num lugar, mude no outro.
--
-- `create or replace`: a regra `registrations_tamanho_da_lista` e
-- `register_for_tournament` passam a usar a versão nova sem outra mudança.

create or replace function public.decklist_error(decklist text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  mark_pattern constant text := '\s+(\*[A-Za-z]+\*|\[[^]]*\]|\^[^^]*\^)$';
  lines text[];
  line text;
  header text;
  mark text;
  section text := 'deck';
  card_section text;
  is_commander boolean;
  outside_deck boolean;
  qty numeric;
  cards integer := 0;
  has_commander boolean := false;
  commander_count numeric := 0;
  deck_count numeric := 0;
  side_count numeric := 0;
  companion_count numeric := 0;
  main_count numeric;
begin
  if decklist is null or btrim(decklist, E' \t\r\n') = '' then
    return null;
  end if;

  lines := regexp_split_to_array(replace(decklist, E'\r', ''), E'\n');
  for i in 1 .. coalesce(array_length(lines, 1), 0) loop
    line := btrim(lines[i], E' \t');
    continue when line = '';

    header := lower(line);
    header := regexp_replace(header, '^//\s*', '');
    header := regexp_replace(header, '\s*:$', '');
    header := btrim(regexp_replace(header, '\s*\(\d+\)$', ''));
    if header in ('about', 'sobre') then section := 'about'; continue; end if;
    if header in ('commander', 'commanders', 'comandante', 'comandantes') then section := 'commander'; continue; end if;
    if header in ('companion', 'companions', 'companheiro') then section := 'companion'; continue; end if;
    if header in ('deck', 'main', 'mainboard', 'main deck', 'maindeck') then section := 'deck'; continue; end if;
    if header in ('sideboard', 'side') then section := 'side'; continue; end if;
    if header in ('maybeboard', 'maybe', 'considering', 'tokens', 'token') then section := 'sideboard'; continue; end if;
    continue when line like '//%' or line like '#%';
    continue when section = 'about';

    -- Marcas no fim da linha: "*F*", "*CMDR*", "[Commander{top}]", "[Maybeboard{noDeck}]", "^Have^"
    is_commander := false;
    outside_deck := false;
    loop
      mark := (regexp_match(line, mark_pattern))[1];
      exit when mark is null;
      if lower(mark) = '*cmdr*' then is_commander := true; end if;
      if left(mark, 1) = '[' then
        if mark ~* '\{nodeck\}' then outside_deck := true; end if;
        if 'commander' = any (
          select lower(btrim(regexp_replace(c, '\{[^}]*\}', '', 'g')))
          from unnest(string_to_array(substr(mark, 2, length(mark) - 2), ',')) as c
        ) then is_commander := true; end if;
      end if;
      line := rtrim(regexp_replace(line, mark_pattern, ''));
    end loop;

    -- "1 Sol Ring", "1x Sol Ring", "1 Sol Ring (C21) 263"
    qty := (regexp_match(line, '^(\d{1,9})\s*x?\s+\S'))[1]::numeric;
    if qty is null then
      return format('Linha %s não reconhecida: “%s”', i, btrim(lines[i], E' \t'));
    end if;
    if qty = 0 then
      return format('Linha %s com quantidade 0: “%s”', i, btrim(lines[i], E' \t'));
    end if;
    cards := cards + 1;

    card_section := section;
    if outside_deck then
      card_section := 'sideboard';
    elsif is_commander and section = 'deck' then
      card_section := 'commander';
    end if;

    if card_section = 'commander' then
      has_commander := true;
      commander_count := commander_count + qty;
    elsif card_section = 'deck' then
      deck_count := deck_count + qty;
    elsif card_section = 'companion' then
      companion_count := companion_count + qty;
    elsif card_section = 'side' then
      side_count := side_count + qty;
    end if;
  end loop;

  if cards = 0 then
    return 'Nenhuma carta na lista. Para se inscrever sem lista, deixe o campo em branco.';
  end if;

  main_count := commander_count + deck_count;
  -- Formato MTGO: o comandante no Sideboard.
  if not has_commander and companion_count = 0
     and side_count between 1 and 2 and deck_count + side_count = 100 then
    main_count := 100;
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
