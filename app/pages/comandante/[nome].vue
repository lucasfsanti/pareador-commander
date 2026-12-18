<template>
  <div v-if="data?.entries.length" class="cg-inner">
    <section class="cg-hero">
      <div class="cg-hero__main">
        <div class="cg-hero__chips">
          <NuxtLink :to="withTag('/eventos', { aba: 'comandantes' })" class="cg-chip cg-chip--ghost"><UIcon name="ic:round-arrow-back" />Comandantes</NuxtLink>
          <span v-if="stats.titles" class="cg-chip cg-chip--y"><UIcon name="ic:round-emoji-events" />{{ stats.titles }} {{ stats.titles === 1 ? 'título' : 'títulos' }}</span>
        </div>
        <h1 class="cg-h1">{{ commanderLabel(commander) }}</h1>
        <p class="cg-lede cg-hero__lede">
          <template v-if="splitCommanders(commander).length > 1">{{ commander }} · </template>
          {{ stats.entries }} {{ stats.entries === 1 ? 'deck' : 'decks' }} de {{ stats.players }} {{ stats.players === 1 ? 'jogador' : 'jogadores' }}<template v-if="tagFilter.active.value"> em torneios {{ tagFilter.phrase.value }}</template>
        </p>
      </div>
    </section>

    <CgTagFilter v-model:selected="tagFilter.selected.value" v-model:match-all="tagFilter.matchAll.value" :tags="availableTags" />

    <div class="stats">
      <div class="cg-block cg-block--yellow stat"><b class="cg-num">{{ pct(stats.wins, stats.matches) }}</b><span>mesas vencidas ({{ stats.wins }}/{{ stats.matches }})</span></div>
      <div class="cg-block stat"><b class="cg-num">{{ stats.entries }}</b><span>{{ stats.entries === 1 ? 'deck' : 'decks' }}</span></div>
      <div class="cg-block stat"><b class="cg-num">{{ stats.titles }}</b><span>{{ stats.titles === 1 ? 'título' : 'títulos' }}</span></div>
      <div class="cg-block stat"><b class="cg-num">{{ stats.topCuts }}</b><span>top cuts</span></div>
    </div>

    <!-- Contra cada comandante -->
    <section class="cg-block">
      <div class="cg-block__head">
        <h2 class="cg-h2">Contra cada comandante</h2>
      </div>
      <p class="cg-block__body cg-muted note">
        Mesas de torneios encerrados em que os dois jogaram juntos (incluindo o top cut). Numa mesa de 4, o comandante enfrenta os 3
        adversários ao mesmo tempo: a mesa conta uma vez para cada um, e a vitória pode ter sido de um terceiro. No espelho, cada
        assento conta: uma mesa com dois iguais entra duas vezes.
      </p>
      <p v-if="!matchupPager.total" class="cg-block__body cg-muted">{{ tagFilter.active.value ? `Nenhuma mesa com resultado em torneios ${tagFilter.phrase.value}.` : 'Nenhuma mesa com resultado ainda.' }}</p>
      <div v-else class="scroll">
        <table class="cg-table">
          <thead>
            <tr>
              <SortTh v-model:sort="matchupSort" label="Adversário" sort-key="opponent" first-dir="asc" />
              <SortTh v-model:sort="matchupSort" label="Mesas" sort-key="matches" num />
              <SortTh v-model:sort="matchupSort" label="Vitórias" sort-key="wins" num :title="`Mesas vencidas por ${commanderLabel(commander)}`" />
              <SortTh v-model:sort="matchupSort" label="Derrotas p/ ele" sort-key="opponent_wins" num title="Mesas vencidas pelo adversário" />
              <SortTh v-model:sort="matchupSort" label="Empates" sort-key="draws" num />
              <SortTh v-model:sort="matchupSort" label="Win rate" sort-key="win_rate" num :title="`Mesas vencidas por ${commanderLabel(commander)} / mesas juntos`" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in matchupPager.pageItems" :key="m.opponent">
              <td class="cmd">
                <NuxtLink :to="withTag(commanderPath(m.opponent))" class="cmd__link">
                  <PlayerName :name="commanderLabel(m.opponent)" :commander="m.opponent" :sub="false" size="sm" />
                </NuxtLink>
              </td>
              <td class="num">{{ m.matches }}</td>
              <td class="num">{{ m.wins }}</td>
              <td class="num">{{ m.opponent_wins }}</td>
              <td class="num">{{ m.draws || '—' }}</td>
              <td class="num"><b>{{ pct(m.wins, m.matches) }}</b></td>
            </tr>
          </tbody>
        </table>
      </div>
      <CgPager v-model:page="matchupPager.page" :total="matchupPager.total" :page-size="matchupPager.pageSize" />
    </section>

    <!-- Cartas mais presentes -->
    <section class="cg-block">
      <div class="cg-block__head">
        <h2 class="cg-h2">Cartas mais jogadas</h2>
        <span v-if="lists.total" class="cg-muted cg-num">{{ lists.total }} {{ lists.total === 1 ? 'lista' : 'listas' }}</span>
      </div>
      <p v-if="!lists.total" class="cg-block__body cg-muted">{{ tagFilter.active.value ? `Nenhuma lista de torneio ${tagFilter.phrase.value}.` : 'Nenhuma lista de torneio encerrado ainda.' }}</p>
      <template v-else>
        <div class="basics">
          <h3 class="cg-h3">Terrenos básicos</h3>
          <p class="cg-muted note-inline">A quantidade mais usada de cada tipo, entre as listas que usam o tipo (snow-covered conta como o comum). Passe o mouse para ver as outras.</p>
          <ol class="cards bgroups">
            <UTooltip v-for="g in lists.basics" :key="g.type" :content="{ side: 'top' }" :ui="{ content: 'h-auto py-2' }">
              <li class="card bgroup" tabindex="0">
                <span class="card__name">{{ g.mostCommon.basics }} {{ g.type }} <span class="cg-muted bgroup__avg">· média {{ formatAverage(g.average) }}</span></span>
                <span class="card__bar" aria-hidden="true"><i :style="{ width: `${(g.mostCommon.decks / lists.total) * 100}%` }" /></span>
                <span class="card__n cg-num">{{ pct(g.mostCommon.decks, lists.total) }}</span>
              </li>
              <template #content>
                <ul class="btip">
                  <li v-for="b in [...g.counts].sort((x, y) => y.decks - x.decks || x.basics - y.basics)" :key="b.basics">
                    <span>{{ b.basics ? `${b.basics} ${g.type}` : `sem ${g.type}` }}</span><b class="cg-num">{{ pct(b.decks, lists.total) }}</b><span class="cg-num">{{ usage(b.decks) }}</span>
                  </li>
                </ul>
              </template>
            </UTooltip>
          </ol>
        </div>
        <p class="cg-block__body cg-muted note">Em quantas listas cada carta aparece (do maior para o menor uso), sem o comandante, o sideboard e os terrenos básicos.</p>
        <ol class="cards cards--top">
          <li v-for="c in cardList.visible" :key="c.name" class="card">
            <a :href="scryfallUrl(c.name)" target="_blank" rel="noopener" class="card__name">{{ c.name }}</a>
            <span class="card__bar" aria-hidden="true"><i :style="{ width: `${(c.decks / lists.total) * 100}%` }" /></span>
            <UTooltip :text="usage(c.decks)"><span class="card__n cg-num" tabindex="0">{{ pct(c.decks, lists.total) }}</span></UTooltip>
          </li>
        </ol>
        <div v-if="cardList.total > cardList.step" class="more">
          <span class="cg-muted cg-num">{{ cardList.visible.length }} de {{ cardList.total }} cartas</span>
          <UButton
            v-if="cardList.remaining"
            variant="outline" size="sm" icon="ic:round-expand-more"
            :label="`Mostrar mais (${Math.min(cardList.step, cardList.remaining)})`"
            @click="cardList.more()"
          />
          <UButton v-else variant="outline" size="sm" icon="ic:round-expand-less" label="Mostrar menos" @click="cardList.reset()" />
        </div>
      </template>
    </section>

    <!-- Jogadores e listas, lado a lado -->
    <div class="duo">
      <section class="cg-block">
        <div class="cg-block__head"><h2 class="cg-h2">Jogadores · {{ players.length }}</h2></div>
        <p v-if="!players.length" class="cg-block__body cg-muted">{{ tagFilter.active.value ? `Nenhum torneio ${tagFilter.phrase.value}.` : 'Nenhum torneio encerrado ainda.' }}</p>
        <div v-else class="scroll">
          <table class="cg-table cg-table--compact">
            <thead>
              <tr>
                <SortTh v-model:sort="playerSort" label="Jogador" sort-key="name" first-dir="asc" />
                <SortTh v-model:sort="playerSort" label="Torn." sort-key="tournaments" num title="Torneios com o comandante" />
                <SortTh v-model:sort="playerSort" label="Títulos" sort-key="titles" num class="hide-sm" />
                <SortTh v-model:sort="playerSort" label="V-E-D" sort-key="record" num title="Vitórias-Empates-Derrotas com o comandante, incluindo o top cut" />
                <SortTh v-model:sort="playerSort" label="Win rate" sort-key="win_rate" num title="Mesas vencidas / mesas jogadas com o comandante" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in playerPager.pageItems" :key="p.player_id">
                <td><NuxtLink :to="withTag(`/jogador/${p.player_id}`)" class="link">{{ p.name }}</NuxtLink></td>
                <td class="num">{{ p.tournaments }}</td>
                <td class="num hide-sm">{{ p.titles || '—' }}</td>
                <td class="num">{{ p.wins }}-{{ p.draws }}-{{ p.losses }}</td>
                <td class="num"><b>{{ pct(p.wins, p.matches) }}</b></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="fill" />
        <CgPager v-model:page="playerPager.page" :total="playerPager.total" :page-size="playerPager.pageSize" />
      </section>

      <section class="cg-block">
        <div class="cg-block__head"><h2 class="cg-h2">Listas · {{ entries.length }}</h2></div>
        <template v-for="g in listGroups" :key="g.tournament_id">
          <NuxtLink :to="`/eventos/${g.tournament_id}`" class="lgroup">
            <span class="cg-num">{{ g.date ? formatDate(g.date) : '' }}</span>
            <b>{{ g.name }}</b>
            <CgTags :tags="tagsOf(g.tournament_id)" class="lgroup__tags" />
          </NuxtLink>
          <div v-for="e in g.entries" :key="`${e.tournament_id}:${e.id}`" class="lrow">
            <NuxtLink :to="withTag(`/jogador/${e.player_id}`)" class="lrow__p">{{ e.name }}</NuxtLink>
            <span class="cg-tag" :class="e.champion ? 'cg-tag--dark' : 'cg-tag--line'">{{ finish(e) }}</span>
            <span class="cg-muted cg-num lrow__ved" title="Vitórias-Empates-Derrotas (com o top cut)">{{ e.wins }}-{{ e.draws }}-{{ e.losses }}</span>
            <!-- "Sem lista" só com o torneio encerrado: antes disso as listas são secretas. -->
            <DeckListButton v-if="e.decklist || e.deck_url || e.tournaments.status === 'finished'" :available="!!(e.decklist || e.deck_url)" @open="viewing = e" />
            <span v-else />
          </div>
        </template>
        <div class="fill" />
        <CgPager v-model:page="entryPager.page" :total="entryPager.total" :page-size="entryPager.pageSize" />
      </section>
    </div>

    <DeckListModal
      :open="!!viewing"
      :title="viewing ? `${viewing.name} — ${viewing.tournaments.name}` : ''"
      :decklist="viewing?.decklist"
      :deck-url="viewing?.deck_url"
      @update:open="v => { if (!v) viewing = null }"
    />
  </div>

  <div v-else class="cg-inner">
    <div class="cg-block cg-block__body empty">
      <p class="cg-h3">{{ pending ? 'Carregando…' : error ? 'Não foi possível carregar o comandante' : 'Comandante não encontrado' }}</p>
      <p v-if="error" class="cg-muted">{{ error }}</p>
      <p v-else-if="!pending" class="cg-muted">Nenhum torneio encerrado com “{{ commander }}”.</p>
      <UButton to="/eventos?aba=comandantes" label="Voltar aos comandantes" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { commanderPath, commanderSummary, compareByTournamentAndResult, listStats, playerRecords, type Matchup, type SeatRow } from '~/domain/commanderStats'
import { commanderLabel, splitCommanders } from '~/domain/commanders'
import { collectTags } from '@countergamehouse/libs/evento/tags'
import { COMMANDER_PLAYER_SORT, MATCHUP_SORT, sortCommanderPlayers, sortMatchups } from '~/domain/statsSort'

interface EntryRow {
  tournament_id: string
  id: string
  player_id: string
  name: string
  decklist: string | null
  deck_url: string | null
  rank: number | null
  points: number
  wins: number
  draws: number
  losses: number
  top_cut_seed: number | null
  champion: boolean
  dropped_after_round: number | null
  tournaments: { name: string; date: string | null; player_count: number; status: string }
}

const route = useRoute()
const sb = useSupabase()
const cloud = useCloudSync()
const commander = computed(() => String(route.params.nome))

const { data, pending, error: fetchError } = useAsyncData(
  () => `comandante-${commander.value}`,
  async () => {
    if (!sb) return null
    const c = commander.value
    const [entries, seats, matchups, tags] = await Promise.all([
      fetchAllPages<EntryRow>((from, to) => sb.from('tournament_entries')
        .select('tournament_id, id, player_id, name, decklist, deck_url, rank, points, wins, draws, losses, top_cut_seed, champion, dropped_after_round, tournaments(name, date, player_count, status)', { count: 'exact' })
        .eq('commander', c)
        .order('tournament_id').order('id')
        .range(from, to) as unknown as PromiseLike<{ data: EntryRow[] | null; error: { message: string } | null; count: number | null }>),
      // Só os assentos do próprio comandante (para o topo e a tabela de jogadores).
      fetchAllPages<SeatRow>((from, to) => sb.from('match_seats')
        .select('tournament_id, round_number, table_number, entry_id, outcome, tournament_entries!inner(commander)', { count: 'exact' })
        .eq('tournament_entries.commander', c)
        .order('tournament_id').order('round_number').order('table_number').order('entry_id')
        .range(from, to) as unknown as PromiseLike<{ data: SeatRow[] | null; error: { message: string } | null; count: number | null }>),
      // Retrospecto pronto no banco (só torneios encerrados).
      sb.rpc('commander_matchups', { c }),
      fetchTournamentTags(sb),
    ])
    if (matchups.error) throw new Error(matchups.error.message)
    return { entries, seats, matchups: (matchups.data ?? []) as Matchup[], tags }
  },
  { server: false, watch: [() => cloud.isOrganizer.value] },
)
const error = computed(() => fetchError.value?.message)

// ---------- tags ----------
const tagFilter = useTagFilter()
const { withTag } = tagFilter
const tagsOf = (tournamentId: string) => data.value?.tags.get(tournamentId) ?? []
/** Para o filtro: toda tag já usada (com o comandante ou não, mesmo de torneios excluídos). */
const catalog = useTagCatalog()
const availableTags = computed(() => collectTags([catalog.tags.value, ...(data.value?.entries ?? []).map(e => tagsOf(e.tournament_id))]))
/** Com tags escolhidas, o retrospecto vem do banco só com os torneios que passam no filtro. */
const { data: taggedMatchups } = useAsyncData(
  () => `comandante-${commander.value}-tag-${tagFilter.cacheKey.value}`,
  async () => {
    if (!sb || !tagFilter.active.value) return null
    const { data: rows, error: e } = await sb.rpc('commander_matchups', { c: commander.value, ...tagFilter.rpcArgs.value })
    if (e) throw new Error(e.message)
    return (rows ?? []) as Matchup[]
  },
  { server: false, watch: [tagFilter.cacheKey] },
)
const matchups = computed(() => (tagFilter.active.value ? taggedMatchups.value : data.value?.matchups) ?? [])

// Inscrições (e, por elas, os assentos) só dos torneios que passam no filtro de tags.
const entries = computed(() => (data.value?.entries ?? []).filter(e => tagFilter.matches(tagsOf(e.tournament_id))).sort(compareByTournamentAndResult))

// Estatísticas só com torneios encerrados (os em andamento aparecem nas listas, ainda sem a lista do deck).
const finishedEntries = computed(() => entries.value.filter(e => e.tournaments.status === 'finished'))
const finishedSeats = computed(() => {
  const finished = new Set(finishedEntries.value.map(e => e.tournament_id))
  return (data.value?.seats ?? []).filter(s => finished.has(s.tournament_id))
})

const stats = computed(() => commanderSummary(finishedEntries.value, finishedSeats.value))
const players = computed(() => playerRecords(finishedEntries.value, finishedSeats.value))
const lists = computed(() => listStats(finishedEntries.value.map(e => e.decklist).filter((d): d is string => !!d)))
const formatAverage = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const usage = (decks: number) => `${decks} de ${lists.value.total} ${lists.value.total === 1 ? 'lista' : 'listas'}`

// Ordem escolhida pelo cabeçalho das tabelas (começa pelo aproveitamento, do maior para o menor).
const matchupSort = ref({ ...MATCHUP_SORT })
const playerSort = ref({ ...COMMANDER_PLAYER_SORT })
const sortedMatchups = computed(() => sortMatchups(matchups.value, matchupSort.value))
const sortedPlayers = computed(() => sortCommanderPlayers(players.value, playerSort.value))

// Paginação de cada bloco.
const matchupPager = reactive(usePaged(sortedMatchups, 15))
const cardList = reactive(useShowMore(() => lists.value.cards, 30))
const playerPager = reactive(usePaged(sortedPlayers, 15))
// Ao reordenar, volta para a primeira página.
watch(matchupSort, () => { matchupPager.page = 1 })
watch(playerSort, () => { playerPager.page = 1 })
const entryPager = reactive(usePaged(entries, 10))

// Listas da página atual agrupadas por torneio (mais recente primeiro, melhor resultado no topo).
const listGroups = computed(() => {
  const groups: { tournament_id: string; name: string; date: string | null; entries: EntryRow[] }[] = []
  for (const e of entryPager.pageItems) {
    const last = groups[groups.length - 1]
    if (last?.tournament_id === e.tournament_id) last.entries.push(e)
    else groups.push({ tournament_id: e.tournament_id, name: e.tournaments.name, date: e.tournaments.date, entries: [e] })
  }
  return groups
})

useHead(() => ({ title: commanderLabel(commander.value) }))

function finish(e: EntryRow): string {
  if (e.champion) return 'Campeão'
  if (e.tournaments.status !== 'finished') return 'Em andamento'
  // Posição final: o top cut vem antes dos demais (o campeão em 1º, depois finalistas e top cut na ordem do suíço).
  if (e.top_cut_seed) return e.rank ? `${e.rank}º de ${e.tournaments.player_count} · top cut` : `Top cut · seed ${e.top_cut_seed}`
  if (e.dropped_after_round) return `Drop R${e.dropped_after_round}`
  return e.rank ? `${e.rank}º de ${e.tournaments.player_count}` : '—'
}

const pct = (wins: number, matches: number) => (matches ? `${Math.round((wins / matches) * 100)}%` : '—')
const scryfallUrl = (name: string) => `https://scryfall.com/search?q=${encodeURIComponent(`!"${name}"`)}`

const viewing = ref<EntryRow | null>(null)
</script>

<style scoped>
.empty { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.stats { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 16px; }
.stat { padding: 16px 20px; border-radius: 28px; }
.stat b { display: block; font: 400 38px/1 var(--f-display); }
.stat span { font: 600 11px/1.3 var(--f-sans); letter-spacing: .16em; text-transform: uppercase; }
/* As duas colunas com a mesma altura; o rodapé de páginas fica embaixo. */
.duo { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 24px; align-items: stretch; }
.duo > section { display: flex; flex-direction: column; }
.fill { flex: 1; }
@media (max-width: 1000px) { .duo { grid-template-columns: minmax(0, 1fr); } }
.cg-table.cg-table--compact { min-width: 0; }
.cg-table--compact td { height: 48px; }
.lgroup { display: flex; align-items: baseline; gap: 10px; padding: 10px 24px; background: var(--nevoa); border-bottom: 2px solid var(--lilas); }
.lgroup span { color: var(--tinta); font-size: 13px; }
.lgroup b { font-weight: 600; }
.lgroup__tags { margin-left: auto; }
.lgroup:hover b { text-decoration: underline; }
.lrow { display: grid; grid-template-columns: minmax(0, 1fr) auto 56px 5rem; align-items: center; gap: 10px; padding: 8px 16px 8px 24px; border-bottom: 2px solid var(--lilas); }
.lrow:last-child { border-bottom: 0; }
.lrow__p { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lrow__p:hover { text-decoration: underline; }
.lrow__ved { text-align: right; font-size: 13px; }
.lrow > :last-child { justify-self: end; }
@media (max-width: 560px) {
  .lrow { grid-template-columns: auto minmax(0, 1fr) auto; row-gap: 6px; padding-left: 16px; }
  .lrow__p { grid-column: 1 / -1; white-space: normal; }
  .lgroup { padding-left: 16px; }
  .cg-table--compact th, .cg-table--compact td { padding-left: 10px; padding-right: 10px; }
  .cg-table--compact { --th-pad: 10px; }
  .hide-sm { display: none; }
}
.link { font-weight: 600; text-decoration: underline; text-decoration-color: var(--lilas); text-underline-offset: 3px; }
.link:hover { text-decoration-color: var(--magia); }
.note { font-size: 13px; border-bottom: 2px solid var(--lilas); }
.scroll { overflow-x: auto; }
.cg-table { min-width: 620px; }
.num { text-align: right; font-family: var(--f-num); font-variant-numeric: tabular-nums; white-space: nowrap; }
.cg-table th.num { text-align: right; }
.cmd { padding: 0; width: 45%; min-width: 260px; }
.cmd__link { display: flex; }
.cmd__link > :deep(.pn) { flex: 1; min-height: 48px; }
.cmd__link:hover :deep(.pn) { text-decoration: underline; }
.cards { list-style: none; margin: 0; padding: 8px 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr)); column-gap: 24px; }
.card { display: grid; grid-template-columns: minmax(0, 1fr) 80px auto; align-items: center; gap: 12px; padding: 6px 24px; border-bottom: 1px solid var(--nevoa); }
.card__name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.card__name:hover { text-decoration: underline; }
.card__bar { height: 8px; border-radius: 99px; background: var(--lilas); overflow: hidden; }
.card__bar i { display: block; height: 100%; background: var(--magia); }
.card__n { font-size: 13px; text-align: right; white-space: nowrap; min-width: 40px; cursor: help; }
/* Cartas em colunas lidas de cima para baixo: a ordem (maior uso primeiro) segue cada coluna. */
.cards--top { display: block; columns: 3 300px; column-gap: 24px; }
.cards--top .card { break-inside: avoid; }
.bgroups { margin-top: 4px; }
.bgroup { cursor: help; }
.bgroup__avg { font-weight: 400; font-size: 13px; }
.btip { display: grid; grid-template-columns: auto auto auto; gap: 2px 12px; margin: 0; padding: 2px 0; list-style: none; font-size: 12px; }
.btip li { display: contents; }
.btip b { text-align: right; }
.more { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 24px; border-top: 2px solid var(--lilas); font-size: 13px; }
.basics { padding: 18px 0 6px; border-bottom: 2px solid var(--lilas); }
.basics .cg-h3, .note-inline { padding: 0 24px; }
.note-inline { font-size: 13px; margin-top: 2px; }
</style>
