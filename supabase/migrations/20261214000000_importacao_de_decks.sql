-- Importação de listas pelo link do deck (Edge Functions `importar-archidekt`
-- e `importar-moxfield`, supabase/functions/).
--
-- 1. Cache das listas importadas (`deck_import_cache`): a lista já convertida
--    para o formato MTG Arena, por plataforma e id do deck. A função devolve a
--    lista guardada por até 5 minutos sem buscar o deck de novo (clique duplo,
--    link colado de novo, organizador conferindo logo depois do jogador).
--    Erros não são guardados. Linhas com mais de 1 dia são apagadas a cada
--    gravação.
--
-- 2. Limite de pedidos por plataforma (`deck_import_throttle` e
--    `reserve_deck_import_slot`): o Moxfield aceita no máximo 1 pedido por
--    segundo, contando todas as instâncias da função. Cada busca reserva a
--    próxima vez livre (a trava da linha deixa um pedido de cada vez) e espera
--    até ela chegar.
--
-- Só as Edge Functions (com a chave service_role) usam estas tabelas e esta
-- função. As listas ficam secretas até o fim do torneio, então o cache não
-- pode ser lido pela chave pública: RLS ligado e nenhuma regra para anon e
-- authenticated. Quem pudesse gravar no cache poderia trocar a lista de um
-- deck, então só a service_role grava.

create table public.deck_import_cache (
  platform   text        not null,
  deck_id    text        not null,
  name       text,
  decklist   text        not null,
  fetched_at timestamptz not null default now(),
  primary key (platform, deck_id)
);

create table public.deck_import_throttle (
  platform  text        primary key,
  next_slot timestamptz not null default '-infinity'
);

alter table public.deck_import_cache enable row level security;
alter table public.deck_import_throttle enable row level security;

revoke all on public.deck_import_cache, public.deck_import_throttle from public, anon, authenticated;
grant select, insert, update, delete on public.deck_import_cache to service_role;
grant select, insert, update on public.deck_import_throttle to service_role;

/**
 * Reserva a próxima vez livre para buscar um deck na plataforma e devolve
 * quantos milissegundos esperar até ela (0 = pode buscar já). Devolve -1, sem
 * reservar, se a espera passaria de `max_wait_ms` (muitas importações ao mesmo
 * tempo). Usa o relógio de verdade (`clock_timestamp`), não o início da
 * transação.
 */
create function public.reserve_deck_import_slot(platform text, interval_ms integer, max_wait_ms integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  agora timestamptz := clock_timestamp();
  vez timestamptz;
begin
  insert into public.deck_import_throttle (platform) values (reserve_deck_import_slot.platform)
    on conflict do nothing;

  select greatest(t.next_slot, agora) into vez
    from public.deck_import_throttle t
    where t.platform = reserve_deck_import_slot.platform
    for update;

  if vez - agora > make_interval(secs => max_wait_ms / 1000.0) then
    return -1;
  end if;

  update public.deck_import_throttle t
    set next_slot = vez + make_interval(secs => interval_ms / 1000.0)
    where t.platform = reserve_deck_import_slot.platform;

  return ceil(extract(epoch from (vez - agora)) * 1000)::integer;
end
$$;

revoke execute on function public.reserve_deck_import_slot(text, integer, integer) from public, anon, authenticated;
grant execute on function public.reserve_deck_import_slot(text, integer, integer) to service_role;
