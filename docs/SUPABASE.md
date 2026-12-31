# Eventos online, contas e histórico (Supabase)

O app do organizador continua **local-first**: durante o evento tudo é salvo no navegador
(localStorage), com ou sem internet. Com o Supabase configurado e um **organizador logado**, cada
torneio alterado é enviado ao banco 1 s depois da última mudança (na hora, quando a mudança veio de
uma inscrição ou de um resultado lançado pelos jogadores) — e, se a internet cair, quando ela voltar.

Com isso, o site ganha um lado público:

- **Contas de jogador.** Cada jogador cria a conta em `/conta` (nome, e-mail, senha). Nome e e-mail
  vêm desse cadastro — não são digitados de novo a cada torneio. Quem já jogou antes e cria a conta
  com o mesmo e-mail herda o próprio histórico.
- **Inscrição pelo celular.** Na página pública do evento (`/eventos/:id`) o jogador logado (organizador
  também) se inscreve mandando a lista (formato MTG Arena, validada na hora), pode trocar a lista e cancelar enquanto as
  inscrições estiverem abertas. O app do organizador recebe as inscrições na hora e elas entram
  no torneio sozinhas (com um aviso na tela).
- **Acompanhamento ao vivo.** A mesma página mostra a rodada atual com **a mesa e o assento do
  jogador** em destaque, a classificação e as rodadas anteriores. Ela se atualiza sozinha, na hora.
  O timer da rodada fica só com o organizador (e no telão).
- **Sincronização ao vivo.** O banco avisa, pelo Realtime do Supabase, quando um torneio é salvo, uma
  inscrição muda ou um resultado é lançado (veja [Sincronização ao vivo](#sincronização-ao-vivo)). O
  app do organizador, os outros computadores de organizadores e a página do evento buscam na hora.
- **Listas secretas até o fim.** Antes do torneio terminar, as listas não são gravadas em nenhuma
  tabela pública. Cada jogador vê só as próprias listas — na página de jogador dele, logado, e no
  formulário de inscrição —, e o organizador vê todas. Com o torneio encerrado, as listas ficam
  públicas no evento e na página de cada jogador. O **link do deck** (opcional, Moxfield, Archidekt, LigaMagic…) segue a mesma
  regra.

O que fica guardado:

| Tabela | Conteúdo | Quem lê |
| --- | --- | --- |
| `players` | cadastro de jogadores (nome), ligado à conta quando o jogador tem uma | público |
| `player_contacts` | e-mail e id do EventLink de cada jogador | só organizadores |
| `registrations` | inscrição online: comandante, lista e link do deck | o próprio jogador e organizadores |
| `tournaments` | torneio + documento sem e-mails (e sem listas antes do fim), para as páginas públicas | público |
| `tournament_docs` | documento completo do app (com e-mails e listas), para abrir em outro computador | só organizadores |
| `tournament_entries` | jogador no torneio: comandante, classificação, top cut, campeão; a **lista** e o **link do deck** só com o torneio encerrado | público |
| `matches` / `match_seats` | mesas de cada rodada, resultado, assento e resultado de cada jogador | público |
| `deleted_tournaments` | ids dos torneios excluídos do site (o banco recusa salvá-los de novo) | só organizadores |
| `player_stats` / `commander_stats` | views com o retrospecto de jogadores e comandantes (torneios encerrados) | público |

Só organizadores gravam torneios; jogadores só mexem na própria inscrição e no próprio nome, pelas
funções `register_for_tournament`, `withdraw_registration` e `update_profile`. A função `my_decklists`
devolve ao jogador logado as próprias listas de torneios ainda não encerrados.

O banco também confere o **tamanho da lista** das inscrições online (`decklist_error`, usada por
`register_for_tournament` e por uma regra na tabela `registrations`): exatamente 100 cartas contando
o(s) comandante(s), 101 com um companion, ou sem lista. É a mesma regra do site
(`app/domain/decklist.ts`); mudou num lugar, mude no outro. Os nomes das cartas são conferidos só no site
(no Scryfall), não no banco. Inscrições que já existiam não são
conferidas de novo. Os torneios salvos pelo organizador não são recusados por isso.

Inscrições feitas pela conta já chegam ligadas ao jogador. As digitadas pelo organizador (quem não
tem conta, importação do EventLink) são ligadas ao cadastro pelo **e-mail**, senão pelo **id do EventLink**,
senão pelo **nome** (sem diferenciar maiúsculas). Uma vez ligada, a inscrição mantém o jogador
mesmo se o nome for corrigido; o cadastro de quem não tem conta mostra o nome usado no torneio mais recente (quem tem conta usa o
nome do próprio cadastro).

Se o mesmo torneio for alterado em dois computadores ao mesmo tempo, vale o último envio.

A lista de torneios é uma só, **Eventos**. A página pública e a de organizador são separadas: nas
páginas públicas (Eventos, `/eventos/:id`, jogador, comandante) o organizador vê e pode o mesmo que
qualquer jogador — inscreve só a si mesmo, lança só a própria mesa e, antes do fim, vê só a própria
lista —, com um botão **Gerenciar** a mais (em Eventos, a engrenagem de cada cartão), que abre a
página de organizador (`/torneio/:id`). Se o torneio não está naquele navegador, ele é baixado do
histórico na hora. O banco continua deixando o organizador ler tudo (a página de organizador precisa);
quem filtra nas páginas públicas é o app. Torneio que ainda não foi para o site não tem página
pública: o cartão abre direto a página de organizador.
**Ver página pública**, na página de organizador, abre o link público. Na tela de inscrição do torneio,
**Inscrever-me** inscreve o organizador logado com o nome e o e-mail do cadastro, ligado à conta dele
(`playerId`), como se tivesse se inscrito pelo link. Para o organizador, Eventos
também lista os torneios deste navegador ainda não enviados ao site (sem internet, por exemplo).
Cópias de torneios encerrados, sem mudanças a enviar e paradas há mais de um dia saem do
navegador sozinhas (continuam no site e são baixadas de novo ao abrir).

## Configuração

1. Crie um projeto em [supabase.com](https://supabase.com) (o plano gratuito basta).
2. Rode as migrações, **na ordem**: no painel, **SQL Editor** → cole o conteúdo de cada arquivo →
   **Run**:
   1. [`supabase/migrations/20261201000000_historico.sql`](../supabase/migrations/20261201000000_historico.sql)
   2. [`supabase/migrations/20261202000000_inscricoes_online.sql`](../supabase/migrations/20261202000000_inscricoes_online.sql)
   3. [`supabase/migrations/20261203000000_minhas_listas.sql`](../supabase/migrations/20261203000000_minhas_listas.sql)
   4. [`supabase/migrations/20261204000000_permissoes.sql`](../supabase/migrations/20261204000000_permissoes.sql) —
      libera o acesso às tabelas para os papéis do site (sem ela, projetos que não expõem tabelas
      novas automaticamente mostram “permission denied for table …”)
   5. [`supabase/migrations/20261205000000_retrospecto_comandante.sql`](../supabase/migrations/20261205000000_retrospecto_comandante.sql) —
      retrospecto da página do comandante calculado no banco
   6. [`supabase/migrations/20261206000000_torneios_excluidos.sql`](../supabase/migrations/20261206000000_torneios_excluidos.sql) —
      torneios excluídos do site não voltam pela sincronização e somem dos outros computadores
   7. [`supabase/migrations/20261207000000_tamanho_da_lista.sql`](../supabase/migrations/20261207000000_tamanho_da_lista.sql) —
      o banco recusa inscrições online com lista fora do tamanho (100 cartas, ou 101 com companion)
   8. [`supabase/migrations/20261208000000_tipos_de_torneio.sql`](../supabase/migrations/20261208000000_tipos_de_torneio.sql) —
      estatísticas de jogadores e comandantes e retrospecto por tag (as tags ficam em
      `settings.tags` do documento público do torneio; sem ela, filtrar por tag nas estatísticas falha)
   9. [`supabase/migrations/20261209000000_catalogo_de_tags.sql`](../supabase/migrations/20261209000000_catalogo_de_tags.sql) —
      catálogo das tags já usadas (`tournament_tags`), que não perde uma tag quando os torneios dela
      são excluídos: segue nas sugestões e nos filtros
   10. [`supabase/migrations/20261210000000_filtro_por_varias_tags.sql`](../supabase/migrations/20261210000000_filtro_por_varias_tags.sql) —
       estatísticas e retrospecto filtrados por várias tags (qualquer uma ou todas)
   11. [`supabase/migrations/20261211000000_remove_filtro_de_uma_tag.sql`](../supabase/migrations/20261211000000_remove_filtro_de_uma_tag.sql) —
       remove as funções de filtro por uma tag só, substituídas pelas de várias tags
   12. [`supabase/migrations/20261212000000_classificacao_final.sql`](../supabase/migrations/20261212000000_classificacao_final.sql) —
       classificação final nos torneios encerrados: posição com o campeão em 1º e pontos/V-E-D somando o top cut
   13. [`supabase/migrations/20261213000000_link_do_deck.sql`](../supabase/migrations/20261213000000_link_do_deck.sql) —
       link do deck (Moxfield, Archidekt, LigaMagic…) na inscrição online e no histórico. **Rode antes de publicar
       o site com o campo do link**: o site novo lê e grava a coluna `deck_url` (sem ela, a inscrição online e a
       sincronização das inscrições falham)
   14. [`supabase/migrations/20261214000000_importacao_de_decks.sql`](../supabase/migrations/20261214000000_importacao_de_decks.sql) —
       cache das listas importadas pelo link e limite de pedidos ao Moxfield, usados pelas Edge Functions
       (veja [Importar a lista pelo link](#importar-a-lista-pelo-link))
   15. [`supabase/migrations/20261215000000_validacao_das_listas.sql`](../supabase/migrations/20261215000000_validacao_das_listas.sql) —
       a conferência do tamanho da lista no banco (`decklist_error`) entende os mesmos formatos de exportação
       que o site (outras seções, marcas como `*F*` e `[Maybeboard{noDeck}]`, comandante no Sideboard do
       MTGO) e recusa quantidade 0. **Rode antes de publicar o site novo**: sem ela, o banco recusa listas
       que o site aceita
   16. [`supabase/migrations/20261216000000_resultados_dos_jogadores.sql`](../supabase/migrations/20261216000000_resultados_dos_jogadores.sql) —
       jogadores lançam o resultado da própria mesa (`result_reports`, `report_result`,
       `withdraw_result_report`); fica pendente até o organizador confirmar. **Rode antes de publicar o site
       novo**: sem ela, o botão "Lançar resultado" da página do evento falha (o app do organizador segue
       normal, só sem os lançamentos)
   17. [`supabase/migrations/20261217000000_resultado_sem_confirmacao.sql`](../supabase/migrations/20261217000000_resultado_sem_confirmacao.sql) —
       o resultado lançado pelos jogadores vale sem o organizador confirmar e pode ser contestado até o fim
       da rodada: a mesa com resultado que veio dos jogadores (`resultBy: "players"`) continua aberta a
       lançamentos. Sem ela, o resultado já vale sozinho, mas ninguém consegue contestar depois que o app do
       organizador aplicou
   18. [`supabase/migrations/20261218000000_sincronizacao_ao_vivo.sql`](../supabase/migrations/20261218000000_sincronizacao_ao_vivo.sql) —
       sincronização ao vivo: o banco avisa pelo Realtime quando um torneio, uma inscrição ou um lançamento
       muda (veja [Sincronização ao vivo](#sincronização-ao-vivo)). Sem ela, o site funciona igual, só com a
       busca periódica (a cada 10 s)
   19. [`supabase/migrations/20261219000000_novidades_lidas.sql`](../supabase/migrations/20261219000000_novidades_lidas.sql) —
       avisos de novidades lidos por organizador (`news_reads`): cada conta marca os seus, e o que um marca
       continua aparecendo para os outros, em qualquer computador. Sem ela, os lidos ficam só no navegador
   20. [`supabase/migrations/20261220000000_redefinir_senha.sql`](../supabase/migrations/20261220000000_redefinir_senha.sql) —
       `account_for_password_reset`, que diz à função `redefinir-senha` de qual conta é um jogador e se ela é
       de organizador (só organizadores recebem a resposta). Sem ela, "Redefinir senha" responde que não
       deu para redefinir (veja [Senha redefinida pelo organizador](#senha-redefinida-pelo-organizador))
   21. [`supabase/migrations/20261221000000_comandantes_secretos.sql`](../supabase/migrations/20261221000000_comandantes_secretos.sql) —
       comandantes secretos até o sorteio da 1ª rodada: `save_tournament` tira os comandantes (e o foco das
       artes, guardado pelo nome da carta) do documento público e de `tournament_entries` enquanto o torneio
       está nas inscrições; `registered_players` só devolve o comandante do próprio jogador; `my_commanders`
       devolve ao jogador logado os comandantes dele nesses torneios. Também limpa os torneios que já estão
       nas inscrições. Sem ela, o site novo já não envia nem mostra os comandantes antes do sorteio, mas a
       consulta pública das inscrições online (`registered_players`) ainda os devolve, e o jogador não vê o
       próprio antes do sorteio
   22. [`supabase/migrations/20261222000000_comandante_e_lista_obrigatorios.sql`](../supabase/migrations/20261222000000_comandante_e_lista_obrigatorios.sql) —
       comandante e/ou lista obrigatórios (regras do torneio, `deckRequirement`: Livre, Comandante ou Lista):
       `register_for_tournament` recusa a inscrição online sem o que o torneio exige (a lista conta com o texto
       ou só com o link). Sem ela, o site novo já bloqueia no formulário, mas o banco aceitaria uma inscrição
       feita por fora do site

   (Ou, com a [CLI do Supabase](https://supabase.com/docs/guides/cli): `supabase link` e `supabase db push`.)
3. Autenticação, em **Authentication**:
   - **Sign In / Providers → Email**: deixe **Allow new users to sign up** ligado (os jogadores criam
     a própria conta) e **Confirm email** **desligado**. Por enquanto o projeto não envia e-mails (veja
     [Limitações atuais](#limitações-atuais-sem-envio-de-e-mails)): a conta entra direto ao ser criada.
   - **URL Configuration → Site URL**: o endereço do site publicado, ex.:
     `https://usuario.github.io/pareador-commander/` — troque `usuario` pelo seu usuário do GitHub
     (o endereço exato aparece em *Settings → Pages* do repositório; com domínio próprio, use o domínio).
     **Redirect URLs** só serão necessárias quando o envio de e-mails for configurado (veja
     [Planos futuros](#planos-futuros)).
4. Organizadores: crie a conta deles (pelo próprio site, em `/conta`, ou em **Authentication → Users →
   Add user**) e dê a permissão no **SQL Editor**:

   ```sql
   insert into public.organizers (user_id, name)
   select id, 'Nome do organizador' from auth.users where email = 'organizador@exemplo.com';
   ```

5. Pegue a URL do projeto e a chave pública em **Project Settings → API** (a *anon* ou a
   *publishable key* — **nunca** a *service_role*/*secret*). Ela é pública por natureza: quem
   protege os dados são as regras de RLS da migração.
6. Configure o build:
   - **GitHub Pages:** em *Settings → Secrets and variables → Actions → Variables* do repositório,
     crie `SUPABASE_URL` e `SUPABASE_KEY`. O workflow repassa as duas para o `nuxt generate`.
   - **Local:** copie `.env.example` para `.env` e preencha.

Sem essas variáveis o app funciona como antes, só no navegador, e as telas de histórico e login
não aparecem.

### Importar a lista pelo link

Com o link de um deck do Moxfield ou do Archidekt no campo **Link do deck**, o botão **Importar lista**
preenche a lista. Os dois sites não deixam o navegador buscar o deck de outro site (CORS), então a
busca é feita por uma Edge Function do Supabase para cada plataforma, e cada uma só aceita links de
deck da própria plataforma:

| Função | Busca em | Limite |
| --- | --- | --- |
| `importar-archidekt` | `archidekt.com/api/decks/:id/` | nenhum |
| `importar-moxfield` | `api2.moxfield.com/v3/decks/all/:id`, com o user-agent fornecido pelo Moxfield | 1 pedido a cada 1,5 s, contando todas as instâncias |

A parte comum fica em `supabase/functions/_shared/importar-deck.ts` (reconhecer o link, cache, limite,
resposta), que o site também usa para reconhecer o link. Cada plataforma tem o seu arquivo
(`archidekt.ts`, `moxfield.ts`) com a busca e a conversão para o formato MTG Arena.

- **Cache:** a lista convertida fica guardada por plataforma e id do deck (`deck_import_cache`). Pedidos
  do mesmo deck nos 5 minutos seguintes recebem a lista guardada, sem buscar de novo nem gastar a vez
  no limite; o campo mostra "buscada há X min" e o botão **Buscar de novo**, que busca na hora. Erros
  não são guardados, e linhas com mais de 1 dia são apagadas a cada gravação. Só as funções leem o
  cache: as listas são secretas até o fim do torneio.
- **Limite do Moxfield:** o Moxfield aceita no máximo 1 pedido por segundo e bane o IP e revoga o
  user-agent de quem passar disso. Cada busca reserva a próxima vez livre no banco
  (`reserve_deck_import_slot`) e espera; se a espera passar de 10 s, a função pede para tentar de novo
  em alguns segundos. Se o banco não responder, a função não busca.
- **Condições do Moxfield:** a API não é documentada nem tem suporte, a importação tem de ser gratuita
  para todos, e o user-agent é secreto (não pode ir para o código, que é público, nem para os logs).

Para publicar (com a [CLI do Supabase](https://supabase.com/docs/guides/cli), depois da migração 14):

```bash
supabase functions deploy importar-archidekt --no-verify-jwt
supabase functions deploy importar-moxfield --no-verify-jwt
supabase secrets set MOXFIELD_USER_AGENT='o user-agent enviado pelo Moxfield'
```

O site chama as funções com a chave pública, por isso `--no-verify-jwt`. As funções usam a chave
`service_role` que o próprio Supabase lhes entrega (`SUPABASE_SERVICE_ROLE_KEY`) para o cache e o
limite. Sem o segredo `MOXFIELD_USER_AGENT`, `importar-moxfield` responde que a importação do Moxfield
ainda não está ativa e o campo mostra como exportar a lista.

### Login criado pelo organizador

Jogador que ainda não tem conta: no seletor de jogadores do Playoffs (`/novo`), "Não achou? Criar login"
abre um formulário de nome e e-mail. A Edge Function `criar-login` (`supabase/functions/criar-login`,
regras em `_shared/criar-login.ts`):

1. confere se quem pede é organizador (`is_organizer` com o token do pedido);
2. cria a conta já confirmada, com a **senha temporária** (a mesma para todos, decidida pelo Lucas) e
   `must_change_password: true` nos dados da conta;
3. entra como o jogador novo e chama o `ensure_profile`, que liga a conta ao cadastro com aquele e-mail
   (`players` sem conta) ou cria o cadastro e o contato, e encerra essa sessão. A `service_role` não tem
   permissão nas tabelas de jogadores, então a função não mexe nelas direto. Se essa parte falhar, apaga a
   conta criada;
4. devolve o id do jogador e a senha, que o organizador vê na tela e passa ao jogador.

E-mail que já tem login responde 409 ("busque o jogador pelo e-mail"). Nenhum e-mail é enviado. No
primeiro acesso, o site abre "Troque sua senha" (`TrocarSenhaModal.vue`) até o jogador escolher a dele;
a troca tira a marca da conta. Sem migração: a função usa a chave `service_role` que o Supabase lhe entrega.

A senha temporária é um segredo da função (não vai para o código, que é público):

```bash
supabase functions deploy criar-login --no-verify-jwt
supabase secrets set SENHA_TEMPORARIA='a senha temporária'
```

Publicada com `--no-verify-jwt`, como as outras: a própria função confere o token, perguntando ao banco
(`is_organizer`) com o token de quem chamou, então quem não é organizador recebe 403. Sem o
segredo, a função responde que a criação de login ainda não está ativa. A senha temporária precisa
seguir as regras de senha do projeto (**Authentication → Providers → Email**, tamanho mínimo).

### Senha redefinida pelo organizador

Jogador que esqueceu a senha: o organizador clica em **Redefinir senha** na página do jogador
(`/jogador/:id`, só aparece para organizador, em jogador com conta que não seja ele mesmo) ou em **Minha
conta → Senha de jogador**, onde busca qualquer jogador cadastrado pelo nome ou pelo e-mail. Uma janela
pede a confirmação; confirmado, a Edge Function `redefinir-senha` (`supabase/functions/redefinir-senha`,
regras em `_shared/redefinir-senha.ts`):

1. confere se quem pede é organizador (`is_organizer` com o token do pedido);
2. pergunta ao banco, com o mesmo token, de qual conta é o jogador (`account_for_password_reset`, migração
   20). Jogador sem conta responde 409 ("crie o login pelo seletor de jogadores"); **conta de organizador
   responde 403**: com uma senha conhecida, um organizador poderia entrar na conta de outro;
3. troca a senha pela **senha de redefinição** (a mesma para todos, decidida pelo Lucas) e liga
   `must_change_password: true` nos dados da conta, pela API de contas com a chave `service_role`;
4. devolve a senha, que o organizador vê na tela e passa ao jogador.

A senha antiga deixa de valer na hora. No próximo acesso, o site abre "Troque sua senha"
(`TrocarSenhaModal.vue`, a mesma do login criado pelo organizador) até o jogador escolher a dele. Quem
já estava logado em algum aparelho continua logado e vê a janela quando a sessão se renova. Nenhum
e-mail é enviado.

A senha de redefinição é um segredo da função, separado da senha temporária do `criar-login` (podem ser
iguais ou diferentes):

```bash
supabase functions deploy redefinir-senha --no-verify-jwt
supabase secrets set SENHA_REDEFINIDA='a senha de redefinição'
```

Sem o segredo, a função responde que a redefinição ainda não está ativa. A senha precisa seguir as
regras de senha do projeto (**Authentication → Providers → Email**, tamanho mínimo).

### Sincronização ao vivo

Com a migração 18, gravar em `tournaments`, `registrations` ou `result_reports` dispara
`notify_tournament_change`, que manda pelo Realtime (Broadcast, `realtime.send`) um aviso no canal
`torneio:<id do torneio>`, evento `mudou`, com `{"table": "<tabela>"}`. O aviso não leva dados: quem
recebe busca de novo pelos caminhos de sempre, protegidos pela RLS. Por isso o canal é público (quem
sabe o id do torneio fica sabendo só que algo mudou). Se o aviso falhar, a gravação segue normal.

| Quem ouve | Aviso | O que faz |
| --- | --- | --- |
| App do organizador (torneios do navegador já no site e não encerrados) | `registrations` | baixa as inscrições e aplica |
| | `result_reports` | baixa os lançamentos e aplica |
| | `tournaments` | baixa o torneio alterado em outro computador (se aqui não houver mudança pendente) e tira os excluídos |
| Página do evento (até o torneio encerrar) | `result_reports` | recarrega a mesa do jogador |
| | `tournaments`, `registrations` | recarrega a página |

Avisos que chegam juntos viram uma busca só. A busca periódica continua como rede de segurança: a
cada **10 s** enquanto o canal não está ligado (sem a migração, sem internet, canal recusado) e a
cada **60 s** com ele, só com a página visível; voltar para a aba busca na hora. Depois de aplicar uma
inscrição ou um resultado dos jogadores, o app do organizador salva na hora, sem esperar 1 s.

Em **Realtime → Settings**, deixe ligado o acesso a canais públicos (*Allow public access*, o padrão);
desligado, o site segue com a busca a cada 10 s. Código: `app/domain/liveSync.ts` (canal e tabelas do Commander),
`app/composables/useLiveUpdates.ts` e, na parte comum, o repositório `counter-libs` (`nuvem/liveSync.ts`, `useLiveChannel.ts`).

## Uso

Organizador:

1. Entre (canto superior direito) e crie o torneio em **Novo torneio**. Em poucos segundos ele está
   no site; o botão **Link público** (na página do torneio ou da inscrição) copia/compartilha o
   endereço para divulgar.
2. As inscrições online aparecem sozinhas na lista de inscritos, marcadas como *online*. Quem não tem
   conta pode ser inscrito à mão, como antes. Remover alguém inscrito online também cancela a
   inscrição dele no site (precisa de internet).
3. Ao parear a 1ª rodada as inscrições online se encerram. Inscrições que chegarem até o organizador
   sincronizar entram no suíço como inscrição atrasada.
4. Durante a rodada, os jogadores podem lançar o resultado da própria mesa pela página do evento.
   **Sem contestação, vale sozinho**: o app aplica na mesa na hora (sem o aviso ao vivo, em até 10 s), avisa e mostra *Lançado pelos
   jogadores*. Se alguém da mesa lançar um resultado diferente (contestação), a mesa volta a ficar sem
   resultado, com as versões e quem lançou cada uma: **Confirmar** escolhe uma, e os controles de sempre
   lançam outra. O que você lança não muda mais com os lançamentos dos jogadores. Desfazer o pareamento
   apaga os lançamentos daquela rodada.
5. No canto superior direito ficam dois botões: o do envio (*Salvo online*, *Salvar online*, *Salvando…*,
   *Offline* ou *Erro ao salvar*), que envia na hora o que estiver pendente, e o da conta (seu nome, ou
   *Entrar*), que abre o menu do usuário. Jogadores só veem o da conta. No celular, os dois mostram só o
   ícone. O login fica guardado e continua valendo se o app abrir sem internet.

Jogador: **Eventos** (menu) → evento → **Entrar ou criar conta** → colar a lista → **Inscrever-me**.
Durante o torneio, a mesma página mostra a mesa dele e o botão **Lançar resultado** (ou **Confirmar**
com o que um colega de mesa já lançou). Sem contestação, o resultado vale sem o organizador. **Minha conta** lista as inscrições e leva ao
histórico pessoal, onde ele vê as próprias listas mesmo antes de o torneio terminar.

- **Excluir torneios** (torneios de teste ou criados por engano): botão **Excluir** na aba Regras da
  página de organizador. É uma ação só: o torneio some na hora deste navegador e do banco — página pública,
  inscrições online, **todas as listas enviadas para ele** (na inscrição, no torneio e na cópia do
  organizador), mesas e resultados. Jogadores sem conta que só tinham esse torneio saem do cadastro;
  contas de jogador continuam.
  - Sem internet, sem organizador logado ou com erro no banco, o torneio some daqui do mesmo jeito e a
    exclusão fica pendente: vai sozinha na próxima sincronização, como os envios. Só nesse caso
    aparece um aviso.
  - As cópias locais em outros computadores de organizadores somem, sem aviso, na próxima sincronização
    deles (na hora, com o app aberto e o aviso ao vivo ligado; ou ao abrir o app logado, ao voltar a
    internet ou na busca periódica), mesmo que
    tenham mudanças ainda não enviadas — o torneio não volta. Para trazê-lo de volta, restaure um backup
    dele (**Restaurar backup**, na tela inicial) num navegador com organizador logado.
- Torneios criados antes de configurar o Supabase são enviados assim que um organizador entrar
  no navegador onde eles estão.

## Limitações atuais (sem envio de e-mails)

O serviço de e-mail que vem com o Supabase só envia para os membros da equipe do projeto (e no
máximo 2 e-mails por hora), então o projeto roda **sem confirmação de e-mail** e **sem "esqueci minha
senha"**. Consequências:

- **E-mail não verificado.** O jogador pode digitar um e-mail errado (que vai para o CSV do EventLink)
  ou um e-mail de outra pessoa. Como a conta herda o histórico de quem já jogou com aquele e-mail,
  alguém que saiba o e-mail de outro jogador poderia ficar com o histórico dele (os e-mails não são
  públicos, então o risco é baixo). Se acontecer, corrija pelo **Authentication → Users** (apague a
  conta indevida) e ajuste `players.user_id` no **Table Editor**.
- **Senha esquecida.** Quem lembra a senha atual troca em **Minha conta → Alterar senha**. Quem esqueceu
  é orientado a falar com o organizador, que redefine a senha pelo site (veja
  [Senha redefinida pelo organizador](#senha-redefinida-pelo-organizador)). Contas de organizador não
  são redefinidas por ali; para definir uma senha nova nelas, no **SQL Editor**:

  ```sql
  update auth.users
  set encrypted_password = extensions.crypt('nova-senha', extensions.gen_salt('bf'))
  where email = 'jogador@exemplo.com';
  ```

## Planos futuros

1. **Configurar um SMTP próprio** em **Authentication → Emails → SMTP Settings** (incluído no plano
   gratuito; serviços como Resend, Brevo ou Amazon SES). Com SMTP próprio o limite inicial é de
   30 e-mails por hora, ajustável em **Authentication → Rate Limits** — num evento, vale aumentar ou
   pedir que os jogadores criem a conta antes do dia.
2. **Ligar a confirmação de e-mail** (**Confirm email**) e cadastrar em **URL Configuration → Redirect
   URLs** o endereço da página de conta: `https://usuario.github.io/pareador-commander/conta` (troque
   só `usuario`; `conta` é a página do app para onde o link leva) e, para testes locais,
   `http://localhost:3000/conta`. O app já trata o caso: depois de criar a conta, o jogador vê
   "Confira seu e-mail" e entra depois de confirmar. Com o e-mail confirmado, herdar o histórico passa
   a ser seguro.
3. **"Esqueci minha senha"**: voltar com a opção na tela de conta (`resetPasswordForEmail` levando a
   `/conta`, e o formulário de nova senha no evento `PASSWORD_RECOVERY` do Supabase).
4. **Ligar conta e histórico pelo organizador**: um botão na página do jogador para o organizador
   ligar uma conta a um jogador do histórico (ou juntar dois cadastros da mesma pessoa), em vez de
   depender só do e-mail.
