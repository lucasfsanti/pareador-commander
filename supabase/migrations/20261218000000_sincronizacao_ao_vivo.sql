-- Sincronização ao vivo dos torneios.
--
-- Até aqui, o app do organizador buscava inscrições e lançamentos a cada 15 s e a
-- página do evento recarregava a cada 15 s. Com esta migração, o banco avisa na
-- hora, pelo Realtime (Broadcast), que algo mudou num torneio: o canal é
-- `torneio:<id>` e o evento `mudou`, com `{"table": "<tabela>"}`.
--
-- O aviso não leva dados: quem recebe busca de novo pelos caminhos de sempre,
-- que continuam protegidos pela RLS. Por isso o canal pode ser público (quem sabe
-- o id do torneio fica sabendo só que algo mudou, e a página do evento já é
-- pública). Sem esta migração o site funciona igual, só com a busca periódica.
--
-- Avisam: tournaments (salvo, criado ou excluído pelo organizador),
-- registrations (inscrição feita, trocada ou cancelada) e result_reports
-- (resultado lançado, confirmado, contestado ou desfeito).

create or replace function public.notify_tournament_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  tid text := (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> tg_argv[0];
begin
  if tid is null then
    return null;
  end if;
  begin
    perform realtime.send(jsonb_build_object('table', tg_table_name), 'mudou', 'torneio:' || tid, false);
  exception when others then
    -- O aviso ao vivo nunca impede a gravação: sem ele, os apps buscam de tempos em tempos.
    null;
  end;
  return null;
end;
$$;

revoke all on function public.notify_tournament_change() from public, anon, authenticated;

drop trigger if exists notify_tournament_change on public.tournaments;
create trigger notify_tournament_change
  after insert or update or delete on public.tournaments
  for each row execute function public.notify_tournament_change('id');

drop trigger if exists notify_tournament_change on public.registrations;
create trigger notify_tournament_change
  after insert or update or delete on public.registrations
  for each row execute function public.notify_tournament_change('tournament_id');

drop trigger if exists notify_tournament_change on public.result_reports;
create trigger notify_tournament_change
  after insert or update or delete on public.result_reports
  for each row execute function public.notify_tournament_change('tournament_id');
