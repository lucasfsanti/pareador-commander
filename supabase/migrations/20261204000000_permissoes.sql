-- Permissões de tabela explícitas para os papéis da API do Supabase.
--
-- Projetos em que o Supabase não concede acesso automático às tabelas novas
-- (opção "expor automaticamente novas tabelas" desligada) respondem
-- "permission denied for table ..." até que os GRANTs sejam dados. As regras
-- de RLS das migrações anteriores continuam decidindo quais linhas cada um
-- vê ou altera; aqui só se libera o acesso à tabela em si.
--
-- anon          visitante sem login: só leitura do que é público
-- authenticated jogador ou organizador logado

grant usage on schema public to anon, authenticated;

-- Leitura pública (as views usam security_invoker e respeitam o RLS).
grant select on
  public.players,
  public.tournaments,
  public.tournament_entries,
  public.matches,
  public.match_seats,
  public.player_stats,
  public.commander_stats
to anon, authenticated;

-- Logados: tabelas privadas (o RLS deixa cada um ver só o que pode) e
-- escrita (o RLS só permite a organizadores; jogadores mexem na própria
-- inscrição e no nome pelas funções do banco).
grant select on
  public.organizers,
  public.player_contacts,
  public.tournament_docs,
  public.registrations
to authenticated;

grant insert, update, delete on
  public.players,
  public.player_contacts,
  public.tournaments,
  public.tournament_docs,
  public.tournament_entries,
  public.matches,
  public.match_seats,
  public.registrations
to authenticated;

-- Funções chamadas pelo site (as de escrita já recusam quem não pode usá-las).
grant execute on function public.is_organizer() to anon, authenticated;
grant execute on function public.my_player_id() to anon, authenticated;
grant execute on function public.registered_players(text) to anon, authenticated;
grant execute on function
  public.save_tournament(jsonb),
  public.delete_tournament(text),
  public.delete_orphan_players(),
  public.ensure_profile(text),
  public.update_profile(text),
  public.register_for_tournament(text, text, text),
  public.withdraw_registration(text),
  public.my_decklists()
to authenticated;
