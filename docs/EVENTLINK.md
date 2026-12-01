# Estudo: importar participantes do Wizards EventLink

**Pergunta:** é possível pegar nomes e e-mails dos inscritos num evento do
EventLink para inscrevê-los automaticamente no torneio de cEDH?

**Resposta curta:** os **nomes, sim** (de forma não oficial). Os **e-mails,
provavelmente não**. O app já traz uma importação experimental por script e
uma importação por CSV que funciona com qualquer fonte.

## 1. O que existe oficialmente

| Recurso | Situação |
|---|---|
| API pública / documentada do EventLink | **Não existe.** A Wizards não publica API nem programa de desenvolvedores para o EventLink. |
| Exportar lista de inscritos (CSV) pelo EventLink | **Não encontrado.** O EventLink permite *importar* uma lista (CSV com e-mail da Wizards Account ou nome na coluna A) e imprimir pareamentos/classificação, mas não exporta inscritos com e-mail. |
| Adicionar jogador por e-mail no EventLink | Existe (campo "Add Email"). O sentido é **para dentro** do EventLink. |
| Integrações de terceiros | O TopDeck.gg e o Spicerack fazem o caminho **inverso**: inscrevem lá e depois enviam a lista para o EventLink. O Spicerack exporta CSV com nome, e-mail Spicerack e e-mail da Wizards Account. |

## 2. O caminho não oficial: a API GraphQL interna

A interface web do EventLink (`eventlink.wizards.com`) conversa com uma API
GraphQL interna. O projeto open source **Scrap Trawler** (extensão de
navegador para organizadores, licença MIT) documenta esse uso no código:

- Endpoint: `https://api.tabletop.wizards.com/silverbeak-griffin-service/graphql`
- Autenticação: `Authorization: Bearer <access_token>`, onde o token vem do
  cookie `clientAuth` do domínio `eventlink.wizards.com` (JSON em base64 com
  `access_token`), ou seja, **a sessão do próprio organizador logado**.
- Cabeçalho `x-wotc-client: client:eventlink version:<hash> platform:<os>/<browser>/<versão>`
  (o Scrap Trawler usa um hash aleatório quando não descobre a versão real).
- Consulta `event(id)` → `registeredPlayers { personaId displayName firstName lastName status ... }`.

### E-mails

No código do Scrap Trawler o tipo `Registration` (inscritos) **não pede
`emailAddress`**. Esse campo aparece apenas em `interestedPlayers` (quem
marcou interesse) e nos dados da loja/organização. Não dá para confirmar o
schema sem uma sessão de organizador, então o script do app **tenta** pedir
o e-mail e, se a API recusar o campo, repete a consulta sem ele. O resultado
informa quantos inscritos vieram com e-mail.

Expectativa realista: **nomes completos e `personaId` sim; e-mails só se a
Wizards expuser para o organizador** — o que, por privacidade, é improvável.

## 3. O que foi implementado no app

**Jogadores → Importar → aba EventLink** (experimental):

1. O organizador abre o evento no EventLink, logado.
2. Abre o console do navegador (F12) e cola o script fornecido pelo app
   (`app/domain/eventlinkSnippet.ts`).
3. O script lê o token da sessão, consulta a API e copia um JSON para a área
   de transferência. Nada passa por servidores nossos: a requisição sai do
   navegador do organizador, na sessão dele, direto para a Wizards.
4. O JSON é colado no app, que mostra quantos jogadores (e quantos com
   e-mail) serão inscritos. Duplicatas são ignoradas pelo `personaId`.

Se o cookie `clientAuth` for `HttpOnly` (o script não consegue lê-lo), a
alternativa é a mesma abordagem do Scrap Trawler: uma **extensão de
navegador**, que pode ler cookies com a permissão `cookies`. Isso não foi
feito aqui porque depende de testar com uma conta de organizador.

**Jogadores → Importar → aba Lista / CSV** (estável): aceita CSV/TSV com
cabeçalho (`nome`, `email`, `comandante`; também `First Name`, `Last Name`,
`Email` como nos exports do Spicerack/Melee) ou uma pessoa por linha
(`Ana Silva <ana@email.com>`).

## 4. Riscos e cuidados

- **Instabilidade:** API interna e não documentada; pode mudar sem aviso
  (endpoint, schema, cabeçalhos). Tratar como recurso experimental.
- **Termos de uso:** uso automatizado de serviços da Wizards fora das
  ferramentas oficiais pode contrariar os termos do WPN. O script só lê
  dados que o organizador já vê no EventLink, na sessão dele, sob demanda
  (sem scraping em massa), mas vale confirmar com o WPN antes de usar em
  produção.
- **Token:** o script usa o token só dentro da aba do EventLink e não o
  copia. Nunca colar o token em outros sites.
- **LGPD:** nome e e-mail são dados pessoais. O app guarda tudo apenas no
  navegador (localStorage). Use os e-mails só para comunicação do evento,
  informe isso aos jogadores e exclua o torneio quando não precisar mais.

## 5. Recomendação

1. **Hoje:** usar a importação por CSV. Se a loja já faz inscrição por
   formulário (Google Forms, Spicerack, TopDeck), exportar o CSV de lá —
   é o jeito confiável de ter os e-mails, com consentimento.
2. **Testar o script do EventLink** num evento real com uma conta de
   organizador para confirmar (a) se o cookie é legível e (b) se o e-mail
   vem na resposta. Se funcionar, manter como atalho para os nomes.
3. **Se o script não conseguir o token:** avaliar uma extensão de navegador
   mínima (só leitura de inscritos), inspirada no Scrap Trawler.
4. **Para e-mails:** pedir o e-mail no check-in do evento ou no formulário
   de inscrição da loja, com aviso de privacidade.

## Fontes

- [Scrap Trawler — extensão open source para EventLink (GitHub)](https://github.com/Guibod/scrap-trawler) · [site](https://scraptrawler.app/)
- [How To Register Players In EventLink Using Their Wizards Account Email (WPN)](https://askwpn-na.wizards.com/hc/en-us/articles/42437873207955-How-To-Register-Players-In-EventLink-Using-Their-Wizards-Account-Email)
- [The Definitive Guide to Wizards EventLink (WPN)](https://wpn.wizards.com/en/news/definitive-guide-wizards-eventlink)
- [TopDeck.gg — Event Link Export](https://topdeck.gg/blog/event-link-export-system-20250724) · [Roster, check-in, and waitlist](https://topdeck.gg/help/player-management)
- [Spicerack — Post-Event Tasks (export CSV / import no EventLink)](https://docs.spicerack.gg/essentials/post-event)
- [companion-api (wrapper não oficial do Companion/EventLink)](https://github.com/matheusrps/companion-api)
