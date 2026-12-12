-- A lista é conferida só no formato, não no tamanho.
--
-- Decisão de 2026-12-11: a inscrição aceita qualquer lista no formato de
-- exportação do MTG Arena ou em texto simples (Moxfield, Archidekt,
-- LigaMagic…). O número de cartas (100, ou 101 com companion) e o número de
-- companions deixam de ser conferidos. Continua erro:
-- - uma linha que não é cabeçalho de seção, comentário (// ou #) nem carta
--   ("N Nome", "Nx Nome", com coleção e número opcionais e as marcas do fim
--   da linha: *F*, *CMDR*, [Categoria], ^etiqueta^);
-- - quantidade 0;
-- - texto sem nenhuma carta (para não ter lista, o campo fica em branco).
--
-- Mesma leitura de `parseArenaDecklist` (app/domain/decklist.ts). Mudou a
-- regra num lugar, mude no outro.
--
-- `create or replace`: a regra `registrations_tamanho_da_lista` (o nome é
-- histórico) e `register_for_tournament` passam a usar a versão nova sem
-- outra mudança. Substitui a 20261215000000_validacao_das_listas.sql; rodar
-- as duas em ordem dá no mesmo.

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
  section text := 'deck';
  qty numeric;
  cards integer := 0;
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
    if header in (
      'commander', 'commanders', 'comandante', 'comandantes',
      'companion', 'companions', 'companheiro',
      'deck', 'main', 'mainboard', 'main deck', 'maindeck',
      'sideboard', 'side', 'maybeboard', 'maybe', 'considering', 'tokens', 'token'
    ) then
      section := 'cards';
      continue;
    end if;
    continue when line like '//%' or line like '#%';
    continue when section = 'about';

    -- Marcas no fim da linha: "*F*", "*CMDR*", "[Commander{top}]", "^Have^"
    while line ~ mark_pattern loop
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
  end loop;

  if cards = 0 then
    return 'Nenhuma carta na lista. Para se inscrever sem lista, deixe o campo em branco.';
  end if;
  return null;
end
$$;
