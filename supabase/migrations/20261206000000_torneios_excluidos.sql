-- Torneios excluídos do site não voltam pela sincronização.
--
-- Antes, ao excluir um torneio do site, a cópia local em outro computador de
-- organizador continuava lá e, se tivesse mudanças ainda não enviadas (ou
-- nunca tivesse sido enviada daquele navegador), a sincronização a mandava de
-- novo e o torneio voltava ao histórico (e às estatísticas).
--
-- Agora a exclusão deixa registrado o id do torneio:
-- - o banco recusa salvar de novo um torneio excluído (erro `PC410`);
-- - o app de cada organizador, ao sincronizar, apaga a cópia local dos
--   torneios excluídos.
-- Restaurar um backup do torneio no app é o jeito de trazê-lo de volta: o
-- app apaga o registro da exclusão antes de enviar o backup.

create table public.deleted_tournaments (
  id text primary key,
  deleted_at timestamptz not null default now(),
  deleted_by uuid references auth.users (id) on delete set null default auth.uid()
);

alter table public.deleted_tournaments enable row level security;

create policy "organizadores" on public.deleted_tournaments
  for all to authenticated using (public.is_organizer()) with check (public.is_organizer());

grant select, insert, delete on public.deleted_tournaments to authenticated;

/** Recusa gravar um torneio que foi excluído do site. */
create function public.refuse_deleted_tournament()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.deleted_tournaments where id = new.id) then
    raise exception 'Este torneio foi excluído do site.' using errcode = 'PC410';
  end if;
  return new;
end
$$;

create trigger refuse_deleted_tournament
  before insert on public.tournaments
  for each row execute function public.refuse_deleted_tournament();

-- Função de trigger: não precisa ser chamável pela API.
revoke execute on function public.refuse_deleted_tournament() from public, anon, authenticated;

create or replace function public.delete_tournament(tid text)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.is_organizer() then
    raise exception 'Apenas organizadores podem excluir torneios.' using errcode = '42501';
  end if;
  insert into deleted_tournaments (id) values (tid) on conflict (id) do nothing;
  delete from tournaments where id = tid;
  perform public.delete_orphan_players();
end
$$;
