# Eventos online, contas e histórico (Supabase)

O app do organizador continua **local-first**: durante o evento tudo é salvo no navegador
(localStorage), com ou sem internet. Com o Supabase configurado e um **organizador logado**, cada
torneio alterado é enviado ao banco alguns segundos depois da última mudança — e, se a internet
cair, quando ela voltar.

Com isso, o site ganha um lado público:

- **Contas de jogador.** Cada jogador cria a conta em `/conta` (nome, e-mail, senha). Nome e e-mail
  vêm desse cadastro — não são digitados de novo a cada torneio. Quem já jogou antes e cria a conta
  com o mesmo e-mail (confirmado) herda o próprio histórico.
- **Inscrição pelo celular.** Na página pública do evento (`/eventos/:id`) o jogador logado se inscreve
  mandando a lista (formato MTG Arena, validada na hora), pode trocar a lista e cancelar enquanto as
  inscrições estiverem abertas. O app do organizador baixa as inscrições a cada 15 s e elas entram
  no torneio sozinhas (com um aviso na tela).
- **Acompanhamento ao vivo.** A mesma página mostra a rodada atual com **a mesa e o assento do
  jogador** em destaque, a classificação e as rodadas anteriores. Ela se atualiza sozinha a cada 15 s.
  O timer da rodada fica só com o organizador (e no telão).
- **Listas secretas até o fim.** Antes do torneio terminar, as listas não são gravadas em nenhuma
  tabela pública. Cada jogador vê só as próprias listas — na página de jogador dele, logado, e no
  formulário de inscrição —, e o organizador vê todas. Com o torneio encerrado, as listas ficam
  públicas no evento e na página de cada jogador.

O que fica guardado:

| Tabela | Conteúdo | Quem lê |
| --- | --- | --- |
| `players` | cadastro de jogadores (nome), ligado à conta quando o jogador tem uma | público |
| `player_contacts` | e-mail e id do EventLink de cada jogador | só organizadores |
| `registrations` | inscrição online: comandante e lista | o próprio jogador e organizadores |
| `tournaments` | torneio + documento sem e-mails (e sem listas antes do fim), para as páginas públicas | público |
| `tournament_docs` | documento completo do app (com e-mails e listas), para abrir em outro computador | só organizadores |
| `tournament_entries` | jogador no torneio: comandante, classificação, top cut, campeão; a **lista** só com o torneio encerrado | público |
| `matches` / `match_seats` | mesas de cada rodada, resultado, assento e resultado de cada jogador | público |
| `player_stats` / `commander_stats` | views com o retrospecto de jogadores e comandantes (torneios encerrados) | público |

Só organizadores gravam torneios; jogadores só mexem na própria inscrição e no próprio nome, pelas
funções `register_for_tournament`, `withdraw_registration` e `update_profile`. A função `my_decklists`
devolve ao jogador logado as próprias listas de torneios ainda não encerrados.

Inscrições feitas pela conta já chegam ligadas ao jogador. As digitadas pelo organizador (quem não
tem conta, importação do EventLink) são ligadas ao cadastro pelo **e-mail**, senão pelo **id do EventLink**,
senão pelo **nome** (sem diferenciar maiúsculas). Uma vez ligada, a inscrição mantém o jogador
mesmo se o nome for corrigido; o cadastro de quem não tem conta mostra o nome usado no torneio mais recente (quem tem conta usa o
nome do próprio cadastro).

Se o mesmo torneio for alterado em dois computadores ao mesmo tempo, vale o último envio. Para
continuar um torneio em outro computador, abra-o pela página do evento → **Abrir para editar**.

## Configuração

1. Crie um projeto em [supabase.com](https://supabase.com) (o plano gratuito basta).
2. Rode as migrações, **na ordem**: no painel, **SQL Editor** → cole o conteúdo de cada arquivo →
   **Run**:
   1. [`supabase/migrations/20261201000000_historico.sql`](../supabase/migrations/20261201000000_historico.sql)
   2. [`supabase/migrations/20261202000000_inscricoes_online.sql`](../supabase/migrations/20261202000000_inscricoes_online.sql)
   3. [`supabase/migrations/20261203000000_minhas_listas.sql`](../supabase/migrations/20261203000000_minhas_listas.sql)

   (Ou, com a [CLI do Supabase](https://supabase.com/docs/guides/cli): `supabase link` e `supabase db push`.)
3. Autenticação, em **Authentication**:
   - **Sign In / Providers → Email**: deixe **Allow new users to sign up** ligado (os jogadores criam
     a própria conta) e **Confirm email** ligado — é a confirmação do e-mail que garante que só o dono
     de um e-mail herda o histórico ligado a ele.
   - **URL Configuration**: em **Site URL**, o endereço do site (ex.: `https://usuario.github.io/pareador-commander/`);
     em **Redirect URLs**, acrescente `https://usuario.github.io/pareador-commander/conta` (para onde
     levam os links de confirmação e de nova senha). Para testar localmente, também `http://localhost:3000/conta`.
   - O envio de e-mails do plano gratuito tem limite baixo por hora; para eventos grandes, configure
     um SMTP próprio em **Authentication → Emails → SMTP Settings**.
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
4. O botão do canto superior direito mostra o envio: *Salvo online*, *A enviar*, *Offline* ou
   *Erro ao salvar*. O login fica guardado e continua valendo se o app abrir sem internet.

Jogador: **Eventos** (menu) → evento → **Entrar ou criar conta** → colar a lista → **Inscrever-me**.
Durante o torneio, a mesma página mostra a mesa dele. **Minha conta** lista as inscrições e leva ao
histórico pessoal, onde ele vê as próprias listas mesmo antes de o torneio terminar.

- **Excluir deste navegador** (Regras do torneio) apaga só a cópia local. Para apagar do banco,
  use **Excluir do histórico** na página pública do evento (organizadores).
- Torneios criados antes de configurar o Supabase são enviados assim que um organizador entrar
  no navegador onde eles estão.
