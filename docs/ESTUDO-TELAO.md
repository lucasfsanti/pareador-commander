# Estudo: o telão como projeto separado

O pedido (Lucas, 2026-12-14):

- tirar o telão de dentro do Pareador e fazer dele um **projeto próprio**, integrado ao pareador
  e ao timer (Time Walk);
- o organizador escolhe o que aparece além do timer: as rodadas ou outro conteúdo;
- mostrar **até 3 torneios ao mesmo tempo, de jogos diferentes**, e talvez **controlar** esses
  pareadores pelo telão;
- separar numa **biblioteca** os componentes comuns a todos os pareadores, ao timer e ao telão;
- servir aos **futuros pareadores** (Pokémon, Riftbound, One Piece e formatos de Magic em duelo).

Vídeo no telão (YouTube, lives, Premiere e Prime Video para jogos de futebol) foi estudado e
**ficou como melhoria futura** (seção 11).

**Resposta curta: é viável.**

- O telão vira um **app próprio** (`telao.countergamehouse.com.br`), que junta até 3 torneios
  de pareadores diferentes. Cada pareador entrega os dados num **formato comum** (`TelaoFeed`)
  e o telão não conhece as regras de nenhum jogo.
- No mesmo computador, os dados passam por uma **ponte** (uma página pequena de cada pareador
  aberta escondida dentro do telão). Funciona **sem internet**. Em outro aparelho, passam pelo
  Supabase.
- O controle pelo telão é viável para o **timer** de cada torneio e para as **ações que o
  próprio pareador oferecer** (por exemplo, "Parear rodada 3"). O resto continua no pareador.
- Identidade visual, contas, nuvem, timer e telão vão para uma **biblioteca comum** num
  repositório só (o Time Walk renomeado), que cada pareador usa por um único submódulo.

| | Hoje | Proposta |
|---|---|---|
| Onde mora | `app/pages/torneio/[id]/telao.vue` no pareador | App do telão e pacote `telao` na biblioteca comum |
| Torneios | 1, do Commander | Até 3, de qualquer pareador |
| Conteúdo | Timer + mesas, ou classificação final | Timers + rodadas, classificação, inscritos, aviso, QR code, patrocinadores |
| Dados | O `Tournament` do Commander, do `localStorage` | `TelaoFeed`, comum a todos os jogos |
| Timer | Cada janela conta e se acerta pelo `BroadcastChannel` | Horário de término (`endsAt`) salvo pelo pareador; o telão só calcula |
| Controle | Atalhos do timer no telão | Timer e ações declaradas por cada pareador, numa "central" |
| Código comum | Só o Time Walk, como submódulo | Biblioteca com `core`, `timer`, `telao`, `magic` e `torneio` |

## 1. Como o telão funciona hoje

- `/torneio/:id/telao` abre numa janela própria (`window.open(..., 'popup')`) no mesmo
  navegador do organizador. Lê o torneio do `localStorage`, por isso funciona sem internet.
- `useRoundTimer.ts` usa o primeiro timer do Time Walk e troca o estado entre as janelas pelo
  `BroadcastChannel` `pareador-commander:round-timer`: cada janela conta sozinha e se acerta a
  cada início, pausa ou ajuste.
- A página importa direto as regras do Commander: `currentRound`, `recordsBeforeRounds`,
  `outcomeFor`, mesas de 3–4, `PlayerName` com a arte do comandante, `TvFinalStandings` com
  OW% e V-E-D.
- Janela pequena (até 860×560) vira "só o timer". Torneio encerrado mostra a classificação
  final, que cabe em 1366×768 com até 32 jogadores.

Três limitações pesam para o pedido:

1. **`BroadcastChannel` e `localStorage` só funcionam dentro do mesmo endereço (origem).** Hoje
   tudo está em `lucasfsanti.github.io`, mas com a troca de domínio (PRs #44 e Time Walk #16,
   ainda abertos) cada app fica num subdomínio. Um telão em `telao.countergamehouse.com.br`
   não lê o `localStorage` de `commander.countergamehouse.com.br` nem de um futuro
   `pokemon.countergamehouse.com.br`. Daí a ponte da seção 2.
2. **Tudo está escrito para mesas de Commander.** Um pareador 1x1 com 64 jogadores tem 32
   partidas por rodada, placar em games e outros desempates (OMW%, GW%…).
3. **Um timer só.** Com 3 torneios, são 3 timers de rodada, cada um no seu ritmo.

## 2. Arquitetura

### Opções

| | A. Telão dentro de cada pareador (layer) | B. App próprio + ponte em cada pareador (recomendada) | C. Todos os apps no mesmo endereço, em caminhos diferentes |
|---|---|---|---|
| Vários torneios de jogos diferentes | **Não** (cada pareador só vê os próprios) | Sim | Sim |
| Sem internet, mesmo computador | Sim | Sim (com service worker, seção 8) | Sim |
| Outro aparelho (TV com navegador, 2º notebook) | Não | Sim, pelo Supabase | Sim, pelo Supabase |
| Muda o plano de domínio | Não | Não | **Sim**: um só subdomínio (ex.: `torneios.countergamehouse.com.br/commander`, `/pokemon`, `/telao`) |
| Custo | Baixo | Médio | Médio, mais a mudança de publicação |

**A opção A não atende** ao pedido de vários jogos. **A C é a mais simples no código** (todos
os apps no mesmo endereço compartilham `BroadcastChannel` e `localStorage`), mas obriga a
publicar tudo junto, divide entre os apps o limite de ~5 MB do `localStorage` (onde ficam os
torneios) e muda o plano dos PRs #44 e #16. **Recomendo a B**, que mantém os subdomínios.

### Desenho recomendado (B)

```
counter-libs/                       biblioteca comum (seção 7)
  packages/telao/                   layer: o que os pareadores importam
    domain/types.ts                 contrato TelaoFeed e comandos (só tipos)
    domain/ponte.ts                 lado da ponte que roda no pareador
    components/Telao*.vue           partidas, classificação, timers (também no telão de 1 torneio)
  apps/telao/                       o app do telão (telao.countergamehouse.com.br)
    pages/tela.vue                  o que vai na TV
    pages/central.vue               controle: fontes, cenas, timers e ações
    telao/scenes.ts                 regras das cenas e da rotação (TS puro, com testes)

pareador-commander/                 (e cada pareador futuro)
  libs/                             submódulo da biblioteca (core, timer, telao, magic)
  app/domain/telaoFeed.ts           Tournament → TelaoFeed e ações disponíveis (TS puro, com testes)
  app/pages/telao-ponte.vue         a ponte (página sem tela, pronta no pacote telao)
  app/pages/torneio/[id]/telao.vue  continua existindo: telão de 1 torneio, como hoje
```

- **A tradução das regras fica em cada pareador** (`app/domain/telaoFeed.ts`), como pede a
  regra de manter o domínio em TS puro. O Commander diz "Mesa 3, 4 assentos, pontos antes da
  rodada, troféu no vencedor"; um pareador de Pokémon diz "Máster, Mesa 12, 1-1, Em jogo". O
  telão só desenha.
- **O telão de 1 torneio continua no pareador**, no mesmo endereço, usando os mesmos
  componentes da layer. É o caminho mais simples quando há um torneio só, e o botão "Abrir
  telão" não muda.
- **Identidade visual:** o app do telão usa a identidade das Ligas da Counter. Cada torneio
  ganha um selo com o nome do jogo e uma cor de destaque vinda do feed, para o jogador achar o
  seu torneio de longe.

### A ponte (mesmo computador, sem internet)

Cada pareador publica uma página `/telao-ponte`, sem nada na tela. O telão a abre num `iframe`
escondido, uma por fonte:

```
telao.countergamehouse.com.br/tela
 ├─ iframe escondido: commander.countergamehouse.com.br/telao-ponte
 │    lê o localStorage e ouve o BroadcastChannel do pareador → postMessage(feed) → telão
 └─ iframe escondido: pokemon.countergamehouse.com.br/telao-ponte
      idem
```

- A ponte roda **no endereço do pareador**, então enxerga os torneios dele e ouve a janela do
  organizador como o telão de hoje. Ela manda ao telão só o `TelaoFeed` (dados públicos: sem
  e-mails, sem listas nem links de deck) e recebe de volta os comandos (seção 5).
- **Segurança:** a ponte só conversa com endereços de uma lista (`telao.countergamehouse.com.br`
  e `localhost` em desenvolvimento), confere a origem de cada mensagem e só aceita os comandos
  que o próprio pareador declarou.
- **Por que funciona:** o Chrome e o Firefox separam o armazenamento de `iframes` de **outro
  site**, mas não de subdomínios do **mesmo site**. `commander.` e `telao.countergamehouse.com.br`
  são o mesmo site, então a ponte vê o mesmo `localStorage` do pareador. Isso vale enquanto
  todos ficarem em `countergamehouse.com.br` (ou todos em `lucasfsanti.github.io`, como hoje).
  É o ponto a confirmar primeiro, com um protótipo de um dia.
- **A ponte também lista os torneios abertos** daquele pareador. Na central, o organizador
  marca até 3 torneios (de um ou mais pareadores) em vez de digitar códigos.

### Outro aparelho (com internet)

O pareador publica o mesmo `TelaoFeed` numa tabela `telao_feeds` do Supabase (só o organizador
grava; leitura pública, porque o feed já é público). O aviso ao vivo que já existe (Realtime em
`torneio:<id>`) diz quando buscar de novo. O telão aberto numa TV ou num 2º notebook segue os
mesmos 3 torneios, só mostrando, sem controle. Se os pareadores futuros usarem outro projeto do
Supabase, o telão guarda o endereço público de cada um.

### Subdomínios nossos e Supabase compartilhado

**Ser dono de todos os subdomínios não junta o armazenamento.** O navegador separa
`localStorage`, `BroadcastChannel` e IndexedDB por endereço exato, seja quem for o dono, e não
há configuração do DNS ou do site que mude isso. O antigo `document.domain` só juntava o acesso
entre páginas, nunca o armazenamento, e o Chrome já o desligou por padrão. Cookies com
`Domain=.countergamehouse.com.br` são compartilhados, mas têm ~4 KB e não avisam quando mudam,
então não servem para o feed. O que ser dono permite é **abrir a comunicação de propósito**: cada
pareador aceita conversar com o telão por `postMessage`, e os dois lados conferem a origem. Essa
é exatamente a ponte, e ela só é possível e segura porque todos os endereços são nossos e do
mesmo site.

**Um Supabase compartilhado por todos os projetos é uma boa ideia**, e vale além do telão:

- uma conta de jogador para todos os jogos (o mesmo login no Commander e no Pokémon) e um
  histórico só;
- uma tabela `telao_feeds` e um canal ao vivo para todos os pareadores, e o telão não precisa
  guardar o endereço de cada projeto;
- o organizador entra uma vez no telão com a mesma conta dos pareadores, e aí o controle à
  distância (seção 5) fica possível, com a permissão checada pela RLS;
- um só plano gratuito para acompanhar (limites de conexões ao vivo e mensagens somados).

**Um schema por módulo** (sugestão do Lucas, 2026-12-14): cada projeto cria e altera só as
próprias tabelas e lê as dos outros. No Postgres isso vira um *schema* por módulo, com as
migrações no repositório do dono:

| Schema | Dono | Exemplos |
|---|---|---|
| `public` (hoje) | `pareador-commander` | Torneios, inscrições, resultados e, por enquanto, as contas |
| `telao` | biblioteca comum (seção 7) | `telao.feeds` |
| `pokemon`, `riftbound`… | cada pareador novo | As tabelas do jogo |
| `core` (depois) | biblioteca comum (seção 7) | Contas e perfis, quando o 2º pareador precisar deles |

- **Não mover o que já existe.** As tabelas do Commander ficam em `public`; mudar de schema
  quebraria o site e as regras de RLS sem ganho imediato. Só os módulos novos nascem no próprio
  schema. As contas passam para `core` quando outro jogo precisar delas, numa migração planejada.
- **"Enxerga todas" pela RLS e por visões.** Ler a tabela de outro módulo direto prende um ao
  formato interno do outro. O melhor é o dono publicar uma visão ou função de leitura (o mesmo
  papel do `TelaoFeed`), que ele mantém estável.
- **A regra "só mexe nas suas" é combinada, não travada:** todas as migrações rodam com o mesmo
  usuário do banco. Para garantir, o nome da migração leva o módulo
  (`AAAAMMDDhhmmss_pokemon_descricao.sql`) e o CI de cada repositório confere que as migrações
  só citam o próprio schema.
- **Histórico de migrações único.** O Supabase guarda todas as migrações aplicadas numa tabela só,
  pela versão (o número do começo do nome). Dois repositórios com a mesma versão fazem uma
  delas ser pulada. Hoje o Commander usa datas inventadas em sequência (`20261219000000`…); com
  vários repositórios, cada migração passa a usar a data e hora reais. E as migrações continuam
  sendo aplicadas uma a uma pelo conector, com aprovação, porque o `supabase db push` de um
  repositório reclama das migrações que só existem no outro.
- **Configuração:** cada schema novo precisa entrar em "Exposed schemas" (Data API) e ter as
  permissões dos papéis do site dadas na migração, como já é feito em `public`.
- **Plano gratuito somado:** banco, conexões ao vivo e mensagens passam a ser divididos entre os
  projetos. Para uma loja, sobra; vale acompanhar o painel de uso.

**O Supabase não substitui a ponte**: ele depende de internet, e o Wi-Fi do evento é o ponto
fraco. O desenho fica:

| Situação | Caminho |
|---|---|
| Com internet, qualquer aparelho | Supabase compartilhado (feed, aviso ao vivo e, com login, controle) |
| Sem internet, mesmo computador | Ponte (feed e controle) |

O telão usa os dois ao mesmo tempo e fica com o feed mais recente (`updatedAt`), então a queda
da internet não muda nada na tela do mesmo computador.

### Timer pelo horário de término

No contrato, o timer vai como `{ running, endsAt }` (horário de término, quando corre) ou
`{ running: false, remainingS }` (pausado), com `sentAt` para corrigir a diferença de relógio
entre aparelhos. O telão calcula o que falta a cada quadro. Ganhos:

- a contagem não atrasa quando a aba do organizador está em segundo plano (o Chrome segura os
  `setInterval` de abas escondidas), o que importa com 3 pareadores abertos ao mesmo tempo;
- o `useRoundTimer` passa a **salvar** esse estado no `localStorage` do pareador. Assim a ponte
  consegue mostrar e mudar o timer mesmo com a aba do organizador fechada ou recarregada;
- o Time Walk ganha uma função pequena que devolve o estado nesse formato, sem mudar o app
  avulso dele. No telão, os 3 timers usam o visual e o alarme do Time Walk (que já trabalha com
  vários timers e uma cor por timer).

## 3. Contrato de dados (`TelaoFeed` v1)

Pensado para mesas de 3–4 (Commander), duelos com placar em games (Magic, Pokémon, One Piece,
Riftbound), duplas e divisões (Pokémon: Júnior, Sênior, Máster).

```ts
export interface TelaoFeed {
  v: 1
  source: { app: string; game: string; gameLabel: string; accent?: string; version: string }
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
  participants: Participant[]
  matches?: Match[]               // a rodada atual
  standings?: Standings           // parcial ou final
  ticker?: string[]
  actions?: Action[]              // o que a central pode pedir a este pareador (seção 5)
}

export interface TimerState {
  label: string
  durationS: number
  running: boolean
  endsAt?: number                 // ms (epoch), quando running
  remainingS?: number             // quando pausado
  sentAt: number
  afterTime?: string              // "5 turnos após o tempo" (Magic 1x1), "3 turnos" (Pokémon)
}

export interface Participant {
  id: string
  name: string
  subtitle?: string               // comandante, arquétipo, líder (One Piece), lenda (Riftbound)
  art?: { url: string; focus?: { x: number; y: number }; colors?: string[] }
  team?: string                   // duplas
  group?: string                  // divisão (Pokémon) ou chave
}

export interface Match {
  id: string
  table?: string | number
  group?: string
  status: 'playing' | 'done' | 'bye' | 'waiting'
  label?: string                  // "Aguardando na final"
  seats: Seat[]                   // 1 (bye), 2 (duelo), 3–4 (Commander), 4 em 2 times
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

export interface Action {
  id: string                      // 'pair-next', 'start-round'…
  label: string                   // "Parear rodada 3"
  enabled: boolean
  reason?: string                 // "Faltam 2 resultados"
  confirm?: string                // texto da confirmação, para ações que não dá para desfazer
}

export type Command =
  | { type: 'timer'; action: 'toggle' | 'add' | 'reset'; seconds?: number }
  | { type: 'action'; id: string }
```

Decisões por trás do formato:

- **As colunas da classificação vêm do pareador.** Commander: OW%, V-E-D, Pts. Magic 1x1: Pts,
  OMW%, GW%, OGW%. Pokémon: Pts, OW%, OOW%. O telão não calcula desempate.
- **Uma partida tem N assentos.** O mesmo componente mostra duelo, mesa de 4 e dupla. Em duelo,
  o telão também mostra a **vista por nome** (ordem alfabética: "Ana → Mesa 12"), que é como os
  torneios 1x1 grandes mostram as rodadas, e pagina sozinho quando não cabe.
- **Tudo é texto pronto ou número**, inclusive as ações. Nada de regra de jogo dentro do telão.
- **Snapshot inteiro, não diferenças.** Um torneio de 64 jogadores dá uns 20–30 KB.
- **Versão no campo `v`.** Campos novos entram como opcionais, e o telão ignora o que não
  conhece (a mesma regra dos backups antigos).

## 4. Até 3 torneios na mesma tela

A regra principal: **os timers de todos os torneios ficam sempre à vista**, numa barra fixa, com
o selo do jogo e a cor de cada um. As rodadas e as classificações se revezam no resto da tela.
Quando um timer zera, o cartão dele pisca e o alarme toca (o mesmo som, com o destaque visual
dizendo qual torneio).

Layouts propostos, todos cabendo em 1366×768 e aproveitando o espaço a mais em 1920×1080 (maquetes
em `/mnt/project-files/telao/layouts/colunas-*.png`):

| Layout | Como fica | Quando usar |
|---|---|---|
| **Colunas** | Uma coluna por torneio: selo do jogo, nome, rodada, timer grande e a rodada paginada (ou por nome, em duelo) | Os 3 torneios no meio das rodadas |
| **Rotação** | Barra com os 3 timers no topo; o resto da tela mostra um torneio por vez (rodada, depois classificação) por N segundos | Muitos jogadores, letras grandes |
| **Um torneio** | Igual ao telão de hoje | Um só torneio |

Com 3 colunas, cada uma tem ~440 px de largura: cabe o timer e umas 8 mesas de Commander ou
12 linhas de duelo por página. Por isso a paginação automática e a vista por nome são parte da
1ª versão com vários torneios, não um extra.

## 5. Controlar os pareadores pelo telão

O app do telão tem duas telas: **`/tela`**, que vai na TV, e **`/central`**, que fica com o
organizador (no notebook, na outra tela). A central mostra os 3 torneios lado a lado e manda os
comandos pela ponte.

**Nível 1, recomendado:**

- timer de cada torneio: iniciar/pausar, ±30 s, reiniciar;
- o que aparece na TV: layout, conteúdo, rotação;
- "Abrir no pareador": abre a página de organizador daquele torneio numa aba.

**Nível 2, as ações que cada pareador declarar** (`actions` no feed): por exemplo "Parear rodada
3" (só quando todos os resultados foram lançados), "Iniciar rodada" e "Encerrar torneio". A
central desenha um botão por ação, com o motivo quando estiver desativada ("Faltam 2
resultados") e a confirmação quando for algo que não se desfaz. Quem executa é o pareador, com
as próprias regras: o telão continua sem saber nada do jogo.

**Fica no pareador:** lançar e corrigir resultados, inscrições, drop, top cut. Repetir essas
telas na central dobraria o trabalho a cada pareador novo e criaria dois lugares mexendo no
mesmo torneio (hoje vale o último envio). Na central, o atalho é "Abrir no pareador".

Como o comando chega: central → ponte do pareador (`postMessage`) → o pareador aplica. Se a aba
do organizador estiver aberta, ela aplica e salva; se não, a própria ponte aplica e salva no
`localStorage`, e a aba lê quando abrir. Pelo Supabase (outro aparelho), o telão só mostra, sem
controle: controlar à distância exigiria login de organizador no telão, e fica para depois.

## 6. O que aparece além do timer

- Conteúdos: rodada atual (por mesa ou por nome), classificação, inscritos, **aviso** (texto
  curto: "Final às 18h"), **QR code**
  da página do evento (o jogador vê a própria mesa no celular), **imagens** (patrocinadores,
  próxima liga).
- **Rotação:** uma lista de conteúdos com o tempo de cada um.
- **Automático** (padrão), regras em `scenes.ts`, com testes:
  - inscrições abertas → inscritos + QR code;
  - rodada pareada → rodada por 5 min e depois a rotação escolhida;
  - últimos 5 min de um torneio → o timer dele cresce;
  - torneio encerrado → classificação final (como hoje).
- A escolha fica salva no navegador, e um padrão por loja vale para os próximos eventos.

## 7. Biblioteca comum (pareadores, timer e telão)

Pedido do Lucas (2026-12-14): separar numa biblioteca os componentes que vão ser comuns a todos
os pareadores, ao timer e ao telão. Hoje a única peça compartilhada é o Time Walk; o resto está
dentro do `pareador-commander`. Contei o que no código do pareador fala de Commander (comandante,
mesas, listas, Scryfall) para separar o que é de todos do que é de um jogo.

### O que vai para a biblioteca

| Pacote | O que leva | De onde sai hoje |
|---|---|---|
| **`core`** (layer) | **Identidade**: cores, fontes (`@fontsource`), estampa, submarca, ícone C, classes `cg-*`, tema do Nuxt UI e a lista de ícones empacotados. **Moldura do app**: cabeçalho com conta e envio ao site, rodapé com crédito, faixa amarela (`TickerBar`), paginação (`ListPager`, `usePaged`, `useShowMore`, `fetchAllPages`), botão Colar, janela de novidades. **Contas e nuvem**: cliente do Supabase, login e `/conta`, a fila local-first com envio pendente (`syncState`, parte de `useCloudSync`), o aviso ao vivo (`liveSync`, `useLiveUpdates`), tags e filtros (`tags.ts`, `TagFilter`, `useTagCatalog`), lista de Eventos. **Jogador**: nome com arte e foco (`PlayerName`, `ArtFocusEditor`, o recorte por rosto de `useCommanderArt` sem a parte do Scryfall), importação de jogadores por lista/CSV, inscrição online, sorteio (`random.ts`), formatação. **Imagem de resultado**: o desenho em canvas com a identidade (`resultImageCanvas.ts`), recebendo as colunas prontas. | `app/assets`, `app.vue`, ~25 arquivos de `components/`, `composables/`, `domain/` e `utils/` do pareador |
| **`timer`** (layer) | O Time Walk como biblioteca: `<Timer>`, PiP, `useTimerList`, `useTimer`, `useSound`, mais a ponte de rodada que hoje está no pareador (`useRoundTimer`, nome + duração) e o estado por horário de término (`endsAt`) | `Counter-Time-Walk` e `useRoundTimer.ts` |
| **`telao`** (layer) | Contrato `TelaoFeed`, componentes de partidas, classificação e timers, a ponte e as cenas (seções 2 a 6) | `telao.vue`, `TvFinalStandings.vue`, `telao.ts` |
| **`torneio`** (TS puro) | Regras comuns aos jogos de duelo: suíço 1x1 com bye, desempates (OW%, OMW%, GW%, OGW%, OOW%), chave eliminatória, placar em games. Nasce com o primeiro pareador 1x1 (estudo de 2 jogadores). | Novo |
| **`magic`** (layer) | O que o Commander e um futuro pareador de Magic 1x1 dividem: leitura de listas (`decklist.ts` sem a regra de 100 cartas), nomes de cartas no Scryfall (`cardNames`, `useCardNames`), link e importação de deck (`deckUrl`, Moxfield/Archidekt), arte do Scryfall, exportação para o EventLink | `domain/` e `supabase/functions/_shared` do pareador |

**Fica em cada pareador** só o que é do formato: no Commander, as mesas de 3–4 (`pods.ts`,
`PodCard`), a pontuação por colocação, o top cut em mesas, o comandante (`commanders.ts`,
`CommanderPicker`, `commanderStats`), a regra das 100 cartas e o `telaoFeed.ts`.

Quem usa o quê:

```
Time Walk (app)      = core + timer
Telão (app)          = core + timer + telao
Pareador Commander   = core + timer + telao + magic + regras do Commander
Pareador Magic 1x1   = core + timer + telao + magic + torneio + regras do formato
Pareador Pokémon     = core + timer + telao + torneio + regras do Pokémon
```

O Time Walk deixa de ter identidade própria e passa a usar a do `core`. É o mesmo pedido de
seguir a identidade do pareador que está em outra frente; feito assim, fica resolvido de vez.

### Como organizar e distribuir

| | A. Um repositório por pacote (submódulos, como hoje) | B. Um repositório só com todos os pacotes (recomendada) | C. Pacotes publicados no npm |
|---|---|---|---|
| Uma mudança que toca `core` e `timer` | Dois PRs, dois submódulos | Um PR | Um PR e duas versões publicadas |
| Cópias duplicadas | Sim: o telão traz o Time Walk, que traz o `core`… | Não: um submódulo só por pareador | Não: o npm resolve |
| Conta e publicação | Não | Não | Conta de organização no npm, token no CI, uma versão a cada mudança |
| Versão usada pelo pareador | Commit de cada submódulo | Commit de um submódulo | Número de versão |

**Recomendação: B.** Um repositório `counter-libs` (nome a decidir) com:

```
counter-libs/
  packages/core       layer
  packages/timer      layer
  packages/telao      layer
  packages/magic      layer
  packages/torneio    TS puro (quando houver o 1º pareador 1x1)
  apps/time-walk      o Time Walk avulso (timer.countergamehouse.com.br)
  apps/telao          o telão (telao.countergamehouse.com.br)
  supabase/migrations só o schema `core` (contas, tags, novidades lidas…)
```

- **Cada pareador tem um submódulo só** (`libs/`) e lista as layers que usa no `nuxt.config.ts`
  (`extends: ['./libs/packages/core', './libs/packages/timer', …]`). Os pacotes entram como
  workspaces do npm do pareador, então as dependências são instaladas uma vez. O fluxo é o de
  hoje com o Time Walk: merge na biblioteca, `git submodule update --remote libs` e commit.
- **O `Counter-Time-Walk` vira esse repositório**, renomeado: o GitHub mantém o histórico, as
  issues, o Pages e redireciona o nome antigo. O Time Walk avulso passa para `apps/time-walk`.
  Convém fazer depois do merge do PR de domínio do Time Walk (#16).
- **Publicar no npm (C) fica para quando houver dois ou mais pareadores em produção** e as
  mudanças na biblioteca ficarem mais raras. A troca é só no `package.json` dos pareadores.

### Regras da biblioteca

- **Nenhuma regra de jogo no `core`, no `timer` nem no `telao`.** O teste é simples: o pacote
  não pode citar comandante, mesa de 4, Pokémon etc.
- **Nada global sem pedir.** Hoje tudo o que o Time Walk registra (atalhos, CSS, plugins) vale
  no pareador inteiro. Na biblioteca, atalhos e plugins só ligam quando o app chama (ex.:
  `useKeyboardShortcuts()` só na página do timer). O CSS global se limita à identidade.
- **TS puro em `domain/`, sempre com testes**, como no pareador hoje. Os testes vão junto com o
  código, e o CI da biblioteca roda os testes de todos os pacotes e o build dos dois apps.
- **Mudança compatível por padrão:** campo novo opcional, função nova em vez de mudar a
  assinatura. Quando quebrar, a biblioteca ganha uma tag (`v2.0.0`) com uma nota do que mudar, e
  cada pareador atualiza quando puder (o submódulo fica no commit antigo até lá).
- **Banco:** o schema `core` (contas, perfis, tags, novidades lidas) tem as migrações na
  biblioteca; cada pareador, as do seu schema (seção 2). As tabelas de hoje continuam em
  `public` até uma migração planejada.

### Custo e ordem

A extração não muda nada para o organizador: os testes atuais do pareador garantem que tudo
continua igual. Ordem sugerida, um PR por passo:

1. repositório (renomear o Time Walk), `apps/time-walk` e `packages/timer`: 1 dia;
2. `packages/core` com a identidade, e o Time Walk passando a usá-la: 1–2 dias;
3. `core` com contas, nuvem, tags, paginação, jogador e imagem; o pareador trocando os
   arquivos dele pelos da biblioteca: 3–4 dias;
4. `packages/magic`: 1–2 dias (pode esperar o 2º pareador de Magic);
5. `packages/telao`: junto da etapa do telão (seção 10).

## 8. Internet ruim no evento

- **Sem internet, o essencial continua:** timers, rodadas, classificação, avisos e QR code,
  pela ponte.
- **Service worker passa a ser necessário.** Hoje, um F5 sem internet pode não abrir o site.
  Com o telão separado, a página do telão e as pontes de cada pareador precisam abrir sem
  internet, então o telão e cada pareador ganham um service worker (PWA). Também é o que
  permite instalar o telão como app.
- **Outro aparelho:** sem internet, o telão remoto continua com o último feed e o timer pelo
  `endsAt`, com o aviso "Sem conexão".

## 9. Futuros pareadores

Para um pareador novo ganhar o telão:

1. adicionar o submódulo da biblioteca e as layers `core`, `timer` e `telao`;
2. escrever `app/domain/telaoFeed.ts` (torneio → `TelaoFeed` e ações), com testes;
3. publicar a página `/telao-ponte` (vem pronta do pacote `telao`) e pôr o endereço do pareador na
   lista do telão.

| Jogo | Partida | Classificação | Extra |
|---|---|---|---|
| Commander (hoje) | Mesas de 3–4, pontos antes da rodada, vencedor ou colocação | OW%, V-E-D, Pts | Arte do comandante |
| Magic 1x1 (Modern, Pauper, Duel Commander…) | 2 assentos, placar em games | Pts, OMW%, GW%, OGW% | "5 turnos após o tempo"; vista por nome |
| Pokémon | 2 assentos, por divisão (`group`) | Pts, OW%, OOW% | Divisões alternadas; "3 turnos após o tempo" |
| One Piece | 2 assentos | Pts, OMW% | Líder como `subtitle` e arte |
| Riftbound | 2 assentos, ou duplas (`team`) | Conforme o regulamento | Lenda como `subtitle` |

O estudo de 2 jogadores (`docs/ESTUDO-2-JOGADORES.md`, branch `claude/clever-babbage-esd50m`)
previa uma `layers/core` com "timer e telão" e uma `layers/duel`. Este estudo as detalha como os
pacotes `core`, `timer`, `telao` e `torneio` da biblioteca (seção 7).

## 10. Recomendação, riscos e plano

**Recomendação:** opção B para o telão e a biblioteca no formato de um repositório só. Começar
pelo único ponto que ainda não sabemos se funciona, a **ponte** entre subdomínios (1 dia de
protótipo). Se ela falhar, a saída é a opção C (todos os apps no mesmo endereço), decidida antes
do merge dos PRs de domínio. Em seguida, a biblioteca, porque o telão novo já nasce dentro dela.

**Riscos**

- **A ponte depende de o navegador não separar o armazenamento entre subdomínios do mesmo
  site.** Hoje é assim no Chrome e no Firefox, mas é regra do navegador. Mitigação: protótipo
  primeiro; a opção C como reserva.
- **Extrair a biblioteca pode quebrar o pareador ou o Time Walk.** Mitigação: um PR por passo,
  os testes atuais e a conferência com Playwright nos dois apps.
- **Uma mudança na biblioteca afeta todos os apps.** Mitigação: as regras da seção 7 (nada de
  jogo nem nada global, mudança compatível, CI com os dois apps) e o submódulo fixo em cada
  pareador até ele atualizar.
- **Ações pela central** mexem no torneio. Mitigação: só as ações que o pareador declara,
  executadas pelas regras dele, com confirmação nas que não se desfazem.
- **Regressão no telão do Commander.** Mitigação: testes do `telaoFeed.ts` e conferência com
  Playwright em 1366×768 e 1920×1080.

**Plano**

| Etapa | O que entrega | Esforço |
|---|---|---|
| 0. Protótipo da ponte | Ponte entre `commander.` e `telao.` (ou nos endereços de hoje) | 1 dia |
| 1. Biblioteca comum | Repositório único (Time Walk renomeado), `timer`, `core` com identidade, contas, nuvem e componentes; pareador e Time Walk usando a biblioteca, **sem mudar nada por fora** | 5–7 dias |
| 2. Telão: contrato e app | Pacote `telao`, `telaoFeed.ts` no pareador, timer por `endsAt` salvo, `/tela` e `/central`, cenas (rodada, classificação, inscritos, aviso, QR code, imagens), rotação e automático. O telão de 1 torneio continua igual | 5–6 dias |
| 3. Vários torneios | Ponte nos pareadores, escolha de até 3 torneios, barra de timers, colunas, paginação e vista por nome | 3–4 dias |
| 4. Controle | Timers e ações declaradas pelos pareadores, com confirmação | 2–3 dias |
| 5. Service worker | Telão e pareador abrindo sem internet | 1–2 dias |
| 6. Outro aparelho | Supabase compartilhado com schema por módulo, `telao.feeds` e telão remoto só de exibição (migrações precisam de aprovação para produção) | 2–3 dias |
| Depois | `magic` (com o 2º pareador de Magic), `torneio` (com o 1º pareador 1x1), vídeo (seção 11) | — |

Total das etapas 0 a 6: **19–26 dias**. As etapas 0 a 3 já entregam o telão com vários torneios;
4 a 6 podem vir depois.

**Para decidir**

- O nome do repositório da biblioteca (`counter-libs`?) e se o `Counter-Time-Walk` é renomeado
  para ele.
- O subdomínio do telão (`telao.countergamehouse.com.br`, mais um CNAME na Cloudflare).
- Se a central deve ter as ações do nível 2 (parear, iniciar rodada) ou só o timer e a TV.

## 11. Melhorias futuras: vídeo no telão

Decisão do Lucas (2026-12-14): **seguir sem o player de vídeo por enquanto**. Esta seção guarda o
que foi estudado para quando ele voltar. O telão já nasce com o espaço para isso: o contrato e as
cenas não mudam, só entra mais um tipo de conteúdo. Os layouts que dependem de vídeo ("Jogo +
torneios" e "faixa por cima") ficam para essa etapa; as maquetes estão em
`/mnt/project-files/telao/layouts/`.

### Serviços que entram dentro do layout

O organizador cola um link. `videoUrl.ts` reconhece o serviço e extrai o id (como `deckUrl.ts`
faz com os decks), e o telão monta o player oficial. Só `https` e só serviços da lista.
Pesquisa feita em 2026-12-14; o que está marcado "testar" precisa do protótipo.

| Serviço | Como | Limites |
|---|---|---|
| **YouTube** (vídeo, live, estreia) | IFrame Player API com o id do vídeo (`watch?v=`, `youtu.be/`, `/live/`). Live e estreia mostram a contagem antes de começar. Pelo canal (`embed/live_stream?channel=`) é informal e falha às vezes: **testar**. | Começa **mudo**. O dono pode bloquear a incorporação, e vídeos com restrição de idade não tocam fora do YouTube. **Nada pode ficar por cima do player.** Mínimo de 200×200. Exige o cabeçalho `Referer` desde o fim de 2025 (erro 153 sem ele): usar `referrerpolicy="strict-origin-when-cross-origin"`, o padrão dos navegadores. |
| **Twitch** (live e vídeos) | `player.twitch.tv/?channel=…&parent=<endereço do telão>` ou a Embed API | `parent` com o endereço exato (o telão preenche com `location.hostname`), site em `https`, mínimo de 400×300 para o autoplay. Começa mudo. |
| **Kick** (live) | `player.kick.com/<canal>?autoplay=true&muted=true` | Sem API de volume. Documentação curta e antiga: **testar**. |
| **Vimeo** | `player.vimeo.com/video/<id>?autoplay=1&muted=1` | O dono pode restringir os domínios. |
| **Arquivo por link** (`.mp4`, `.webm`, `.m3u8`) | `<video>` (HLS com `hls.js`) | Depende do servidor permitir. |
| **Arquivo no computador** | O organizador escolhe o arquivo; o Chrome lembra entre sessões | **Funciona sem internet.** |

Som: todo vídeo começa mudo (regra dos navegadores) e um clique na central liga o som. No
YouTube, Twitch, Vimeo e arquivo, o telão abaixa o volume do vídeo quando um alarme toca.

### Premiere e Prime Video: janela posicionada pelo telão

Esses dois **não entram dentro do layout**: usam DRM, não oferecem player para outros sites e
não deixam ser abertos dentro de um `iframe`. Também **não vamos capturar a tela** deles para
dentro do telão: com DRM a captura costuma sair preta, e tentar contornar isso é o tipo de
bloqueio que o projeto decidiu não contornar.

O que funciona é o que a loja já faz à mão, feito pelo telão:

**Modo moldura (recomendado).** O telão desenha o layout "Jogo + torneios" com um espaço 16:9
reservado e um botão **"Abrir Premiere"** / **"Abrir Prime Video"**. O botão abre o site oficial
numa janela própria, **já na posição e no tamanho exatos do espaço** (`window.open` com posição
e tamanho). Se a TV for uma 2ª tela, o telão usa a Window Management API do Chrome/Edge, que pede
permissão uma vez, para pôr a janela na TV. O organizador entra na conta, escolhe o jogo e dá
play. "Reposicionar" reabre a janela no lugar certo.

- O telão roda como app instalado (sem barra do navegador) e maximizado, e a janela do jogo fica
  por cima dele.
- Pontos a testar no computador da loja:
  - se o player do Premiere (Globoplay) e do Prime Video ocupa a janela inteira sem usar a tela
    cheia (que cobriria o layout). O telão não muda o botão de tela cheia do site deles. No
    Firefox, a configuração `full-screen-api.ignore-widgets = true` (em `about:config`) faz a
    tela cheia ocupar só a janela, sem extensão: testar se ainda funciona e se os dois serviços
    tocam no Firefox. O Chrome não tem essa opção; as extensões que fazem isso injetam código na
    página do serviço, e o telão não deve depender delas;
  - a barra fina de título que a janela do navegador sempre tem;
  - o que acontece quando alguém clica no telão (ele vem para a frente; a central ganha "Trazer
    o jogo para a frente").

**Modo faixa por cima (alternativa).** O jogo fica em tela cheia no site oficial e o telão vira
uma janela Picture-in-Picture (a mesma API que o Time Walk já usa), **sempre por cima**, com os
3 timers e a rodada em rotação. Fica mais perto do que a loja faz hoje e não depende do player
caber na janela. Limites: o navegador decide o tamanho máximo, o site não escolhe a posição (o
organizador arrasta uma vez), uma janela dessas por vez e só no Chrome/Edge.

**Modo PiP do próprio vídeo (pergunta do Lucas, 2026-12-14).** O Chrome tem um botão de
Picture-in-Picture nos controles de mídia que tira o vídeo da página e o põe numa janela só dele,
sem barra de endereço e sempre por cima. Ele aparece para o Prime Video; no site do Globoplay, a
confirmar. O telão **não consegue abrir nem posicionar esse PiP**: só a página dona do vídeo ou o
próprio usuário abrem, e quem posiciona é o usuário. O que o telão faz é reservar o espaço com uma
moldura "arraste o jogo aqui" em 16:9, e o organizador arrasta e ajusta o PiP por cima dela. O
Chrome deixa o PiP chegar a 80% da largura ou da altura da tela, mais do que o espaço do layout
"Jogo + torneios". Comparado ao modo moldura, a imagem fica mais limpa (só o vídeo) e o PiP não
some atrás do telão se alguém clicar nele; em troca, o encaixe é manual, e o PiP só tem o botão de
pausa. Entra no teste no computador da loja junto dos outros dois modos, quando o vídeo voltar.

Não há como o telão controlar esse PiP. A API de Picture-in-Picture de vídeo só informa o tamanho
(não deixa mudar nem posicionar) e só pode ser chamada pela página dona do vídeo. O Firefox não
oferece API de PiP nenhuma, só o botão dele. Uma extensão que abrisse o PiP no site do streaming
seria um script injetado em página de terceiros, que o projeto descartou. Quem tem tamanho
controlado é a janela que o telão abre (modo moldura) ou um app desktop (abaixo).

**Direitos:** contas do Premiere e do Prime Video são de uso pessoal, e exibir em loja aberta
ao público em geral pede licença comercial (a Globo já restringiu a exibição de jogos em
bares sem autorização). O telão não muda essa situação, que já existe hoje; fica registrada como
risco para a loja avaliar.

### App desktop

Avaliado a pedido do Lucas (2026-12-14): empacotar o telão (e os pareadores) num app instalado
no computador da loja, com Electron ou Tauri, em vez de só sites.

**O que um app desktop libera de verdade:**

| Ganho | Por quê | Peso para a loja |
|---|---|---|
| **Janelas sob controle** | O app cria a janela da TV sozinho, sem bordas, em tela cheia na 2ª tela, sempre por cima se precisar, e reabre igual no dia seguinte | Alto |
| **Premiere e Prime dentro do layout** | O app pode mostrar o site oficial numa área da própria janela (uma "vista" de navegador, que não é um `iframe` e não sofre o bloqueio). Só com o Electron da castLabs, que traz o DRM Widevine e é assinado pelo serviço gratuito deles. **Não há garantia de que Globoplay e Prime Video aceitem tocar nele**, e a qualidade pode ficar limitada a 720p ou menos. Mostrar o site inteiro, sem esconder partes dele nem injetar código, fica dentro da regra de não contornar bloqueios. | Alto, mas incerto |
| **Sem barreira entre os apps** | Pareadores e telão no mesmo app conversam direto; não precisa de ponte nem de service worker | Médio (a ponte resolve) |
| **Rede local sem internet** | O app pode servir o telão na rede da loja: uma TV com navegador ou um 2º notebook segue os torneios pelo Wi-Fi mesmo com a internet fora | Médio |
| **Arquivos do computador** | Ler os arquivos do TOM (Pokémon) e salvar backups automáticos em pasta, sem pedir permissão a cada vez | Médio, quando houver o pareador de Pokémon |

**O que custa:**

- **Instalar e atualizar** em cada computador, com atualização automática para não ficar gente em
  versão velha. Os jogadores continuam no site: o app é uma casca em volta dos mesmos sites, não
  uma reescrita.
- **Certificado de assinatura do Windows** (sem ele, o Windows avisa que o app "pode ser
  perigoso"), pago por ano, e outro para o macOS, se houver Mac.
- **Tamanho e manutenção:** o Electron pesa ~150 MB e precisa acompanhar as versões do Chromium
  (segurança). O Tauri é leve, mas usa o navegador do sistema e **não toca Premiere/Prime dentro
  do app**, o que tira o principal motivo.
- **Termos dos serviços de streaming** para um app que não é um navegador comum: não encontrei
  regra clara, e a licença comercial (acima) continua igual.

**Recomendação:** ainda não. Os sites com a ponte já cobrem vários torneios, sem internet. Quando
o vídeo voltar, o primeiro passo é testar no computador da loja a janela posicionada, o PiP e o
Firefox; se nenhum ficar bom, testamos o Electron da castLabs com o Premiere e o Prime Video (1–2
dias). Se tocarem bem, uma casca desktop só para o telão custa uns **4–6 dias**, mais o
certificado, sem mexer nos sites.

## Fontes

- [YouTube API Services: Required Minimum Functionality (tamanho mínimo, autoplay, nada sobre o player)](https://developers.google.com/youtube/terms/required-minimum-functionality)
- [Simon Willison: YouTube embed error 153 e o cabeçalho Referer (dez/2025)](https://simonwillison.net/2025/Dec/1/youtube-embed-153-error/)
- [Twitch: Embedding Video and Clips (`parent`, mínimo de 400×300, autoplay)](https://dev.twitch.tv/docs/embed/video-and-clips/)
- [Twitch: Embedding Everything](https://dev.twitch.tv/docs/embed/everything)
- [Kick: How to embed your Kick livestream](https://help.kick.com/en/articles/8010826-how-to-embed-your-kick-livestream)
- [Chrome: Autoplay policy](https://developer.chrome.com/blog/autoplay)
- [Chrome: Storage Partitioning (iframes do mesmo site não são separados)](https://privacysandbox.google.com/cookies/storage-partitioning)
- [Chrome: Window Management API (posicionar janelas em outra tela)](https://developer.chrome.com/articles/window-management)
- [Chromium: PiP de vídeo pode ter até 80% da tela](https://chromium.googlesource.com/chromium/src/+/67df4c338d22f5d9f3e16d7a9e78187eba17fcbb%5E%21)
- [Chrome: Document Picture-in-Picture (sempre por cima; o site não escolhe a posição)](https://developer.chrome.com/docs/web-platform/document-picture-in-picture)
- [Supabase: Database Migrations (histórico único de migrações por projeto)](https://supabase.com/docs/guides/deployment/database-migrations)
- [Electron: Testing Widevine CDM (aponta para o Electron for Content Security da castLabs)](https://electronjs.org/pt/docs/latest/tutorial/testing-widevine-cdm)
- [castLabs EVS: assinatura VMP do Electron for Content Security](https://pypi.org/project/castlabs-evs)
- [Netflix: exibição pública ou uso comercial (contas são de uso pessoal)](https://help.netflix.com/pt/node/633853347904100)
