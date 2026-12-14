# Estudo: o telão como projeto separado

Pergunta: dá para tirar o telão de dentro do Pareador e fazer dele um **projeto próprio**, que
mostra o timer e, à escolha do organizador, as rodadas do pareador, um **vídeo** (YouTube,
lives, outros serviços) ou outro conteúdo, e que sirva também aos **futuros pareadores** de
outros jogos (Pokémon, Riftbound, One Piece e formatos de Magic em duelo)?

**Resposta curta: sim, é viável.** O caminho recomendado repete o que já funciona com o Time
Walk: um repositório novo (`counter-telao`) que entra em cada pareador como **Nuxt layer** e
que também é publicado sozinho, como app avulso. O ponto central é um **contrato de dados**
(`TelaoFeed`) que cada pareador preenche a partir das suas regras. O telão só desenha o
contrato e não conhece Commander, Pokémon nem nenhum outro jogo.

| | Hoje | Proposta |
|---|---|---|
| Onde mora o código | `app/pages/torneio/[id]/telao.vue` no pareador | Repositório `counter-telao`, layer + app avulso |
| O que mostra | Timer + mesas da rodada, ou classificação final | Timer + conteúdo escolhido: rodada, classificação, inscritos, vídeo, aviso, QR code, patrocinadores |
| De onde vêm os dados | O `Tournament` do Commander, lido do `localStorage` | `TelaoFeed`, um formato comum a todos os jogos |
| Timer | O telão roda a contagem e acerta pelo `BroadcastChannel` | O telão calcula pelo horário de término (`endsAt`), sem depender da aba do organizador |
| Outros jogos | Não servem | Qualquer pareador que gere um `TelaoFeed` |

## 1. Como o telão funciona hoje

- `/torneio/:id/telao` abre numa janela própria (`window.open(..., 'popup')`) no mesmo
  navegador do organizador. Lê o torneio do `localStorage`, por isso funciona sem internet.
- `useRoundTimer.ts` usa o primeiro timer do Time Walk e troca o estado entre as janelas pelo
  `BroadcastChannel` `pareador-commander:round-timer`: cada janela conta sozinha e se acerta a
  cada início, pausa ou ajuste.
- A página importa direto as regras do Commander: `currentRound`, `recordsBeforeRounds`,
  `outcomeFor`, `PodCard`/mesas de 3–4, `PlayerName` com a arte do comandante,
  `TvFinalStandings` com OW% e V-E-D, e o modelo de pontuação.
- Janela pequena (até 860×560) vira "só o timer". Torneio encerrado mostra a classificação
  final, que cabe em 1366×768 com até 32 jogadores.

Duas limitações pesam para o pedido:

1. **`BroadcastChannel` e `localStorage` só funcionam no mesmo endereço (origem).** Com a troca
   para `commander.countergamehouse.com.br` e `timer.countergamehouse.com.br`, um telão em
   `telao.countergamehouse.com.br` **não consegue** ler o torneio nem ouvir o timer do
   pareador diretamente. Por isso a recomendação é o telão rodar **dentro** de cada pareador
   (layer) no uso normal, e o app avulso servir aos casos sem torneio ou em outro aparelho.
2. **Tudo está escrito para mesas de Commander.** Um pareador 1x1 com 64 jogadores tem 32
   partidas por rodada, placar em games e desempates diferentes (OMW%, GW%…). A tela de mesas
   atual não serve, e a tabela final tem as colunas fixas.

## 2. Arquitetura

### Opções

| | A. Continuar no pareador | B. Repositório novo como layer + app avulso (recomendada) | C. App separado em outro endereço, recebendo dados pela rede |
|---|---|---|---|
| Reaproveita nos outros pareadores | Não (copiar código) | Sim, como o Time Walk | Sim |
| Funciona sem internet | Sim | Sim (dentro do pareador) | Só com `postMessage` entre janelas, que é frágil a recarregar |
| Telão em outro aparelho (TV, 2º notebook) | Não | Sim, numa 2ª etapa, pelo Supabase | Sim, pelo Supabase |
| Custo | Baixo | Médio | Alto |

**Por que não a C:** entre endereços diferentes, só sobram `window.postMessage` (o pareador
abre o telão com `window.open` e fala com a janela aberta) ou um `iframe` escondido do
pareador dentro do telão. Os dois funcionam, mas quebram com facilidade: recarregar o
pareador perde a referência da janela, e o `iframe` depende das regras de particionamento de
armazenamento do navegador (hoje os subdomínios do mesmo site não são particionados, mas é uma
regra do Chrome, que já mudou antes). Com a layer, nada disso é preciso.

### Desenho recomendado (B)

```
counter-telao/                  repositório novo (layer)
  app/telao/types.ts            o contrato TelaoFeed (só tipos)
  app/telao/scenes.ts           regras das cenas e da rotação (TS puro, com testes)
  app/telao/videoUrl.ts         reconhece o link do vídeo (TS puro, com testes)
  app/components/Telao*.vue     telão, timer, partidas, classificação, vídeo, aviso, QR
  app/composables/useTelaoFeed.ts  transporte: BroadcastChannel (e depois Supabase)
  avulso/                       app publicado em telao.countergamehouse.com.br

pareador-commander/
  layers/time-walk              (já existe)
  layers/telao                  submódulo novo
  app/domain/telaoFeed.ts       Tournament → TelaoFeed (TS puro, com testes)
  app/pages/torneio/[id]/telao.vue  só monta <Telao :feed> (mesmo endereço de hoje)
```

- **A tradução das regras fica em cada pareador** (`app/domain/telaoFeed.ts`), como pede a
  regra de manter o domínio em TS puro. O Commander diz "Mesa 3, assentos 1–4, pontos antes da
  rodada, troféu no vencedor". Um pareador de Pokémon diz "Máster, Mesa 12, 2 jogadores, placar
  1-1, Em jogo". O telão só desenha.
- **O Time Walk entra uma vez só.** A layer do telão usa o `useSound` do Time Walk (alarme) e
  as mesmas fontes, mas não o traz junto: quem monta o app carrega os dois. O pareador já
  carrega o Time Walk; o app avulso o traz como submódulo em `avulso/`. Assim não há duas
  cópias do Time Walk no pareador. Isso precisa ser confirmado na 1ª etapa (camadas aninhadas no
  Nuxt 4).
- **O endereço do telão não muda** (`/torneio/:id/telao`) e o botão "Abrir telão" continua
  igual.
- **Identidade visual:** o telão usa as variáveis de CSS (`--magia`, `--amarelo`, fontes) do app
  que o monta. Um pareador de Pokémon com outra marca muda as cores sem tocar no telão. O app
  avulso usa a identidade das Ligas da Counter.

### Como os dados chegam ao telão

| Caso | Transporte | Internet |
|---|---|---|
| **Mesmo computador** (notebook ligado na TV), o caso de hoje | `BroadcastChannel` `telao:<id do evento>` com o `TelaoFeed` inteiro a cada mudança. O telão também lê o último feed do `localStorage` ao abrir. | Não precisa |
| **Outro aparelho** (TV com navegador, 2º notebook, Chromecast de outra máquina) | O pareador publica o `TelaoFeed` numa tabela `telao_feeds` do Supabase. O aviso ao vivo que já existe (Realtime Broadcast em `torneio:<id>`) diz quando buscar de novo. O telão avulso abre por `telao.countergamehouse.com.br/<código>`. | Precisa |
| **Sem torneio** (pré-release, evento casual, só vídeo e timer) | Nenhum: o app avulso usa o Time Walk direto. | Só para o vídeo |

O feed publicado contém só o que já é público (sem e-mails, sem listas nem links de deck),
porque ele é gerado do mesmo jeito que a página pública. Assim, o modo remoto serve a
qualquer pareador futuro sem o telão conhecer as tabelas de cada um. A regra atual "o timer
não aparece na página pública" continua valendo: o timer vai no feed do telão, não na página
do evento.

### Timer pelo horário de término

Hoje cada janela conta sozinha e se acerta a cada mudança. No contrato, o timer vai como
`{ running, endsAt }` (horário de término, quando está correndo) ou `{ running: false,
remainingS }` (pausado). O telão calcula o que falta a cada quadro. Ganhos:

- a contagem não atrasa quando a aba do organizador fica em segundo plano (o Chrome segura os
  `setInterval` de abas escondidas);
- serve para outro aparelho: o feed leva também `sentAt`, e o telão corrige a diferença de
  relógio entre as máquinas;
- os atalhos do telão (espaço, ↑/↓, M) viram **comandos** que voltam ao organizador
  (`{ type: 'timer', action: 'toggle' | 'add', seconds }`). Quem manda no timer continua sendo
  o Time Walk do pareador. No modo remoto, o telão só mostra.

O Time Walk ganha uma função pequena que devolve o estado nesse formato
(`timerSnapshot(timerId)`), sem mudar nada no app avulso dele.

## 3. Contrato de dados (`TelaoFeed` v1)

Pensado para mesas de 3–4 (Commander), duelos 1x1 com placar em games (Magic, Pokémon, One
Piece, Riftbound), 2x2 (Riftbound tem modo em dupla) e divisões (Pokémon: Júnior, Sênior,
Máster).

```ts
export interface TelaoFeed {
  v: 1
  source: { app: string; game: string; version: string } // 'pareador-commander', 'mtg-commander'
  updatedAt: number
  event: {
    id: string
    name: string
    status: 'registration' | 'running' | 'top' | 'finished'
    publicUrl?: string            // vira QR code na tela
    meta?: string[]               // "Suíço · 4 rodadas", "32 jogadores"…
  }
  stage?: {
    kind: 'swiss' | 'random' | 'top' | 'other'
    label: string                 // "Rodada 2", "Semifinal", "Final"
    number?: number
    of?: number                   // "Rodada 2 de 4"
    minutes?: number
  }
  timer?: TimerState
  participants: Participant[]     // todos os que aparecem em partidas e classificação
  matches?: Match[]               // a rodada atual
  standings?: Standings           // parcial ou final
  ticker?: string[]
}

export interface TimerState {
  label: string
  durationS: number
  running: boolean
  endsAt?: number                 // ms (epoch), quando running
  remainingS?: number             // quando pausado
  sentAt: number                  // para corrigir o relógio de outro aparelho
  afterTime?: string              // "5 turnos após o tempo" (Magic 1x1), "3 turnos" (Pokémon)
}

export interface Participant {
  id: string
  name: string
  subtitle?: string               // comandante, arquétipo, líder (One Piece), lenda (Riftbound)
  art?: { url: string; focus?: { x: number; y: number }; colors?: string[] }
  team?: string                   // 2x2
  group?: string                  // divisão (Pokémon) ou chave
}

export interface Match {
  id: string
  table?: string | number
  group?: string
  status: 'playing' | 'done' | 'bye' | 'waiting'
  label?: string                  // "Aguardando na final"
  seats: Seat[]                   // 1 (bye), 2 (duelo), 3–4 (Commander), 4 em 2 times (2x2)
}

export interface Seat {
  participantId: string
  order?: number                  // assento / quem começa
  pointsBefore?: number           // "5 pts" antes da rodada
  outcome?: 'win' | 'loss' | 'draw'
  place?: number                  // pontuação por colocação
  score?: number                  // games vencidos (2-1)
}

export interface Standings {
  final: boolean
  columns: { key: string; label: string; title?: string; format: 'int' | 'pct' | 'text' }[]
  rows: {
    rank: number
    participantId: string
    values: Record<string, number | string>
    tags?: ('champion' | 'finalist' | 'cut' | 'drop' | 'bye')[]
  }[]
  cutAfter?: number               // linha "Top N"
  championId?: string
}
```

Decisões por trás do formato:

- **As colunas da classificação vêm do pareador.** O Commander manda OW%, V-E-D e Pts. Um
  pareador de Magic 1x1 manda Pts, OMW%, GW%, OGW%. O de Pokémon manda Pts, OW%, OOW%. O telão
  não calcula desempate.
- **Uma partida tem N assentos.** O mesmo componente mostra duelo, mesa de 4 e dupla. O
  pareador de duelo também pode pedir a vista **por nome** (ordem alfabética: "Ana → Mesa 12"),
  que é como os torneios 1x1 grandes mostram as rodadas, porque 32 partidas não cabem numa tela.
  O telão pagina sozinho quando não cabe.
- **Tudo é texto pronto ou número.** Nada de enum de regra de jogo dentro do telão.
- **Snapshot inteiro, não diferenças.** Um torneio de 64 jogadores dá uns 20–30 KB. É simples,
  e um telão que acabou de abrir já recebe tudo.
- **Versão no campo `v`.** Campos novos entram como opcionais, e o telão ignora o que não
  conhece (a mesma regra dos backups antigos).

## 4. O que aparece além do timer

O organizador escolhe um **layout** e o **conteúdo**:

- Layouts: **só o timer**; **timer ao lado do conteúdo** (como hoje); **conteúdo grande com o
  timer numa faixa** (acima ou ao lado, nunca por cima do vídeo, veja a seção 5).
- Conteúdos: rodada atual (por mesa ou por nome), classificação, inscritos, **vídeo**, **aviso**
  (texto curto: "Final às 18h", "Lanche no balcão"), **QR code** da página do evento (para o
  jogador ver a própria mesa no celular), **imagens** (patrocinadores, próxima liga).
- **Rotação:** uma lista de conteúdos com tempo de cada um (ex.: rodada 40 s, classificação 20 s,
  vídeo 3 min).
- **Automático** (padrão), regras em `scenes.ts`, com testes:
  - inscrições abertas → inscritos + QR code;
  - rodada pareada → rodada por 5 min (ou até o organizador mudar) e depois a rotação escolhida;
  - últimos 5 min → timer grande;
  - torneio encerrado → classificação final (como hoje).
- **Onde se escolhe:** num painel "Telão" na página de organizador, que manda a escolha pelo
  mesmo canal, e num menu escondido no próprio telão (tecla `C`) para quem está só com a TV.
  A escolha fica salva no navegador, por evento, e um padrão por loja vale para os próximos.

No celular ou na janela pequena (até 860×560), continua "só o timer".

## 5. Vídeo: quais serviços dá para embutir

O organizador cola um link. `videoUrl.ts` reconhece o serviço e extrai o id (como `deckUrl.ts`
faz com os decks), e o telão monta o player oficial. Só `https` e só serviços da lista. Pesquisa
feita em 2026-12-14; a parte marcada "testar" precisa de um protótipo.

| Serviço | Dá para embutir? | Como | Limites |
|---|---|---|---|
| **YouTube** (vídeo, live, **estreia**) | Sim | IFrame Player API com o id do vídeo (`youtube.com/watch?v=`, `youtu.be/`, `/live/`, `/shorts/`). A live ou estreia é embutida pelo id do vídeo e mostra a contagem antes de começar. Pelo canal (`embed/live_stream?channel=`) funciona de forma informal e falha às vezes: **testar**. | Começa **mudo** (regra dos navegadores). O dono do vídeo pode bloquear a incorporação (erros 101/150), e vídeos com restrição de idade não tocam fora do YouTube. **Não pode haver nada por cima do player**, nem os controles cobertos. Mínimo de 200×200. Desde o fim de 2025, o YouTube exige o cabeçalho `Referer` (erro 153 sem ele): usar `referrerpolicy="strict-origin-when-cross-origin"`, que já é o padrão dos navegadores (o GitHub Pages não muda essa regra). |
| **Twitch** (live e vídeos) | Sim | `player.twitch.tv/?channel=…&parent=<endereço do telão>`, ou a Embed API para controlar o volume | Exige o parâmetro `parent` com o endereço exato da página (o telão preenche sozinho com `location.hostname`) e site em `https`. Mínimo de 400×300, e o autoplay só funciona com o player visível e nesse tamanho. Começa mudo. |
| **Kick** (live) | Sim | `player.kick.com/<canal>?autoplay=true&muted=true` | Sem API para controlar o volume de fora: o alarme não consegue abaixar o som. Documentação curta e antiga: **testar**. |
| **Vimeo** | Sim | `player.vimeo.com/video/<id>?autoplay=1&muted=1&loop=1` | O modo "fundo" (`background=1`) só em plano pago. O dono pode restringir os domínios. |
| **Facebook** (vídeo e live públicos) | Em geral sim | Plugin de vídeo do Facebook | Só conteúdo público. Deixar para depois. |
| **Arquivo de vídeo** (`.mp4`, `.webm`) ou **HLS** (`.m3u8`) por link | Sim | `<video>` do navegador (HLS com `hls.js` fora do Safari) | Depende do servidor do arquivo permitir. |
| **Arquivo no computador** | Sim | O organizador escolhe o arquivo; o Chrome lembra a escolha entre sessões (File System Access) | **Funciona sem internet**. É o único caso em que o timer pode ficar por cima do vídeo. |
| **Netflix, Prime Video, Disney+, Max, Globoplay, Premiere** | **Não** | — | Usam DRM, não oferecem player para outros sites, e os termos limitam a conta a uso pessoal e doméstico. Exibir em loja precisa de licença comercial do próprio serviço (no caso do Premiere, autorização da Globo para estabelecimentos). Saída possível: a TV do serviço numa tela e o telão em outra. |
| **Outra página qualquer** (`iframe`) | Às vezes | `iframe` genérico | Muitos sites proíbem ser exibidos dentro de outro (`X-Frame-Options`), e o telão não consegue saber antes. Fica de fora na 1ª versão. |

Pontos comuns:

- **Som:** todo vídeo começa mudo (Chrome, Edge, Safari e Firefox só deixam tocar sozinho sem
  som). Um clique no telão liga o som. No YouTube, Twitch, Vimeo e arquivo, o telão **abaixa o
  volume do vídeo quando o alarme toca** e devolve depois.
- **Termos de uso:** os players oficiais podem ser embutidos, mas a regra do YouTube proíbe
  sobrepor qualquer coisa ao player. Por isso o timer fica sempre **ao lado** do vídeo, nunca
  por cima. Exibir vídeo em loja é exibição pública: música e transmissões esportivas podem
  ter cobrança de direitos (ECAD) ou precisar de licença. Vale um aviso curto na tela de
  escolha do vídeo; o conteúdo é responsabilidade de quem escolhe.
- **Cabe em 1366×768:** com o timer ocupando 40% da largura, o vídeo 16:9 fica com cerca de
  820×460, acima dos mínimos do YouTube (200×200) e da Twitch (400×300).

## 6. Internet ruim no evento

- **Sem internet, nada muda no essencial:** dentro do pareador, timer, rodadas, classificação,
  avisos, QR code e vídeo do computador funcionam como hoje.
- **O vídeo da internet é o primeiro a cair.** O telão detecta erro do player, `offline` ou vídeo
  parado por mais de ~15 s e **troca sozinho** para o conteúdo reserva (a rodada, por padrão),
  com um aviso discreto "Vídeo fora do ar". Tenta de novo a cada 30 s.
- **Banda:** uma live em 1080p gasta cerca de 5 Mbit/s, e o Wi-Fi do evento também carrega os
  lançamentos de resultado dos jogadores e a sincronização do organizador. O player escolhe a
  qualidade pelo tamanho: no layout lado a lado gasta menos que em tela cheia. Recomendar cabo
  no computador do telão ou o vídeo baixado no computador.
- **Recarregar a página sem internet:** hoje nem o pareador nem o telão têm service worker, e um
  F5 sem internet pode não abrir o site. Vale um service worker (PWA) no pareador e no app
  avulso, como item à parte.
- **Modo remoto (outro aparelho):** precisa de internet nos dois lados. Sem ela, o telão remoto
  continua mostrando o último feed e o timer pelo `endsAt` (que segue certo enquanto o
  organizador não pausar), com o aviso "Sem conexão".

## 7. Futuros pareadores

Para um pareador novo (Pokémon, Riftbound, One Piece, Magic 1x1) ganhar o telão:

1. adicionar o submódulo `layers/telao` (e o `layers/time-walk`);
2. escrever `app/domain/telaoFeed.ts`, que traduz o torneio dele para o `TelaoFeed`, com testes;
3. criar a página `telao.vue`, que monta `<Telao :feed>`.

Os pontos de cada jogo já cabem no contrato:

| Jogo | Partida | Classificação | Extra |
|---|---|---|---|
| Commander (hoje) | Mesas de 3–4, pontos antes da rodada, vencedor ou colocação | OW%, V-E-D, Pts | Arte do comandante |
| Magic 1x1 (Modern, Pauper, Duel Commander…) | 2 assentos, placar em games | Pts, OMW%, GW%, OGW% | "5 turnos após o tempo"; vista por nome |
| Pokémon | 2 assentos, por divisão (`group`) | Pts, OW%, OOW% | Divisões em abas ou alternadas; "3 turnos após o tempo" |
| One Piece | 2 assentos | Pts, OMW% | Líder como `subtitle` e arte |
| Riftbound | 2 assentos, ou 2x2 (`team`) | Conforme o regulamento | Lenda como `subtitle` |

O estudo de 2 jogadores (`docs/ESTUDO-2-JOGADORES.md`, branch `claude/clever-babbage-esd50m`)
já previa uma `layers/core` com "timer e telão". Este estudo é a parte do telão dessa core,
feita primeiro e num repositório próprio.

## 8. Recomendação, riscos e plano

**Recomendação:** fazer a opção B, em etapas. A 1ª etapa já entrega valor (vídeo e cenas no
telão do Commander) e cria o contrato que os outros jogos vão usar. O modo remoto pelo
Supabase fica para quando houver pedido de telão em outro aparelho.

**Riscos**

- **Embeds mudam sem aviso** (o erro 153 do YouTube no fim de 2025 é um exemplo). Mitigação: um
  componente por serviço, o conteúdo reserva automático e uma página de teste no app avulso
  ("Testar link").
- **Mais um repositório e submódulo** para manter atualizado. Mitigação: o mesmo fluxo do Time
  Walk, já conhecido (merge no `counter-telao`, `git submodule update --remote`, commit).
- **Camadas aninhadas** (telão que usa o Time Walk): confirmar na 1ª etapa que o Nuxt 4 não
  carrega o Time Walk duas vezes.
- **Termos de uso e direitos** do conteúdo exibido: responsabilidade do organizador, com um
  aviso na tela de escolha.
- **Regressão no telão do Commander**: o contrato é testado pelo `telaoFeed.ts`, e a
  conferência com Playwright em 1366×768 compara a tela antes e depois.

**Plano**

| Etapa | O que entrega | Esforço |
|---|---|---|
| 1. Repositório e contrato | `counter-telao` com `types.ts`, componentes do telão atual generalizados (partidas com N assentos, classificação por colunas), `telaoFeed.ts` no pareador com testes, timer por `endsAt` e comandos de volta. **O telão do Commander fica igual por fora.** | 3–4 dias |
| 2. Cenas e vídeo | Layouts, rotação, modo automático, aviso, QR code, imagens; YouTube, Twitch, Vimeo, Kick, arquivo por link e do computador; conteúdo reserva quando o vídeo cai; painel "Telão" na página de organizador. README atualizado. | 4–5 dias |
| 3. App avulso | `telao.countergamehouse.com.br` com timer (Time Walk), vídeo e avisos, sem torneio; "Testar link". Publicado no GitHub Pages como os outros. | 1–2 dias |
| 4. Telão em outro aparelho | Tabela `telao_feeds` (migração nova, RLS: só o organizador grava, leitura pública), publicação pelo pareador e abertura por código no app avulso. Precisa de aprovação para aplicar em produção. | 2–3 dias |
| 5. Vista de duelo | Vista por nome, paginação automática e divisões, feita junto do primeiro pareador 1x1. | 2 dias |
| À parte. Service worker | Abrir o pareador e o telão sem internet depois de um F5. | 1–2 dias |

**Para decidir antes de começar**

- O nome do repositório (`counter-telao`?) e se o app avulso fica em
  `telao.countergamehouse.com.br` (mais um CNAME na Cloudflare).
- Se o "premiere" do pedido era a **estreia do YouTube** (dá para embutir) ou o **canal
  Premiere** da Globo (não dá, veja a seção 5).
- Quais conteúdos entram na 1ª versão além de rodada, classificação e vídeo (aviso, QR code,
  patrocinadores).

## Fontes

- [YouTube API Services: Required Minimum Functionality (tamanho mínimo, autoplay, nada sobre o player)](https://developers.google.com/youtube/terms/required-minimum-functionality)
- [Simon Willison: YouTube embed error 153 e o cabeçalho Referer (dez/2025)](https://simonwillison.net/2025/Dec/1/youtube-embed-153-error/)
- [Twitch: Embedding Video and Clips (`parent`, mínimo de 400×300, autoplay)](https://dev.twitch.tv/docs/embed/video-and-clips/)
- [Twitch: Embedding Everything](https://dev.twitch.tv/docs/embed/everything)
- [Kick: How to embed your Kick livestream](https://help.kick.com/en/articles/8010826-how-to-embed-your-kick-livestream)
- [Chrome: Autoplay policy](https://developer.chrome.com/blog/autoplay)
- [Chrome: Storage Partitioning (iframes do mesmo site não são particionados)](https://privacysandbox.google.com/cookies/storage-partitioning)
- [Netflix: exibição pública ou uso comercial](https://help.netflix.com/pt/node/633853347904100)
