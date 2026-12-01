# Pareador Commander

Gerenciador de torneios de **Commander** (casual ou cEDH) da Counter Game House.
Usa o [Counter-Time-Walk](https://github.com/lucasfsanti/Counter-Time-Walk) como
timer das rodadas, com a mesma identidade visual.

## Funcionalidades

- **Criação com regras configuráveis** (`/novo`):
  - **Pareamento:** suíço (agrupa por pontuação) ou aleatório; jogadores excedentes em
    **mesas de 3** ou com **bye**; ordem de assento **equilibrada** ou sorteada; evitar reencontros.
  - **Tempo:** duração da rodada, duração do top cut e turnos extras após o tempo (aviso no telão).
  - **Pontuação:** vitória/empate/derrota (modelos cEDH 5/1/0 e clássico 3/1/0) ou
    **por colocação** (ex.: 4/3/2/1); pontos do bye configuráveis.
  - **Top cut:** sem top cut, Top 4, Top 10 ou Top 16.
- **Página de inscrição** (`/torneio/:id/inscricao`): nome, e-mail e **lista do deck no formato
  MTG Arena**, com validação na hora (comandante(s), 100 cartas, singleton, básicos e exceções
  como Relentless Rats/Seven Dwarves). Edição, busca, visualização e download das listas.
- **Exportar para o EventLink:** gera o CSV de convidados aceito pelo EventLink na criação
  do evento (e-mail da Wizards Account ou nome na 1ª coluna). Veja [docs/EVENTLINK.md](docs/EVENTLINK.md).
- **Importar jogadores** por lista/CSV ou (experimental) a partir de um evento do EventLink.
- **Resultados por mesa:** vencedor, empate entre sobreviventes, ou ordem de colocação.
- **Desempates:** pontos → OW% (média do aproveitamento dos oponentes, piso de 25%)
  → vitórias/1º lugares → sorteio. Byes contam pontos, mas não entram no OW%.
- **Top cut:** Top 10 = seeds 1–2 direto na final + semis 3·6·7·10 / 4·5·8·9; Top 16 = 4 semis
  + final. Empate no top cut: avança o melhor seed.
- **Drop** de jogadores, desfazer pareamento, reabrir torneio.
- **Timer do Time Walk** na tela da rodada (picture-in-picture, sons, ajustes) e **telão**
  (`/torneio/:id/telao`) sincronizado com a janela do organizador.
- Exporta backup (JSON), jogadores e classificação (CSV). Dados ficam no navegador (`localStorage`);
  torneios salvos com o nome antigo do projeto (Counter cEDH) são migrados automaticamente.

## Integração com o Counter-Time-Walk

O Time Walk entra como **[Nuxt layer](https://nuxt.com/docs/getting-started/layers)**
via submódulo git em `layers/time-walk` (o Nuxt registra automaticamente tudo em `layers/`).
Assim o app usa diretamente o componente `<Timer>` e os composables
`useTimerList`, `useTimer`, `usePiP` e `useSound`, sem copiar código —
melhorias no Time Walk chegam aqui com `git submodule update --remote`.

`app/composables/useRoundTimer.ts` é a ponte: carrega a duração da rodada no
timer, dá nome a ele ("Rodada 2", "Final"...) e sincroniza o estado entre abas via
`BroadcastChannel`.

> **Patch recomendado no Time Walk:** hoje o botão “reiniciar” do Time Walk volta
> sempre para 50 min. O arquivo [`docs/time-walk-configurable-duration.patch`](docs/time-walk-configurable-duration.patch)
> adiciona duração por timer (`addTimer({ duration, name })`) de forma retrocompatível,
> com testes. Com ele aplicado no repositório do Time Walk, o reset volta para a
> duração da rodada (ex.: 80 min). Sem ele, tudo funciona, só o reset usa 50 min.

## Desenvolvimento

```bash
git clone --recurse-submodules <url-deste-repo>
```

```bash
npm install
```

```bash
npm run dev
```

Testes da lógica do torneio (pareamento, byes, pontuação, top cut, listas, importação/exportação).
`tests/pairing-scenario.spec.ts` é um teste por cenário: você informa participantes, mesas
jogadas e resultados (por nome) e confere o pareamento da rodada seguinte — copie o bloco
`cenario` para testar outro evento.

```bash
npm test
```

Build estático (GitHub Pages, Netlify, etc.):

```bash
npm run generate
```

Atualizar o Time Walk para a versão mais recente:

```bash
git submodule update --remote layers/time-walk
```

## Estrutura

```
app/
  domain/        regras do torneio, puras e testadas (sem Vue)
    settings.ts    regras configuráveis, padrões, modelos e migração
    pods.ts        tamanhos de mesa, byes, pareamento suíço/aleatório, assentos
    standings.ts   pontuação (V/E/D ou colocação) e desempates
    topcut.ts      chaves de Top 4 / 10 / 16
    tournament.ts  operações (inscrever, avançar rodada, lançar resultado, drop…)
    decklist.ts    leitura e validação de listas no formato MTG Arena
    exporters.ts   CSV de convidados do EventLink, listas em texto
    importers.ts   CSV/lista e JSON do EventLink
    eventlinkSnippet.ts  script de console para ler inscritos do EventLink
  composables/   useTournaments (persistência), useRoundTimer (ponte com o Time Walk)
  components/    PodCard, StandingsTable, TournamentSettingsForm, PlayerImportModal, EventLinkExportModal
  pages/         torneios, novo torneio, inscrição, gestão do torneio, telão
layers/time-walk/  Counter-Time-Walk (submódulo)
docs/              estudo do EventLink e patch para o Time Walk
tests/             vitest
```
