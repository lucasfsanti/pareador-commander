# Commander — pareador de torneios

Gerenciador de torneios de **Commander** (casual ou cEDH) da Counter Game House.
Usa o [Counter-Time-Walk](https://github.com/lucasfsanti/Counter-Time-Walk) como
timer das rodadas e a identidade visual das [Ligas da Counter](https://liga.boltshorts.com/)
(Roxo Magia com a estampa C, Amarelo Energia, Anton/Jost/Montserrat).

## Funcionalidades

- **Criação com regras configuráveis** (`/novo`):
  - **Pareamento:** suíço (agrupa por pontuação) ou aleatório; jogadores excedentes em
    **mesas de 3** ou com **bye**; ordem de assento **equilibrada** ou sorteada; evitar reencontros.
    No suíço, as regras das mesas valem acima de evitar reencontros: mesas de 4 sempre antes das de 3 e
    cada mesa com jogadores pelo menos tão bons quanto os da seguinte. Para evitar reencontro, um jogador
    só desce de mesa (**pair-down**) trocando de lugar com alguém de até N pontos a menos (configurável;
    automático = vitória + empate, ex.: 6 no 5/1/0); acima disso, repete o oponente. Quem desce é,
    primeiro, dos grupos de menos pontos e, dentro do grupo, o pior por desempate.
  - **Playoffs** (exatamente 8 jogadores): rodada 1 com duas mesas de 4, sorteadas (o organizador pode montar
    as mesas à mão, tocando em ⇄ em dois jogadores para trocá-los de lugar antes do resultado da mesa); o
    vencedor de cada mesa vai para a final. Rodada 2: os 6 que não venceram jogam duas mesas de 3, sorteadas com
    o mínimo de reencontros; o vencedor de cada mesa também vai para a final. **Finais:** a mesa **Final**, com os
    4 classificados, vale o título; a mesa de **Consolação**, com os outros 4, vale um prêmio extra. Em empate,
    avança quem está melhor na classificação (pontos → OW% → vitórias → sorteio). As inscrições fecham na
    rodada 1. Na classificação final: campeão, os outros finalistas, o vencedor da consolação (5º) e os demais.
    **Os 8 jogadores são inscritos pelo organizador na criação do torneio** (`/novo`): cada vaga tem um seletor
    que busca os jogadores cadastrados no site pelo nome ou pelo e-mail e escolhe um (`PlayerPicker`; a inscrição
    já nasce ligada à conta pelo `playerId`, e o mesmo jogador não entra duas vezes). Sem conexão, o seletor deixa
    usar o nome digitado, sem cadastro; sem o site configurado, são campos de nome e e-mail. Jogador sem conta:
    "Não achou? Criar login" cria o login dele com a senha temporária, que o organizador passa ao jogador; no
    primeiro acesso o site pede a troca da senha (Edge Function `criar-login`, veja docs/SUPABASE.md). Dá para criar com
    menos de 8 e completar na tela de Inscrições até sortear a rodada 1 (o 9º não entra; a rodada 1 espera os 8). Pela página do evento,
    só eles mandam ou trocam a própria lista (entrando com a própria conta), até a rodada 1 ser pareada; quem não está entre os 8 não se inscreve. **As listas ficam secretas
    para todos até o fim, inclusive para o organizador**: a página de organizador mostra só "Enviada" ou "Sem
    lista", sem a lista nem o link, e a edição da inscrição não mexe nelas (`listsHiddenFromOrganizer`). O dado
    continua no navegador do organizador e no backup, porque é ele quem publica as listas no fim.
  - **Tempo:** duração da rodada e duração do top cut (ou das finais, no Playoffs). Em **Sem limite de tempo**, o
    organizador escolhe o torneio todo, todo o top cut (com semifinais) ou só algumas etapas: rodadas, semifinais (Top 10 e Top 16) e final. Nessas
    etapas o timer começa em 00:00 e conta para cima, sem acabar (modo crescente do Time Walk, `roundTimeLimit`
    indefinido), e o telão mostra "sem limite de tempo". Fica em `settings.untimedStages` (opcional): sem ele, tudo
    tem tempo, e no Playoffs tudo é sem limite (padrão do formato). Dá para mudar nas Regras com o torneio em
    andamento: com a rodada já iniciada, o timer guarda o tempo jogado (sem limite, continua contando a partir
    dele; com tempo, mostra o que falta).
  - **Pontuação:** vitória/empate/derrota (modelos cEDH 5/1/0 e clássico 3/1/0) ou
    **por colocação** (ex.: 4/3/2/1); pontos do bye configuráveis.
  - **Top cut:** sem top cut, Top 4, Top 10 ou Top 16.
  - **Tags:** livres, até 8 por torneio. As tags padrão (Bracket 1 a 5, Tribal, 500, cEDH, Liga Mensal,
    Playoffs) ficam no banco, não no app. Filtram a lista de torneios (inicial e `/eventos`) e separam as
    estatísticas de jogadores e comandantes, as páginas de jogador e de comandante (resultados, listas,
    retrospecto). O filtro é um botão **Tags** que abre um menu para escolher uma ou mais tags e se o
    torneio precisa ter **qualquer uma** delas ou **todas**; fora do menu aparecem só as escolhidas. Ele
    fica no endereço (`?tag=cEDH&tag=Liga%20Mensal&modo=todas`) e acompanha os links. Maiúsculas e acentos
    não contam ("cedh" e "cEDH" são a mesma tag). Uma tag já usada não some quando seus torneios são
    excluídos: continua no seletor e nos filtros (catálogo no navegador e, com o histórico online, no
    banco). O seletor carrega as tags sob demanda, 25 por vez: a primeira página ao abrir o formulário,
    as demais conforme se rola a lista (e busca no banco ao digitar).
- **Página de inscrição** (`/torneio/:id/inscricao`): o jogador, a **lista do deck no formato
  MTG Arena** ou em texto simples (exportações do Moxfield, Archidekt, LigaMagic…), com validação na hora.
  Com o site ligado, o jogador é escolhido no **mesmo seletor do Playoffs** (`PlayerPicker`), em qualquer
  formato: busca os jogadores cadastrados pelo nome ou pelo e-mail (quem já está inscrito não aparece), e
  "Não achou? Criar login" cria o login com a senha temporária ali mesmo. A inscrição nasce ligada à conta
  (`playerId`) e o e-mail vem do cadastro. Sem conexão, o seletor aceita o nome digitado, sem cadastro. Ao
  **editar** uma inscrição, nome e e-mail voltam a ser campos comuns; sem o Supabase configurado, também.
  Só são aceitas listas com **exatamente 100 cartas** contando o(s) comandante(s) (partner e Background
  incluídos), **101 com companion**, ou o campo em branco (só o comandante, ou nada). Os **nomes das
  cartas** são conferidos no Scryfall, **em português ou inglês** (`domain/cardNames.ts`): cada carta não
  encontrada fica marcada na própria linha do campo da lista (como as linhas fora do formato), aparece
  com o número da linha embaixo e impede a inscrição; sem internet, a lista fica só com um aviso. A quantidade de cada carta
  (singleton) não é conferida. Comandante não identificado é só aviso; um comandante com o nome em
  português é gravado com o nome oficial em inglês. Além do formato MTG Arena, a validação entende as outras exportações comuns: seções como `Commanders`,
  `Mainboard`, `Maybeboard`, `Tokens`, `Commander (1)` ou `//Main`; marcas no fim da linha (`*F*`,
  `*CMDR*`, as categorias `[…]` do Archidekt, em que `{noDeck}` não conta); e o formato MTGO, com o
  comandante no Sideboard. Edição, busca, visualização e download das listas.
  Opcional, o **link do deck** no site onde ele está (Moxfield, Archidekt, LigaMagic…) aparece
  na janela da lista, para ver o deck com as cartas; como a lista, só fica público com o torneio encerrado.
  Com o link de um deck do **Moxfield** ou do **Archidekt**, **Importar lista** preenche a lista, pelas Edge
  Functions `importar-moxfield` e `importar-archidekt` do Supabase (`supabase/functions/`; veja
  [docs/SUPABASE.md](docs/SUPABASE.md#importar-a-lista-pelo-link)). Com o link da LigaMagic, que recusa buscas
  automáticas, o campo explica como exportar a lista. O botão **Colar** do campo da lista põe ali o que está
  na área de transferência; se for um link, ele vai para o campo do link e a lista é importada.
- **Comandante e lista obrigatórios** (opcional, em Regras → Inscrição → "O que é obrigatório"): **Livre**
  (padrão, nada obrigatório), **Comandante** ou **Lista** (a lista do deck e o comandante). A página do evento
  marca os campos obrigatórios com asterisco (e a explicação embaixo), diz o que é obrigatório e só deixa se inscrever com o que falta preenchido (a lista conta com o texto ou só
  com o link; o comandante, escolhido ou lido da lista), e o banco confere o mesmo (`register_for_tournament`).
  A tela de inscrição do organizador também pede (no Playoffs, só o comandante, porque a lista vem do
  jogador). Ao parear a rodada 1, o app lista quem ainda não cumpre e pede confirmação (`app/domain/requirements.ts`).
- **Comandante só do Scryfall**: sem lista, o comandante é escolhido num seletor que busca no
  Scryfall enquanto se digita (até 2, para partner/Background). Na hora de salvar, os comandantes —
  escolhidos ou lidos da lista — são conferidos no Scryfall (`!"nome" is:commander`) e gravados com o
  nome oficial e em ordem fixa, para as estatísticas contarem cada comandante uma vez só.
- **Exportar para o EventLink:** gera o CSV de convidados aceito pelo EventLink na criação
  do evento (e-mail da Wizards Account ou nome na 1ª coluna). Veja [docs/EVENTLINK.md](docs/EVENTLINK.md).
- **Importar jogadores** por lista/CSV ou (experimental) a partir de um evento do EventLink.
- **Resultados por mesa:** vencedor, empate entre sobreviventes, ou ordem de colocação.
- **Pontos nas mesas:** cada jogador aparece com os pontos que tinha antes da rodada (só do suíço), junto ao nome,
  na rodada atual, no histórico, na página pública e no telão. Somem na 1ª rodada; no top cut valem os do suíço inteiro.
- **Desempates:** pontos → OW% (média do aproveitamento dos oponentes, piso de 25%)
  → vitórias/1º lugares → sorteio. Byes contam pontos, mas não entram no OW%.
- **Top cut:** Top 10 = seeds 1–2 direto na final + semis 3·6·7·10 / 4·5·8·9; Top 16 = 4 semis
  + final. Empate no top cut: avança o melhor seed.
- **Classificação final** (torneio encerrado): pontos e V-E-D somam o top cut (semifinais e final; na pontuação
  por colocação, a vitória no top cut vale os pontos de 1º lugar). Ordem: campeão em 1º; depois quem jogou a
  final, depois quem jogou o top cut e por fim os demais; em cada grupo, pontos → OW% (só do suíço) →
  vitórias/1º lugares → sorteio da inscrição. A tabela mostra OW%, V-E-D e pontos.
  Vale para as páginas do torneio, a imagem compartilhada, o CSV (com a coluna `posicao_suico`) e o histórico
  online (páginas de jogador e de comandante).
- **Drop** de jogadores, desfazer pareamento, reabrir torneio.
- **Compartilhar resultado** (torneio encerrado, só na página do organizador): gera uma imagem
  PNG da classificação final, com o campeão, os finalistas, a linha do top cut e as artes dos comandantes,
  desenhada no canvas na identidade da Liga (uma coluna até 20 jogadores, duas acima disso). No celular abre a
  folha de compartilhamento (WhatsApp) com uma legenda e o link; no computador, copia ou baixa a imagem.
  Em torneio sem top cut, a janela da imagem na página de organizador tem o campo **Premiados**: quantos
  jogadores premiam, marcados com a linha "Top N" (lembrado por torneio neste navegador).
- **Arte do comandante atrás do nome** do jogador (mesas, classificação, telão, inscrição):
  arte do Scryfall (*art crop*) com degradê de transparência — 0% no início, 18% onde o nome
  termina e 100% na borda direita —, borda de baixo nas cores da identidade do comandante e
  partners/backgrounds divididos no meio. O recorte procura o **rosto** do personagem (detector
  SSD MobileNet v1 via `@vladmandic/face-api`, rodando no navegador; modelo em `public/models`);
  sem rosto, usa o recorte inteligente (`smartcrop`). O organizador pode **arrastar o foco** na
  inscrição; o ajuste vale para todas as telas e vai junto no backup. Dados e focos ficam em cache
  no navegador; sem internet, os nomes aparecem sem arte.
- **Timer do Time Walk** na tela da rodada (sons, ajustes) e **telão** (`/torneio/:id/telao`)
  sincronizado com a janela do organizador. Com a janela do telão diminuída (até 860 px de
  largura ou 560 px de altura), ela mostra só o timer — útil num canto da tela do organizador.
  Com o torneio encerrado, o telão troca o timer e as mesas pela **classificação final** (pontos, V-E-D,
  OW%, artes dos comandantes, linha do top cut ou dos premiados), dividindo a altura da tela entre as linhas:
  até 10 jogadores, uma coluna com o campeão em destaque ao lado; acima disso, duas colunas (1º–16º e
  17º–32º com 32 jogadores). `?colunas=1` ou `?colunas=2` no endereço força um dos dois. A faixa amarela
  anuncia o campeão.
- **Eventos online** (opcional, [Supabase](docs/SUPABASE.md)):
  - **contas de jogador** (`/conta`): nome e e-mail vêm do cadastro, não da inscrição de cada torneio;
    **jogador esqueceu a senha**: o organizador clica em **Redefinir senha** na página do jogador ou em
    **Minha conta → Senha de jogador** (busca qualquer jogador cadastrado), confirma na janela e recebe a
    senha temporária para passar a ele; no próximo acesso o site pede a troca (Edge Function
    `redefinir-senha`, secret `SENHA_REDEFINIDA`; contas de organizador ficam de fora; veja docs/SUPABASE.md);
  - **inscrição pelo celular** na página pública do evento (`/eventos/:id`), com a lista validada na hora;
    o app do organizador recebe as inscrições sozinho. O jogador pode **reaproveitar uma lista que já
    inscreveu**, escolhida num menu que mostra o comandante e o nome e a data do último torneio em que
    ela foi inscrita; a lista escolhida aparece no campo da lista para conferir ou editar
    (a mesma lista exportada de novo, com outras coleções ou outra ordem, conta como uma só);
    **nas páginas públicas o organizador vê e pode o mesmo que qualquer jogador** (inscrever só a si
    mesmo, lançar só a própria mesa, ver só a própria lista antes do fim), com um botão **Gerenciar** a
    mais, que leva à página de organizador (em Eventos, a engrenagem de cada cartão). Na tela de inscrição do
    torneio, o botão **Inscrever-me** faz o mesmo: preenche o nome e o e-mail do cadastro do organizador e
    liga a inscrição à conta dele (sem precisar de internet na hora);
  - **acompanhamento ao vivo**: a mesma página mostra a mesa e o assento do jogador, a classificação e
    as rodadas, e se atualiza na hora quando o organizador salva, alguém se inscreve ou lança um resultado
    (aviso do banco pelo Realtime; sem ele, a cada 10 s); **listas só ficam públicas com o torneio encerrado** (antes disso, só o próprio jogador vê
    a dele, na página de jogador). **Comandantes ficam secretos até o sorteio da 1ª rodada**: antes disso, cada
    um vê só o próprio, inclusive o organizador (na página pública, na de jogador, nas telas de organizador e no
    telão). Como a lista revela o comandante, nesse período o organizador também não abre as listas dos outros
    nem as baixa, e ao editar a inscrição de outro jogador o formulário não mostra o comandante, a lista nem o
    link (eles ficam como estão). Para saber quem já cadastrou, as telas de organizador mostram à direita do nome
    as etiquetas **Comandante** e **Lista** (marcada quando existe, apagada quando falta), sem o conteúdo, e o
    topo da inscrição conta quantos estão com comandante (`SecretEntryTags.vue`). O dado continua no navegador do organizador, que publica os comandantes no
    sorteio (`app/domain/secrecy.ts`; no banco, migração `20261221000000_comandantes_secretos.sql`). No celular o topo fica enxuto (só o nome do torneio e os botões, em
    ícone) para o card "Sua mesa" caber inteiro na tela, com as abas logo abaixo;
  - **cabeçalho**: dois botões separados, **Salvar online** (só organizadores: mostra o envio ao histórico
    online e envia na hora o que estiver pendente) e a **conta** (nome do usuário ou *Entrar*, abre o menu
    do usuário em `/conta`). No celular, só os ícones;
  - **jogadores lançam o resultado da mesa**: no card "Sua mesa", o jogador logado lança o resultado
    (vencedor, empate ou, na pontuação por colocação, a ordem da mesa) da rodada em andamento. Enquanto
    ninguém lançou, o card já abre no lançamento; depois, mostra o resultado lançado com **Confirmar** e
    **Lançar outro resultado**, e cada um pode desfazer o seu. **Sem contestação, vale sozinho**: o app do
    organizador recebe os lançamentos na hora (sem o aviso ao vivo, em até 10 s), aplica na mesa ("Lançado pelos jogadores") e avisa.
    **Lançar um resultado diferente é contestar**, até o fim da rodada: a mesa volta a ficar sem
    resultado e o organizador vê as versões, escolhe uma ou lança outra. Depois que o organizador lança a
    mesa, os lançamentos não mudam mais nada. Sem internet, o organizador lança como sempre
    (`applyPlayerReports` em `domain/resultReports.ts`, `report_result` no banco);
  - **histórico**: com um organizador logado, os torneios — jogadores, listas, mesas e resultados — são
    enviados ao banco (local-first: sem internet, envia quando a conexão voltar); páginas de eventos
    (`/eventos`: abertos, ao vivo, encerrados, jogadores, comandantes) e de cada **jogador** (`/jogador/:id`).
    As tabelas de Jogadores e Comandantes ordenam por qualquer coluna ao clicar no cabeçalho (números do maior
    para o menor e nomes de A a Z no primeiro clique; o seguinte inverte; empates pelo nome; quem não jogou
    fica no fim do aproveitamento). Em vitórias e aproveitamento, o empate vai para quem jogou mais mesas,
    nos dois sentidos; o V-E-D desempata por mais empates e depois menos derrotas. Abrem pelo aproveitamento
    (win rate), do maior para o menor. Na página de cada comandante, "Contra cada comandante" (ex.: win rate do menor para o maior mostra os piores confrontos) e
    Jogadores também ordenam pelo cabeçalho. A classificação dos torneios não: ali a ordem é a regra do torneio.
    E-mails ficam visíveis só para organizadores.
- Exporta backup (JSON), jogadores e classificação (CSV). Dados ficam no navegador (`localStorage`);
  torneios salvos com o nome antigo do projeto (Counter cEDH) são migrados automaticamente.
- **Exportar para a Liga** (torneio encerrado; só organizadores, no topo da página do evento e do torneio, junto do compartilhar resultado): copia a classificação final no mesmo JSON da
  extensão Counter Liga (`{ source, event, players: [{ name, w, d, l, pts, rank }] }`); na
  [liga](https://liga.boltshorts.com/), *Lançar resultados → Colar resultados*. V/E/D somam o top cut, bye
  conta como vitória e, na pontuação por colocação, só o 1º lugar é vitória. Sai como `source: "emp"`, porque a
  liga só aceita `emp` e `eventlink`; o id do evento é o do torneio, para a liga avisar se ele já foi lançado. Se o
  navegador não deixar copiar, baixa o mesmo JSON num arquivo.
- **Aviso de novidades para organizadores:** a janela *Novidades do Pareador* abre sozinha para o
  organizador (ou para quem usa o app sem histórico online) sempre que o site é aberto e há avisos que ele
  ainda não marcou como lidos: os novos aparecem junto dos antigos não lidos. Cada aviso tem **Marcar como
  lido**, e o rodapé da janela tem **Marcar todos como lidos** e **Ver depois** (volta na próxima vez). O
  controle é por conta: o que um organizador marca continua aparecendo para os outros, e vale em qualquer
  computador (tabela `news_reads`, com cópia no navegador para funcionar sem internet; sem a migração, fica
  só no navegador). Jogadores e o telão não veem. O link **Novidades** no rodapé do site reabre a janela com
  os lidos e os não lidos. Os avisos ficam em `app/domain/novidades.ts`, do mais recente para o mais antigo,
  com id `AAAA-MM-DD` (sufixo `-b` para um segundo no mesmo dia); publicar sem aviso novo não abre nada.

## Integração com o Counter-Time-Walk

O Time Walk entra como **[Nuxt layer](https://nuxt.com/docs/getting-started/layers)**
pelo npm (`@countergamehouse/time-walk` no `package.json`, apontando para o GitHub, e `extends` no
`nuxt.config.ts`). Assim o app usa diretamente o componente `<Timer>` e os composables
`useTimerList`, `useTimer` e `useSound`, sem copiar código. Ícone novo no Time Walk precisa entrar na
lista `icon.clientBundle.icons` do `nuxt.config.ts` de lá, porque o pareador não procura ícones dentro
do `node_modules`.

`app/composables/useRoundTimer.ts` é a ponte: carrega a duração da rodada no
timer, dá nome a ele ("Rodada 2", "Final"...) e liga o `useTimerSync` do Time Walk com a chave
`pareador-commander:round-timer:v1`. O timer conta pelo horário de término, fica salvo no
navegador e aparece igual em todas as abas e janelas (organizador e telão), inclusive depois de
recarregar a página; o telão não atrasa quando fica em segundo plano. Mexa no timer pelos
controles do `useTimer` (`startTimer`, `stopTimer`, `currentTime`), não direto na lista.

O timer da rodada tem a duração configurada no torneio (`duration` do Time Walk), então o
botão/atalho de reiniciar volta para o tempo da rodada (ex.: 60 min), ou do top cut. Em etapa sem limite,
volta para 00:00.

## Bibliotecas comuns (`@countergamehouse/components` e `@countergamehouse/libs`)

Fontes, cores, tema dos componentes do Nuxt UI, fundo da página, classes `cg-*` e imagens da
marca vêm do layer **`@countergamehouse/components`**, comum a todos os apps da Counter
(pareadores, timer e telão). O app entra com `extends: ['@countergamehouse/components']` e importa
as imagens pelo caminho do pacote (`@countergamehouse/components/app/assets/img/brand/icone-c.png`).

O pacote vem do repositório [counter-components](https://github.com/lucasfsanti/counter-components)
como dependência do npm apontando para o GitHub (`package.json`). Detalhes no README de lá.

Ele também traz os componentes comuns, com o prefixo `Cg`: o cabeçalho e o rodapé (`CgAppHeader`,
`CgAppFooter`, usados no `app.vue`), o letreiro (`CgTicker`), a paginação (`CgPager`), o botão Colar
(`CgPasteButton`), as tags (`CgTags`), o nome com arte (`CgPlayerName`) e a tabela de classificação
(`CgStandingsTable`). O que é do Commander fica aqui, por cima deles: `PlayerName.vue` busca as artes
no Scryfall e pinta a faixa com as cores da identidade, e `StandingsTable.vue` define as colunas (OW%,
V-E-D, pontos) e as tags de campeão, final, bye e drop.

Também vêm de lá a classificação final do telão (`CgTvStandings` e `CgTvChampion`, montados em
`TvFinalStandings.vue`), o filtro de tags (`CgTagFilter`), a janela de novidades (`CgNoticesModal`, aberta
por `NovidadesModal.vue`), o ajuste do foco das artes (`CgArtFocusEditor`, em `ArtFocusEditor.vue`) e a
janela de compartilhar imagem (`CgShareImageModal`). O desenho da imagem de resultado continua aqui
(`utils/resultImageCanvas.ts`), porque é do Commander.

A parte funcional que serve para qualquer jogo vem do layer **`@countergamehouse/libs`**, do
repositório [counter-libs](https://github.com/lucasfsanti/counter-libs): cliente do Supabase e canal ao
vivo, fila de envio ao histórico online (o que falta enviar, exclusões pendentes, nova tentativa), login
e conta, inscrição online (regra de aplicar as inscrições), leitura de lista de jogadores em CSV, junção e
ordem da lista de Eventos, paginação, tags e filtro por tags, sorteio, regras dos avisos de novidades e o foco da arte pelo
rosto. Os testes dele ficam lá. O `useCloudSync` junta a fila e o login com o que é do Commander (o que
se envia, inscrições online, resultados dos jogadores, busca ao vivo).

Para usar uma versão nova de uma biblioteca, rode `npm install "@countergamehouse/<nome>@git+https://github.com/lucasfsanti/<repo>.git#<tag>"`
(só trocar o texto do `package.json` não atualiza o `package-lock.json`). Para testar uma mudança antes, aponte para a branch
(`#claude/minha-branch`) ou use `npm link`.

## Desenvolvimento

```bash
git clone <url-deste-repo>
```

```bash
npm install
```

```bash
npm run dev
```

Para usar o histórico online, copie `.env.example` para `.env` e preencha com os dados do projeto
Supabase — o passo a passo (migração, organizadores, GitHub Pages) está em [docs/SUPABASE.md](docs/SUPABASE.md).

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

Atualizar o Time Walk ou uma das bibliotecas: troque a tag (ou o commit) depois do `#` no
`package.json` e rode:

```bash
npm install
```

## Versões

A cada merge na `main`, o CI (`.github/workflows/deploy.yml`) publica o site e, se der certo, cria a tag `vX.Y.Z`
e a release do GitHub, com as notas dos PRs: é o histórico do que foi ao ar. O rodapé mostra essa mesma versão
(`APP_VERSION` no build). A versão é a do `package.json` quando ela for maior que a última tag; senão, a última
tag com o último número + 1 (ex.: `v0.1.0` → `v0.1.1`). Para marcar uma versão com novidade (número do meio),
troque a `version` do `package.json` no próprio PR.

## Estrutura

```
app/
  domain/        regras do torneio, puras e testadas (sem Vue)
    settings.ts    regras configuráveis, padrões, modelos e migração
    pods.ts        tamanhos de mesa, byes, pareamento suíço/aleatório, assentos
    standings.ts   pontuação (V/E/D ou colocação) e desempates
    topcut.ts      chaves de Top 4 / 10 / 16
    playoffs.ts    formato Playoffs (8 jogadores: rodadas 1 e 2, Final e Consolação) e troca de jogadores de mesa
    playerSearch.ts busca de jogadores cadastrados (termo do ilike, junta e ordena os resultados)
    tournament.ts  operações (inscrever, avançar rodada, lançar resultado, drop…)
    decklist.ts    leitura e validação de listas no formato MTG Arena
    deckHistory.ts listas já usadas pelo jogador (agrupa a mesma lista; último torneio em que foi inscrita)
    exporters.ts   CSV de convidados do EventLink, listas em texto, resultado para a Liga
    importers.ts   CSV/lista e JSON do EventLink
    eventlinkSnippet.ts  script de console para ler inscritos do EventLink
    commanders.ts  parceiros, cores da identidade, foco por rosto e posição da arte no nome
    cloud.ts       torneio → linhas do Supabase (sem e-mails, e sem listas antes do fim) e impressão digital
    registrations.ts  inscrições online aplicadas ao torneio local
    resultReports.ts  resultados lançados pelos jogadores: quais valem para a mesa, versões e quem concordou
    tableSort.ts   ordenação das tabelas pelo cabeçalho; statsSort.ts: colunas de cada tabela
  composables/   useTournaments (persistência local), useCloudSync (envio ao Supabase, contas, inscrições online),
                 useRoundTimer (ponte com o Time Walk),
                 useCommanderArt (Scryfall, detecção de rosto, smartcrop e cache)
  components/    PlayerName (nome com a arte), PodCard, MyTableReport (jogador lança o resultado), StandingsTable, TickerBar, ArtFocusEditor,
                 TournamentSettingsForm, PlayerImportModal, EventLinkExportModal
  assets/css/    só o que é do pareador (a identidade vem de @countergamehouse/components)
  pages/         organizador: torneios, novo torneio, inscrição, gestão do torneio, telão
                 público: eventos (lista e página do evento), jogador, conta
supabase/          migrações do banco (tabelas, regras de acesso, contas, inscrições, save_tournament)
  functions/       Edge Functions: importar-moxfield, importar-archidekt, criar-login, redefinir-senha; _shared/importar-deck.ts (genérica), _shared/criar-login.ts, _shared/redefinir-senha.ts
docs/              estudo do EventLink, configuração do Supabase
tests/             vitest
```
