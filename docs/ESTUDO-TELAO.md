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
- Uma **central** controla os 3 torneios: timer, parear, iniciar, lançar resultados, drop. Cada
  pareador diz no feed o que pode ser feito e como se lança um resultado; quem valida e grava é
  ele. Inscrições, configurações e exportações continuam no pareador.
- O código comum sai do pareador para duas bibliotecas: **`counter-components`** (só visual) e
  **`counter-libs`** (só funcional). O **`Counter-Time-Walk`** fica só com o timer. Os pareadores,
  o Time Walk e o telão as usam como dependências do npm apontando para o GitHub.

| | Hoje | Proposta |
|---|---|---|
| Onde mora | `app/pages/torneio/[id]/telao.vue` no pareador | Repositório `counter-telao` (o app), com as partes reaproveitáveis nas bibliotecas |
| Torneios | 1, do Commander | Até 3, de qualquer pareador |
| Conteúdo | Timer + mesas, ou classificação final | Timers + rodadas, classificação, inscritos, aviso, QR code, patrocinadores |
| Dados | O `Tournament` do Commander, do `localStorage` | `TelaoFeed`, comum a todos os jogos |
| Timer | Cada janela conta e se acerta pelo `BroadcastChannel` | Horário de término (`endsAt`) salvo pelo pareador; o telão só calcula |
| Controle | Atalhos do timer no telão | Central com timer, rodadas e resultados dos 3 torneios, declarados por cada pareador |
| Código comum | Só o Time Walk, como submódulo | `counter-components` (visual), `counter-libs` (funcional) e o Time Walk (timer) |

## 1. Como o telão funciona hoje

- `/torneio/:id/telao` abre numa janela própria (`window.open(..., 'popup')`) no mesmo
  navegador do organizador. Lê o torneio do `localStorage`, por isso funciona sem internet.
- `useRoundTimer.ts` usa o primeiro timer do Time Walk e troca o estado entre as janelas pelo
  `BroadcastChannel` `pareador-commander:round-timer`: cada janela conta sozinha e se acerta a
  cada início, pausa ou ajuste. *(2026-12-15: trocado pelo horário de término salvo no
  `localStorage`, com `useTimerSync` do Time Walk; veja o README.)*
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
counter-components/                 biblioteca visual (seção 7)
  telao/                            partidas, classificação, barra de timers, cenas
counter-libs/                       biblioteca funcional (seção 7)
  telao/                            contrato TelaoFeed, ponte, transporte, regras das cenas
counter-telao/                      o app do telão (telao.countergamehouse.com.br)
  pages/tela.vue                    o que vai na TV
  pages/central.vue                 controle: fontes, cenas, timers e ações

pareador-commander/                 (e cada pareador futuro)
  package.json                      @countergamehouse/components, @countergamehouse/libs, @countergamehouse/time-walk
  app/domain/telaoFeed.ts           Tournament → TelaoFeed e ações disponíveis (TS puro, com testes)
  app/pages/telao-ponte.vue         a ponte (página sem tela, pronta no counter-libs)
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
- **Protótipo (2026-12-14): funcionou no Chromium 158**, com o particionamento do Chrome ligado
  e os subdomínios reais apontados para a máquina de teste: dois pareadores no mesmo telão, sem
  internet, comandos aplicados pela aba do organizador ou pela ponte (com a aba fechada), regra do
  pareador recusando com a mensagem dele, telão fora da lista sem dados e, como controle, um telão
  de outro site sem enxergar nada. Código e resultado em `prototipos/ponte/`. Falta conferir no
  Firefox e no endereço real com HTTPS.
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
| `telao` | `counter-libs` | `telao.feeds` |
| `pokemon`, `riftbound`… | cada pareador novo | As tabelas do jogo |
| `core` (depois) | `counter-libs` | Contas e perfis, quando o 2º pareador precisar deles |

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
  resultForm?: ResultForm         // como lançar o resultado desta partida na central
  reported?: string               // "Lançado pelos jogadores", "Contestado"
}

// O pareador diz quais resultados valem; a central só desenha as opções.
export type ResultForm =
  | { kind: 'choose'; options: { value: string; label: string }[] }   // "Vitória de Ana", "Empate", "Bye"…
  | { kind: 'order'; seats: string[] }                                // colocação (1º a 4º)
  | { kind: 'score'; maxGames: number; draws: boolean }               // placar em games (2-1, 1-1-1…)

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
  id: string                      // 'pair-next', 'start-round', 'drop', 'undo-pairing'…
  label: string                   // "Parear rodada 3"
  group?: string                  // "Rodada", "Jogadores", "Torneio" (para agrupar os botões)
  enabled: boolean
  reason?: string                 // "Faltam 2 resultados"
  confirm?: string                // texto da confirmação, para ações que não dá para desfazer
  params?: { key: string; label: string; type: 'participant' | 'match' | 'number' | 'text' }[]
}

export type Command =
  | { type: 'timer'; action: 'toggle' | 'add' | 'reset'; seconds?: number }
  | { type: 'action'; id: string; params?: Record<string, string | number> }
  | { type: 'result'; matchId: string; value: unknown }   // valor no formato do ResultForm
  | { type: 'clear-result'; matchId: string }

// Resposta do pareador a cada comando: a central mostra o erro com as palavras dele.
export type CommandReply = { ok: true } | { ok: false; message: string }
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

**Decisão do Lucas (2026-12-14): a central controla o torneio de verdade**, não só o timer e a
TV. Para cada um dos 3 torneios:

- **timer:** iniciar/pausar, ±30 s, reiniciar;
- **rodada:** parear a próxima, iniciar, desfazer o pareamento, passar para o top cut, encerrar;
- **resultados:** lançar, corrigir e limpar o resultado de cada mesa ou partida, ver os
  lançamentos dos jogadores e resolver as contestações;
- **jogadores:** drop e outras ações que o pareador oferecer;
- **TV:** layout, conteúdo, rotação;
- **"Abrir no pareador"** para o que não está na central (inscrições, configurações, listas,
  exportações).

**Como isso fica genérico.** A central não sabe as regras de nenhum jogo. Cada pareador diz no
feed:

- **quais ações estão disponíveis agora** (`actions`): "Parear rodada 3" só aparece ativa quando
  todos os resultados foram lançados; desativada, mostra o motivo ("Faltam 2 resultados"). Ações
  que não se desfazem trazem o texto da confirmação. Ações com parâmetros (ex.: drop) dizem o que
  pedir (um jogador, uma partida, um número);
- **como lançar o resultado de cada partida** (`resultForm`): no Commander, "vencedor", "empate
  entre…" ou a ordem de colocação; num duelo, o placar em games. A central desenha as opções e
  manda o valor; quem valida é o pareador (no Commander, `resultProblem`) e, se recusar, a central
  mostra a mensagem dele.

Com isso, a central é a mesma para todos os jogos, e um pareador novo só preenche o feed. Quem
grava continua sendo o pareador, com as regras de domínio de sempre (`app/domain/`), então a regra
de "nada de jogo no telão" se mantém.

**Um torneio, um lugar que grava.** O organizador pode estar com a central e a página do pareador
abertas ao mesmo tempo. Para não haver duas versões do torneio:

- os comandos da central vão para o pareador pela ponte e são aplicados **por uma aba só**: a do
  organizador, se estiver aberta (a ponte repassa pelo `BroadcastChannel`); senão, a própria
  ponte aplica e salva no `localStorage`;
- toda aba do pareador relê o torneio quando o `localStorage` muda (evento `storage`), então a
  página do organizador mostra na hora o que a central fez, e vice-versa;
- o envio ao site e o aviso ao vivo continuam como hoje.

Como o comando chega: central → ponte do pareador (`postMessage`) → o pareador aplica. Se a aba
do organizador estiver aberta, ela aplica e salva; se não, a própria ponte aplica e salva no
`localStorage`, e a aba lê quando abrir. Pelo Supabase (outro aparelho), a 1ª versão só mostra;
com o Supabase compartilhado e o organizador entrando na central com a mesma conta, os mesmos
comandos podem passar por lá depois, com a permissão checada pela RLS.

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

## 7. Bibliotecas comuns (pareadores, timer e telão)

Pedido do Lucas (2026-12-14): separar numa biblioteca os componentes comuns a todos os
pareadores, ao timer e ao telão. Decisão do Lucas no mesmo dia:

- **`counter-components`**: só componentes visuais;
- **`counter-libs`**: toda a parte funcional;
- **`Counter-Time-Walk`** continua existindo e passa a ser **só o timer**.

Hoje a única peça compartilhada é o Time Walk; o resto está dentro do `pareador-commander`.
Contei o que no código do pareador fala de Commander (comandante, mesas, listas, Scryfall) para
separar o que é de todos do que é de um jogo.

### A divisão

**`counter-components` (visual).** Recebe tudo por props e avisa por eventos. Não chama o
Supabase, não lê o `localStorage`, não sabe de jogo.

| Grupo | O que leva | De onde sai hoje |
|---|---|---|
| Identidade | Cores, fontes (`@fontsource`), estampa, submarca, ícone C, classes `cg-*`, tema do Nuxt UI (incluindo as regras de botão que hoje o Time Walk copia do pareador) e a lista de ícones empacotados | `app/assets`, `app.config.ts`, `nuxt.config.ts` |
| Moldura do app | Cabeçalho (com os botões de envio e de conta como props), rodapé com crédito, faixa amarela (`TickerBar`), paginação (`ListPager`), botão Colar, janela de novidades (`NovidadesModal`, recebendo os avisos) | `app.vue` e `components/` |
| Jogador e listas | Nome com arte e foco (`PlayerName`, recebendo a imagem e o foco prontos), editor de foco (`ArtFocusEditor`), tabela de classificação por colunas, filtro e selo de tags | `components/` |
| Telão | Partidas com N assentos, classificação final, barra de timers, cenas (seções 3 a 6), recebendo o `TelaoFeed` | `telao.vue`, `TvFinalStandings.vue` |
| Imagem de resultado | O desenho em canvas na identidade, recebendo as colunas prontas | `utils/resultImageCanvas.ts` |
| Magic (visual) | Campo da lista com avisos na linha, campo do link do deck, janela da lista, seletor de cartas, dividido entre o Commander e um futuro Magic 1x1 | `DeckTextarea`, `DeckCheck`, `DeckUrlField`, `DeckListModal`, `CommanderPicker` (a parte de busca) |

**`counter-libs` (funcional).** Composables e TypeScript puro, sem `.vue` e sem CSS, sempre com
testes.

| Módulo | O que leva | De onde sai hoje |
|---|---|---|
| `nuvem` | Cliente do Supabase, login e conta, a fila local-first com envio pendente (`syncState`, parte de `useCloudSync`), aviso ao vivo (`liveSync`, `useLiveUpdates`), paginação no banco (`fetchAllPages`, `usePaged`, `useShowMore`) | `composables/`, `domain/`, `utils/` |
| `evento` | Tags e filtros (`tags.ts`, `useTagCatalog`, `useTagFilter`), lista de Eventos, inscrição online, importação de jogadores por lista/CSV, novidades (lidas por conta), sorteio (`random.ts`), formatação | `domain/`, `composables/` |
| `arte` | Recorte pelo rosto (face-api, smartcrop) e cache das artes, sem saber de onde vem a imagem | `useCommanderArt` sem a parte do Scryfall |
| `telao` | Contrato `TelaoFeed`, ponte, transporte (ponte e Supabase), regras das cenas e da rotação | Novo |
| `magic` | Leitura de listas (`decklist.ts` sem a regra de 100 cartas), nomes no Scryfall (`cardNames`, `useCardNames`), link e importação de deck (`deckUrl`, Moxfield/Archidekt), arte do Scryfall, exportação para o EventLink | `domain/`, `supabase/functions/_shared` |
| `torneio` | Suíço 1x1 com bye, desempates (OW%, OMW%, GW%, OGW%, OOW%), chave eliminatória, placar em games. Nasce com o primeiro pareador 1x1 | Novo |
| Banco | Migrações do schema `core` (contas, perfis, tags, novidades lidas) | `supabase/migrations` (quando sair de `public`) |

**`Counter-Time-Walk` (só o timer).** `<Timer>`, PiP, `useTimerList`, `useTimer`, `useSound`, o
estado por horário de término (`endsAt`) e a sincronização entre janelas que hoje está no
`useRoundTimer` do pareador. Usa a identidade do `counter-components` (o visual do pareador que
acabou de entrar no Time Walk passa a vir de lá, sem cópia). Continua publicado sozinho em
`timer.countergamehouse.com.br`.

**Fica em cada pareador** só o que é do formato: no Commander, as mesas de 3–4 (`pods.ts`,
`PodCard`), a pontuação por colocação, o top cut em mesas, o comandante (`commanders.ts`,
`commanderStats`), a regra das 100 cartas, o `telaoFeed.ts` e a ligação entre as duas
bibliotecas (ex.: o cabeçalho visual recebendo o estado da nuvem).

**O app do telão** fica num repositório próprio, `counter-telao`, só com as páginas `/tela` e
`/central`: a parte visual vem do `counter-components` e a funcional do `counter-libs`, como em
qualquer pareador. (Confirmado pelo Lucas.)

Quem usa o quê:

```
Time Walk (timer.)    = components + Time Walk
Telão (telao.)        = components + libs + Time Walk
Pareador Commander    = components + libs (nuvem, evento, arte, telao, magic) + Time Walk
Pareador Magic 1x1    = components + libs (… + magic + torneio) + Time Walk
Pareador Pokémon      = components + libs (… + torneio) + Time Walk
```

### Como os repositórios se ligam

Com três repositórios compartilhados, o submódulo de hoje começa a atrapalhar: o Time Walk
precisa do `counter-components`, e o pareador também. Com submódulos dentro de submódulos, o
pareador acabaria com duas cópias do `counter-components`.

| | A. Submódulos | B. Dependência do npm apontando para o GitHub (recomendada) | C. Pacotes publicados no npm |
|---|---|---|---|
| Como entra | `libs/`, `components/`, `layers/time-walk` | `"@countergamehouse/components": "github:lucasfsanti/counter-components#v1.4.0"` no `package.json` | `"@countergamehouse/components": "^1.4.0"` |
| Cópias duplicadas | Sim, sem cuidado extra | Não: cada biblioteca declara as outras como `peerDependencies` e o npm instala uma vez | Não |
| Conta e publicação | Não | Não: a versão é uma tag no GitHub | Conta de organização no npm, token no CI, publicar a cada versão |
| Atualizar no pareador | `git submodule update --remote` e commit | Trocar a tag e `npm install` | `npm update` |

**Recomendação: B.** Cada repositório é uma Nuxt layer, e o Nuxt aceita uma layer vinda do
`node_modules` (`extends: ['@countergamehouse/components', '@countergamehouse/libs', '@countergamehouse/time-walk']`). O
`@countergamehouse/time-walk` e o `@countergamehouse/libs` declaram o `@countergamehouse/components` como
`peerDependencies`: quem monta o app instala uma vez só. Para testar uma mudança antes da tag,
o pareador aponta para a branch (`#claude/minha-branch`) ou usa `npm link`. O CI dos pareadores e
do GitHub Pages já baixa do GitHub, então nada muda na publicação. Se um dia as versões ficarem
frequentes ou houver outros usuários, a troca para o npm (C) é só no `package.json`.

O submódulo `layers/time-walk` do pareador sai e vira dependência, como os outros. A regra
"rode `git submodule update --init` antes do `npm install`" deixa de existir. Quando isso for
adotado, as instruções do projeto e o `contexto-projeto-claude.md` (seção "Como os repositórios se
ligam") precisam ser atualizados.

### Regras das bibliotecas

- **`counter-components` não tem lógica de negócio nem acesso a dados;** **`counter-libs` não
  tem tela.** Um componente que hoje faz as duas coisas (o cabeçalho que mostra o envio ao site,
  a janela de novidades que marca como lido) vira um componente visual + um composable, ligados
  no app.
- **Nenhuma regra de jogo fora dos módulos `magic` e `torneio`.** O teste é simples: `nuvem`,
  `evento`, `arte`, `telao` e os componentes não podem citar comandante, mesa de 4, Pokémon etc.
- **Nada global sem pedir.** Hoje tudo o que o Time Walk registra (atalhos, CSS, plugins) vale
  no pareador inteiro. Nas bibliotecas e no Time Walk, atalhos e plugins só ligam quando o app
  chama (ex.: `useKeyboardShortcuts()` só na página do timer). O CSS global se limita à
  identidade, no `counter-components`.
- **Testes junto do código.** O `counter-libs` testa o TS e os composables (Vitest, como hoje).
  O `counter-components` testa os componentes com `@vue/test-utils` e tem uma página de vitrine
  (todos os componentes com dados de exemplo) conferida com Playwright em 1366×768 e 1920×1080.
- **Versões com tag e mudança compatível por padrão:** campo novo opcional, função nova em vez de
  mudar a assinatura. Quando quebrar, a versão principal sobe (`v2.0.0`) com uma nota do que
  mudar, e cada app atualiza quando puder, porque fica preso na tag que usa.
- **Banco:** o schema `core` tem as migrações no `counter-libs`; cada pareador, as do seu schema
  (seção 2). As tabelas de hoje continuam em `public` até uma migração planejada.

### Custo e ordem

A extração não muda nada para o organizador: os testes atuais do pareador e do Time Walk
garantem que tudo continua igual. Ordem sugerida, um PR por passo:

1. `counter-components` com a identidade; Time Walk e pareador passando a usá-la (sai a cópia das
   regras de botão): 1–2 dias;
2. Time Walk como dependência do npm em vez de submódulo, com a sincronização entre janelas e o
   `endsAt`: 1 dia;
3. `counter-libs` com `nuvem`, `evento` e `arte`; o pareador trocando os arquivos dele pelos da
   biblioteca: 2–3 dias;
4. `counter-components` com a moldura do app, jogador, tabelas e imagem de resultado: 2 dias;
5. `magic` (visual e funcional): 1–2 dias, pode esperar o 2º pareador de Magic;
6. `telao` (visual e funcional) e o repositório `counter-telao`: junto da etapa do telão
   (seção 10).

**Andamento (2026-12-14).** Os pacotes estão nos repositórios
[counter-components](https://github.com/lucasfsanti/counter-components) e
[counter-libs](https://github.com/lucasfsanti/counter-libs) (branch `main`),
e o pareador os baixa do GitHub na versão `v0.1.0` (tags publicadas pelo Lucas):

- **Passo 1, parte do pareador:** `@countergamehouse/components` com fontes, cores, tema do Nuxt UI,
  classes `cg-*` e imagens da marca. O pareador ficou sem `app.config.ts` e com um `main.css` de
  uma regra. Falta o Time Walk passar a usar o pacote (precisa do repositório publicado).
- **Passo 3, primeira parte:** `@countergamehouse/libs` com `nuvem` (cliente do Supabase, canal ao
  vivo genérico, paginação), `evento` (tags, filtro por tags, sorteio, regras das novidades) e
  `arte` (foco pelo rosto, análise com face-api e smartcrop). Ficaram para um passo próprio a fila
  de envio e o login (misturados com o Commander no `useCloudSync`), a inscrição online, a
  importação de jogadores e a lista de Eventos.
- **Passo 1, parte do Time Walk, e passo 2 (2026-12-15):** o Time Walk estende o
  `counter-components` (saíram as cópias de CSS, `app.config.ts` e imagens) e virou o pacote
  `@countergamehouse/time-walk`; o pareador não tem mais o submódulo `layers/time-walk` e instala o
  Time Walk pelo npm. Telas do Time Walk sozinho e do pareador idênticas pixel a pixel; timer da
  rodada sincronizando entre organizador e telão. Ficou para depois a sincronização entre janelas e
  o `endsAt` dentro do Time Walk.
- Conferência: os 654 testes do pareador passam (agora divididos entre o pareador e o pacote, mais
  4 novos), eslint sem erro, as 8 telas conferidas (início, novo torneio, organizador, telão em
  1366×768, inscrição, eventos, conta e celular) saem idênticas pixel a pixel, e o foco das artes
  (rosto e recorte inteligente) dá o mesmo resultado de antes.
- **Passos 1 a 4 concluídos (2026-12-15 a 2026-12-18).** Time Walk com `endsAt` e sincronização
  entre janelas (`useTimerSync`); `counter-components` com cabeçalho, rodapé, letreiro, paginação,
  jogador, tabelas, telão final, filtro de tags, novidades, editor de foco e janela de
  compartilhar; `counter-libs` com a fila de envio e o login (`nuvem/syncQueue`, `nuvem/account`),
  a regra da inscrição online, a lista de jogadores em CSV e a lista de Eventos (`evento/`). Cada
  merge cria tag e release sozinho (GitHub Actions). Ficam os passos 5 (`magic`) e 6 (`telao`), e
  o Time Walk ainda com cabeçalho próprio.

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

1. instalar o `counter-components`, o `counter-libs` e o Time Walk e listá-los no `extends`;
2. escrever `app/domain/telaoFeed.ts` (torneio → `TelaoFeed` e ações), com testes;
3. publicar a página `/telao-ponte` (vem pronta do `counter-libs`) e pôr o endereço do pareador na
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
bibliotecas `counter-components` e `counter-libs` (módulos `telao` e `torneio`) e o Time Walk
(seção 7).

### One Piece e Riftbound (2026-12-19)

Os dois entram no plano de dois jeitos: **pareadores nossos** para eventos casuais e formatos que
a ferramenta oficial não cobre, e **leitura da ferramenta oficial** para mostrar os eventos
oficiais no telão.

| | Riftbound | One Piece |
|---|---|---|
| Ferramenta oficial | [PlayRiftbound.com](https://playriftbound.com/en-us/news/announcements/introducing-the-new-playriftboundcom/) (Riot, desde 14/09/2026; antes carde.io): site, login com Riot ID, pareamento, resultados e timer | App Bandai TCG+ e o painel web da loja (*Bandai TCG Event Manager Web*) |
| Obrigatória? | Para eventos oficiais de loja | Store Championship e Regionals: inscrição, check-in, pareamento e resultado no TCG+ |
| API ou exportação | Nenhuma documentada para pareamentos (a comunidade usa uma API GraphQL interna, sem documentação, só para buscar eventos) | Nenhuma encontrada |
| Termos | A Riot exige [registrar no portal de desenvolvedor](https://developer.riotgames.com/policies/riftbound) qualquer produto para jogadores, mesmo sem API oficial, com o aviso de não afiliação | Não encontrados para ferramentas de terceiros; quem usa outra ferramenta avisa os jogadores pelo TCG+ |
| Extensão que lê a tela do organizador | **Viável**: o organizador roda o evento no navegador | **A confirmar**: depende de o pareamento aparecer no painel web; se só no app, não dá |

**Extensão leitora.** Mesmo caminho da extensão do Mirror do EventLink (estudo de 2 jogadores,
§3, caminho 4): uma extensão do Chrome com um **leitor por site** (EventLink Mirror,
PlayRiftbound, TCG+ Event Manager) que transforma a tela que o organizador já abriu, logado, no
`TelaoFeed` (seção 3) e entrega à ponte do telão, como um pareador. Não faz login, não guarda
credencial e não busca nada sozinha: só lê o que está na tela. Riscos: quebra se o site mudar
(até ajustarmos o leitor, o telão mostra só o timer); precisa estar instalada no computador do
organizador; no Riftbound, registrar a ferramenta na Riot. Para escrever cada leitor, preciso do
HTML das telas do organizador durante um evento real (mesas, resultados e classificação).

**Pareadores.** One Piece e Riftbound são 1x1 (o Riftbound também tem duplas), então vêm depois
do módulo `torneio` (suíço 1x1, desempates, placar em games, top cut) do estudo de 2 jogadores.
Cada um acrescenta só o que é do jogo: líder (One Piece) ou lenda (Riftbound) com arte, regras
de lista e o `telaoFeed.ts`.

## 10. Recomendação, riscos e plano

**Recomendação:** opção B para o telão, com as bibliotecas da seção 7. Começar
pelo único ponto que ainda não sabemos se funciona, a **ponte** entre subdomínios (1 dia de
protótipo). Se ela falhar, a saída é a opção C (todos os apps no mesmo endereço), decidida antes
do merge dos PRs de domínio. Em seguida, as bibliotecas, porque o telão novo já nasce usando as duas.

**Riscos**

- **A ponte depende de o navegador não separar o armazenamento entre subdomínios do mesmo
  site.** Hoje é assim no Chrome e no Firefox, mas é regra do navegador. Mitigação: protótipo
  primeiro; a opção C como reserva.
- **Extrair as bibliotecas pode quebrar o pareador ou o Time Walk.** Mitigação: um PR por passo,
  os testes atuais e a conferência com Playwright nos dois apps.
- **Uma mudança numa biblioteca afeta todos os apps.** Mitigação: as regras da seção 7 (visual
  sem lógica, nada de jogo nem nada global, mudança compatível, vitrine conferida) e cada app
  preso na tag que usa até atualizar.
- **A central mexe no torneio inteiro.** Mitigação: só as ações e resultados que o pareador
  declara, validados e gravados pelas regras dele, com confirmação nas que não se desfazem e um
  só lugar gravando por vez.
- **Regressão no telão do Commander.** Mitigação: testes do `telaoFeed.ts` e conferência com
  Playwright em 1366×768 e 1920×1080.

**Plano**

| Etapa | O que entrega | Esforço |
|---|---|---|
| 0. Protótipo da ponte | Ponte entre `commander.` e `telao.` (ou nos endereços de hoje). **Feito em 2026-12-14: funcionou no Chromium** (`prototipos/ponte/`) | 1 dia |
| 1. Bibliotecas | `counter-components` (identidade, moldura do app, jogador, tabelas, imagem), `counter-libs` (`nuvem`, `evento`, `arte`), Time Walk como dependência; pareador e Time Walk usando as duas, **sem mudar nada por fora** | 7–9 dias |
| 2. Telão: contrato e app | Módulos `telao` nas duas bibliotecas, repositório `counter-telao`, `telaoFeed.ts` no pareador, timer por `endsAt` salvo, `/tela` e `/central`, cenas (rodada, classificação, inscritos, aviso, QR code, imagens), rotação e automático. O telão de 1 torneio continua igual | 5–6 dias |
| 3. Vários torneios | Ponte nos pareadores, escolha de até 3 torneios, barra de timers, colunas, paginação e vista por nome | 3–4 dias |
| 4. Central completa | Timers; parear, iniciar, desfazer, top cut, encerrar; lançar, corrigir e limpar resultados (com os lançamentos dos jogadores e as contestações); drop; tudo declarado pelo pareador no feed, com confirmação e mensagens de erro dele; um só lugar gravando | 5–7 dias |
| 5. Service worker | Telão e pareador abrindo sem internet | 1–2 dias |
| 6. Outro aparelho | Supabase compartilhado com schema por módulo, `telao.feeds` e telão remoto só de exibição (migrações precisam de aprovação para produção) | 2–3 dias |
| 7. Extensão leitora | Extensão com leitores por site que entregam o `TelaoFeed` à ponte: EventLink Mirror (etapa 2 da extensão), PlayRiftbound e, se o painel web mostrar os pareamentos, TCG+ Event Manager. Precisa do HTML real de cada tela; Riftbound registrado na Riot | 2–3 dias a base + 1–2 por leitor |
| 8. Módulo `torneio` (1x1) | Suíço 1x1, desempates (OMW%, GW%, OGW%), placar em games, top cut, duplas; com testes por cenário | 4–6 dias |
| 9. Pareadores One Piece e Riftbound | Um app por jogo sobre `torneio`, `counter-components` e `counter-libs`: líder/lenda com arte, regras de lista, `telaoFeed.ts`, subdomínio próprio | 2–3 dias cada |
| Depois | `magic` (com o 2º pareador de Magic), Pokémon (front end do TOM, estudo de 2 jogadores), vídeo (seção 11) | — |

Total das etapas 0 a 6: **24–32 dias**. As etapas 0 a 3 já entregam o telão com vários torneios;
4 a 6 podem vir depois. As etapas 7 a 9 (One Piece e Riftbound, decididas em 2026-12-19) somam
cerca de 13–21 dias e dependem da etapa 2 (o contrato do telão).

**Decidido (Lucas, 2026-12-14)**

- Vídeo no telão fica para depois (seção 11).
- Bibliotecas `counter-components` (visual) e `counter-libs` (funcional); o `Counter-Time-Walk`
  fica só com o timer.
- O app do telão num repositório próprio, `counter-telao`.
- Pacotes com o escopo `@countergamehouse/` (`@countergamehouse/components`,
  `@countergamehouse/libs`, `@countergamehouse/time-walk`).
- Endereço do telão: `telao.countergamehouse.com.br` (falta o CNAME na Cloudflare).
- A central tem os controles completos do torneio (parear, iniciar, lançar resultados etc.), além
  do timer e da TV (seção 5).
- (2026-12-19) One Piece e Riftbound entram no plano: pareadores próprios e leitura das
  ferramentas oficiais por extensão (seção 9, etapas 7 a 9). O que falta está nas issues do
  repositório do pareador.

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
- [Riot: Introducing the New PlayRiftbound.com (ferramenta oficial do Riftbound desde 14/09/2026)](https://playriftbound.com/en-us/news/announcements/introducing-the-new-playriftboundcom/)
- [Riot: política de desenvolvedores do Riftbound (registro obrigatório, aviso de não afiliação)](https://developer.riotgames.com/policies/riftbound)
- [Comunidade: API GraphQL interna da PlayRiftbound usada para buscar eventos](https://github.com/eric-maynard/riftfound/pull/4)
- [Bandai: Store Championships OP2026S2, tudo pelo TCG+](https://assets.carddass.com/onepiececg/bccard/en/pdf/news/2026/07/ENznPPUqmy4auxx6/BANDAI%20Organized%20Play%20Store%20Championships%20-Terms%20and%20Conditions-%20OP2026S2.pdf)
- [Bandai: Store Regionals (Bandai TCG Event Manager Web)](https://en.onepiece-cardgame.com/pdf/store_regionals_october.pdf)
- [One Piece: evento 2 contra 2 sem pareamento no TCG+](https://en.onepiece-cardgame.com/events/2025/store_2on2/)
