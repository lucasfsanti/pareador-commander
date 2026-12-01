# Histórico online (Supabase)

O app continua **local-first**: durante o evento tudo é salvo no navegador (localStorage), com ou
sem internet. Com o Supabase configurado e um **organizador logado**, cada torneio alterado é
enviado ao banco alguns segundos depois da última mudança — e, se a internet cair, quando ela voltar.

O que fica guardado:

| Tabela | Conteúdo | Quem lê |
| --- | --- | --- |
| `players` | cadastro de jogadores entre torneios (nome) | público* |
| `player_contacts` | e-mail e id do EventLink de cada jogador | só organizadores |
| `tournaments` | torneio + documento sem e-mails (usado pelas páginas de histórico) | público* |
| `tournament_docs` | documento completo do app (com e-mails), para abrir em outro computador | só organizadores |
| `tournament_entries` | inscrição: comandante, **lista**, classificação final, top cut, campeão | público* |
| `matches` / `match_seats` | mesas de cada rodada, resultado, assento e resultado de cada jogador | público* |
| `player_stats` / `commander_stats` | views com o retrospecto de jogadores e comandantes | público* |

\* O público (sem login) só vê **torneios encerrados**. Torneios em andamento — inclusive as listas
— só aparecem para organizadores. Só organizadores gravam.

Cada inscrição é ligada a um jogador do cadastro pelo **e-mail**, senão pelo **id do EventLink**,
senão pelo **nome** (sem diferenciar maiúsculas). Uma vez ligada, a inscrição mantém o jogador
mesmo se o nome for corrigido; o cadastro mostra o nome usado no torneio mais recente.

Se o mesmo torneio for alterado em dois computadores ao mesmo tempo, vale o último envio. Para
continuar um torneio em outro computador, abra-o pelo **Histórico → Abrir para editar**.

## Configuração

1. Crie um projeto em [supabase.com](https://supabase.com) (o plano gratuito basta).
2. Rode a migração: no painel, **SQL Editor** → cole o conteúdo de
   [`supabase/migrations/20261201000000_historico.sql`](../supabase/migrations/20261201000000_historico.sql)
   → **Run**. (Ou, com a [CLI do Supabase](https://supabase.com/docs/guides/cli): `supabase link` e `supabase db push`.)
3. Crie as contas dos organizadores em **Authentication → Users → Add user** (e-mail e senha) e,
   para não aceitar cadastros de qualquer pessoa, desligue **Authentication → Sign In / Providers →
   Allow new users to sign up**.
4. Dê permissão de organizador a cada conta, no **SQL Editor**:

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

- **Entrar** (canto superior direito): login do organizador. O mesmo botão mostra o estado:
  *Salvo online*, *A enviar*, *Offline* ou *Erro ao salvar*. O login fica guardado no navegador e
  continua valendo se o app for aberto sem internet.
- **Histórico** (menu): torneios, jogadores e comandantes. Cada torneio tem classificação, rodadas
  e listas; cada jogador, a página com o retrospecto, as colocações e as listas de cada torneio.
- **Excluir deste navegador** (Regras do torneio) apaga só a cópia local. Para apagar do banco,
  use **Excluir do histórico** na página do torneio no histórico (organizadores).
- Torneios criados antes de configurar o Supabase são enviados assim que um organizador entrar
  no navegador onde eles estão.
