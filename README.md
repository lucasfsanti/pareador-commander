# Counter cEDH

Gerenciador de torneios de **cEDH** (Commander competitivo) da Counter Game House.
Usa o [Counter-Time-Walk](https://github.com/lucasfsanti/Counter-Time-Walk) como
timer das rodadas, com a mesma identidade visual.

## Funcionalidades

- **Inscrição** manual, por lista/CSV ou (experimental) a partir de um evento do
  **Wizards EventLink** → veja [docs/EVENTLINK.md](docs/EVENTLINK.md).
- **Suíço em mesas de 4** (completa com mesas de 3, sem byes; 5 jogadores = mesa de 5).
  O pareamento agrupa pontuações próximas e evita reencontros.
- **Ordem de assento equilibrada:** quem jogou mais vezes por último tem prioridade para começar.
- **Resultados por mesa:** vitória de um jogador ou empate entre os sobreviventes
  (quem foi eliminado antes leva derrota).
- **Pontuação configurável** (padrão: vitória 5, empate 1, derrota 0).
- **Desempates:** pontos → OW% (média do aproveitamento dos oponentes, piso de 25%)
  → vitórias → sorteio.
- **Top cut:** Top 4 (mesa final), Top 10 (seeds 1–2 direto na final + 2 semis
  3·6·7·10 / 4·5·8·9) ou Top 16 (4 semis + final). Empate no top cut: avança o melhor seed.
- **Drop** de jogadores, desfazer pareamento, reabrir torneio.
- **Timer do Time Walk** na tela da rodada, com picture-in-picture, sons e ajustes de tempo.
- **Telão** (`/torneio/:id/telao`) para projetor/TV: timer gigante + mesas. O timer fica
  **sincronizado entre janelas** (organizador controla numa janela, o telão acompanha).
- Exporta backup (JSON), lista de jogadores e classificação (CSV).
- Roda 100% no navegador (dados em `localStorage`), funciona offline depois de carregado.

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

Testes da lógica do torneio (pareamento, classificação, top cut, importadores):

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
    pods.ts        tamanhos de mesa, pareamento suíço, assentos
    standings.ts   pontuação e desempates
    topcut.ts      chaves de Top 4 / 10 / 16
    tournament.ts  operações (inscrever, avançar rodada, lançar resultado, drop…)
    importers.ts   CSV/lista e JSON do EventLink
    eventlinkSnippet.ts  script de console para ler inscritos do EventLink
  composables/   useTournaments (persistência), useRoundTimer (ponte com o Time Walk)
  components/    PodCard, StandingsTable, PlayerImportModal, TournamentSettingsForm
  pages/         lista de torneios, gestão do torneio, telão
layers/time-walk/  Counter-Time-Walk (submódulo)
docs/              estudo do EventLink e patch para o Time Walk
tests/             vitest
```
