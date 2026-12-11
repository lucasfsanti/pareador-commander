# Estudo: versão para formatos de 2 jogadores (Magic e Pokémon)

Duas perguntas:

1. Dá para fazer uma versão do Pareador para **partidas de 2 jogadores** (Magic 1x1 e
   Pokémon TCG)? **Sim.** Cerca de metade do app não depende do formato. A outra metade
   (pareamento, pontuação, top cut, resultado, listas, arte) precisa de uma versão para 1x1.
2. Dá para **integrar com a plataforma oficial** de cada jogo, com o app servindo só como
   front end? **Pokémon: sim, só lendo arquivos, sem mexer no TOM. Magic: só por um
   caminho não oficial**, porque o EventLink não tem API pública. A ressalva é a mesma do
   [estudo do EventLink](EVENTLINK.md).

| | Magic (EventLink) | Pokémon (TOM) |
|---|---|---|
| Plataforma oficial obrigatória | EventLink, para eventos do WPN | TOM, para League Challenge/Cup e Premier |
| API pública | Não existe | Não existe |
| Como ler os dados | API GraphQL interna, com a sessão do organizador (**não oficial**) | Arquivos que o próprio TOM grava no computador (**sem API, sem login**) |
| Risco de termos de uso | Médio: uso automatizado de serviço da Wizards | Baixo: só lê arquivos locais, e todo o torneio continua rodando no TOM |
| Estabilidade | Baixa: o schema interno muda sem aviso | Média: o formato do arquivo é estável, mas não tem documentação oficial |
| Telão / acompanhamento que já existem | Mirror do EventLink e app Companion | Só os relatórios impressos do TOM |
| Viabilidade como front end | **Possível, mas experimental** | **Boa** |

## 1. O que o código atual já reaproveita

O app foi escrito para mesas de Commander (3–5 jogadores). Medi as dependências do formato
procurando "commander", "comandante", "mesa" e "pod" em `app/`:

**Não dependem do formato (reaproveitam como estão ou quase):**

- Timer do Time Walk e telão sincronizado (`useRoundTimer`, `telao.vue`);
- contas de jogador, inscrição online e acompanhamento ao vivo (Supabase, `useCloudSync`,
  `registrations.ts`);
- histórico local-first, tags e filtros, `TickerBar`, paginação, backup JSON;
- identidade visual, imagem de resultado (`resultImageCanvas.ts`), que só muda o conteúdo;
- importação de jogadores por CSV e exportação de convidados para o EventLink (Magic).

**Precisam de versão para 1x1:**

| Hoje (Commander) | Magic 1x1 | Pokémon TCG |
|---|---|---|
| `pods.ts`: mesas de 4/3, pair-down entre mesas | Suíço clássico em pares, bye para o jogador ímpar, sem reencontros | Igual ao Magic, mas **separado por divisão** (Júnior, Sênior, Máster) |
| `standings.ts`: V/E/D ou colocação, OW% com piso 25% | 3/1/0, desempates do MTR: OMW% (piso 33%), GW%, OGW%. **Exige o placar em games** (2-1, 2-0…) | 3/1/0, desempates: OW% (piso 25%) e OOW% |
| `topcut.ts`: Top 4/10/16 em mesas | Chave eliminatória (Top 8: 1x8, 4x5…) | Chave eliminatória, com o tamanho do corte decidido pelo número de jogadores |
| `PodCard`: vencedor / empate / colocação | Placar em games, empate intencional, derrota dupla | Vitória / empate / derrota dupla, em melhor de 1 ou de 3 |
| `decklist.ts`: 100 cartas singleton | 60+ no main, até 15 no sideboard, até 4 cópias, legalidade do formato pelo Scryfall | 60 cartas, até 4 cópias (energia básica livre), um ACE SPEC, uma Radiant. Lista no formato do PTCG Live |
| Comandante e arte do comandante | **Arquétipo** do deck e uma carta-símbolo escolhida (arte pelo Scryfall) | **Arquétipo** e o Pokémon principal (arte de uma API de cartas Pokémon) |
| Páginas `/comandante/:nome` e `commanderStats.ts` | `/arquetipo/:nome` | Igual ao Magic |
| Tempo extra do timer | 5 turnos depois do fim do tempo | 3 turnos depois do fim do tempo |

**Como organizar o código.** O Time Walk já entra como Nuxt layer. O mesmo caminho funciona
aqui:

```
layers/core/       UI, timer, telão, nuvem, contas, tags, histórico (sai deste repositório)
layers/commander/  o que existe hoje: pods, colocação, comandante
layers/duel/       suíço 1x1, desempates do MTR/Play!, chave eliminatória, placar em games
apps/commander     = core + commander     (o app atual, sem mudar endereço)
apps/magic         = core + duel + regras do Magic
apps/pokemon       = core + duel + regras do Pokémon (divisões, listas PTCG)
```

Outra opção é um app só, com o "jogo" escolhido em `/novo`. É mais simples de publicar, mas
espalha `if (jogo === …)` pelas telas e mistura as estatísticas. Recomendo layers separadas.
Cada jogo pode ter a própria marca (ex.: Liga Pokémon da Counter), e o Commander não corre
risco de regressão.

**Banco (Supabase):** as tabelas `matches` e `match_seats` já servem para 2 jogadores. Faltam
`game` no torneio, o placar em games em `match_seats`, a divisão do jogador (Pokémon) e
`archetype` no lugar de `commander` (com uma visão de compatibilidade para o app atual).

## 2. Pokémon: front end do TOM

### O que é obrigatório

- League Challenges e League Cups sancionados **precisam ser rodados inteiros no TOM**. O
  Play! Pokémon diz que o evento pode ser invalidado se isso não acontecer, e não aceita
  relatório manual para esses eventos.
- No fim, o organizador envia o **TDF** (Tournament Data File) gerado pelo TOM no portal
  Play! Tools, em até 7 dias.

Isso descarta o app parear os eventos sancionados. Ele só pode **mostrar** o que o TOM faz.

### Como ler os dados sem API

O TOM é um programa de computador (Windows/macOS) e grava tudo em arquivos locais:

- o **`.tdf`**, salvo antes do torneio começar e depois **salvo automaticamente** de tempos em
  tempos. É um XML com jogadores, divisões, rodadas, partidas e resultados;
- **relatórios HTML** em `TOM/data/reports`: `…pairings.html`, `…standings.html` e
  `…roster.html`, refeitos a cada pareamento ou classificação.

O navegador consegue acompanhar esses arquivos com a **File System Access API**
(`showOpenFilePicker` / `showDirectoryPicker`). O organizador escolhe o arquivo uma vez, e o
app relê quando `lastModified` muda. O
[pkmn-tournament-overlay-tool](https://github.com/FomTarro/pkmn-tournament-overlay-tool), um
overlay de transmissão feito pela comunidade, faz exatamente isso. Conferi o código: ele lê os
três relatórios HTML com `showOpenFilePicker` e relê o arquivo num `setInterval` quando ele
muda. O [Slowpo.ke](https://bushdrum.com/bsky/slowpo-ke.bsky.social) faz o mesmo com o `.tdf`
enviado manualmente, para publicar o torneio online.

Fluxo proposto:

1. O organizador roda o torneio no TOM, como hoje (pareia, lança resultados, corta, envia o
   TDF).
2. No mesmo computador, abre o Pareador Pokémon no Chrome/Edge, em **Acompanhar TOM**, e
   escolhe o `.tdf` (ou a pasta `reports`).
3. A cada salvamento do TOM, o app atualiza a rodada, as mesas, os resultados e a
   classificação, e mostra tudo no **telão** com o timer do Time Walk. O timer fica no app,
   porque o TOM não grava o relógio da rodada.
4. Com a nuvem ligada, envia ao Supabase para a **página pública do evento**: o jogador vê a
   própria mesa no celular. Hoje isso não existe no circuito de loja, onde os pareamentos são
   impressos e colados na parede.
5. No fim, a imagem de resultado e o histórico de jogadores e arquétipos.

O app **nunca escreve** no `.tdf` nem na pasta do TOM. A ressalva do Play! Pokémon é sobre
rodar o torneio fora do TOM, e isso continua sem acontecer.

**Arquétipo e listas:** o TDF não tem as listas. A inscrição online do app (com a lista em
texto do PTCG Live) continua útil e é ligada ao jogador do TOM pelo **Player ID do Play!
Pokémon**. Por isso, a inscrição precisa pedir esse ID.

### Limites e cuidados

- **Só funciona em Chrome/Edge no computador.** A File System Access API não existe no
  Safari nem no Firefox. O telão e a página pública funcionam em qualquer navegador, porque
  só o computador do TOM lê o arquivo.
- **O formato não tem documentação oficial.** O XML do TDF e o HTML dos relatórios podem mudar
  numa versão nova do TOM. Ler os dois (TDF como fonte principal, relatórios como reserva) e
  ter testes com arquivos reais reduz esse risco.
- **LGPD:** o TDF tem **data de nascimento** e Player ID, e a divisão Júnior é de crianças. O
  app deve descartar a data de nascimento na leitura, não enviar nada disso ao Supabase e, na
  página pública, mostrar os menores só pelo primeiro nome (ou pelo apelido). A regra do
  `cloud.ts` hoje é "sem e-mails". Aqui ela vira "sem e-mail, sem nascimento, sem Player ID".
- **Pokémon Event Manager (PEM):** em 2020 o Play! Pokémon anunciou o PEM para substituir o
  TOM, mas o TOM continua sendo o programa exigido para League Challenge/Cup. Se o PEM
  (web) virar o padrão, a leitura de arquivos deixa de funcionar e vira o mesmo problema do
  EventLink. Vale acompanhar os avisos do Play! Tools.
- **Torneios não sancionados** (liga semanal, casual) podem ser pareados pelo próprio app,
  como o Commander é hoje.

## 3. Magic: front end do EventLink

### O que é obrigatório

Eventos do WPN são reportados no EventLink. Os pareamentos e resultados de torneios 1x1
sancionados (Store Championship, RCQ, FNM com resultados) ficam lá, e os jogadores os veem no
**Companion**. O EventLink também tem a aba **Mirror**, para mostrar pareamentos e
classificação num segundo monitor.

Por isso, para o Magic, um front end acrescenta menos que no Pokémon. A Wizards já entrega
telão e celular. O que o app acrescentaria é o **timer do Time Walk** no telão, a **identidade
visual** da Counter, o **histórico** de jogadores e arquétipos entre torneios, a **imagem de
resultado** e a **inscrição com lista** antes do evento.

### Como ler os dados

Não existe API pública (ver [EVENTLINK.md](EVENTLINK.md), seções 1–2). Há três caminhos:

1. **Oficial e manual (já existe):** inscrição e listas no app, exportação do CSV de
   convidados para o EventLink e torneio rodado no EventLink. Depois, o organizador lança no
   app só o resultado final (classificação e top 8), por um CSV ou colando a classificação.
   Isso dá histórico e imagem de resultado, mas não acompanhamento ao vivo.
2. **API interna, com a sessão do organizador (não oficial):** a mesma GraphQL
   (`api.tabletop.wizards.com/…/graphql`) que o script de importação já usa para os inscritos
   também serve rodadas, partidas e classificação. Seria preciso uma **extensão de navegador**
   (o cookie pode ser `HttpOnly`) que, com o EventLink aberto, consulte o evento a cada poucos
   segundos e envie os dados ao app. O [Scrap Trawler](https://scrap-trawler.pages.dev)
   (extensão MIT) já extrai pareamentos e resultados assim, e serve de referência. Riscos: o
   schema muda sem aviso, o uso automatizado pode contrariar os termos do WPN (perguntar ao
   WPN antes) e cada organizador precisa instalar a extensão.
3. **Melee.gg:** tem API, liberada por pedido (contact@melee.gg) para a própria organização.
   Só faz sentido se a loja rodar eventos no Melee, o que é raro em lojas do Brasil, onde o
   circuito é EventLink.

**Recomendação para o Magic:** fazer o modo 1 primeiro. Ele é seguro e já entrega histórico,
listas e imagem. O modo 2 só deve ser feito depois de testar a consulta de rodadas com uma
conta de organizador real e ter alguma confirmação do WPN. Para torneios não sancionados
(liga interna, casual), o app pode parear sozinho, como no Commander.

## 4. Recomendação e ordem sugerida

1. **Extrair `layers/core`** do app atual, sem mudar o comportamento (os testes atuais
   garantem que nada quebra). É o que permite ter os três apps sem copiar código.
2. **`layers/duel`:** suíço 1x1, desempates do MTR e do Play!, chave eliminatória e lançamento
   de placar em games, com testes por cenário (como `pairing-scenario.spec.ts`). Isso serve a
   torneios **não sancionados** de Magic e de Pokémon.
3. **Pokémon, Acompanhar TOM:** leitor de TDF e dos relatórios, telão, página pública e
   cuidados de LGPD. É a integração com mais valor e menos risco. Antes de começar, preciso de
   **um `.tdf` e da pasta `reports` de um evento real** (de preferência com top cut e com mais
   de uma divisão) para fixar o formato e montar os testes.
4. **Magic, modo manual:** inscrição com lista de 60/15, exportação para o EventLink e
   importação da classificação final.
5. **Magic, extensão do EventLink:** só depois do teste com conta real e da consulta ao WPN.

Pontos a confirmar:

- um TDF real, para conferir o formato e quais dados pessoais ele traz;
- se a versão atual do TOM ainda grava os relatórios HTML em `data/reports`;
- se a API interna do EventLink devolve rodadas e partidas para o organizador (teste com o
  script de console, como no estudo do EventLink);
- com o WPN e com o Play! Pokémon: se um front end que só lê os dados está de acordo com os
  termos de cada programa.

## Fontes

- [Play! Pokémon — Sanctioning and Reporting League Cups and Challenges (TOM obrigatório, envio do TDF, sem relatório manual)](https://support.play.pokemon.com/hc/en-us/articles/34822239548820-Sanctioning-and-Reporting-League-Cups-and-Challenges)
- [Play! Pokémon — Tournament Operations Manager (TOM) FAQ (TDF salvo antes do início e automaticamente)](https://support.play.pokemon.com/hc/en-us/articles/27119497000724-Tournament-Operations-Manager-TOM-FAQ)
- [Play! Pokémon — Play! Tools FAQ](https://support.play.pokemon.com/hc/en-us/articles/27119520560788-Play-Tools-FAQ)
- [Guia do TOM (PDF)](https://assets.pokemon.com/tournament_software/tom_guide.pdf)
- [pkmn-tournament-overlay-tool — lê os relatórios do TOM ao vivo no navegador](https://github.com/FomTarro/pkmn-tournament-overlay-tool)
- [Slowpo.ke — visualizador online de arquivos .tdf](https://bushdrum.com/bsky/slowpo-ke.bsky.social)
- [PokeBeach — anúncio do Pokémon Event Manager (2020)](https://www.pokebeach.com/2020/10/new-pokemon-event-manager-for-tournament-organizers)
- [WPN — The Definitive Guide to Wizards EventLink (Mirror, CSV de convidados)](https://wpn.wizards.com/en/news/definitive-guide-wizards-eventlink)
- [Scrap Trawler — extensão para EventLink](https://scrap-trawler.pages.dev)
- [Melee.gg — central de ajuda (acesso à API por pedido)](https://help.melee.gg/?p=11549)
- [Limitless TCG — API para desenvolvedores (torneios online de Pokémon, não oficial)](https://docs.limitlesstcg.com/developer/tournaments)
