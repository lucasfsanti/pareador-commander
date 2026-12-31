<template>
  <div v-if="data?.stats" class="cg-inner">
    <section class="cg-hero">
      <div class="cg-hero__main">
        <div class="cg-hero__chips">
          <NuxtLink :to="withTag('/eventos', { aba: 'jogadores' })" class="cg-chip cg-chip--ghost"><UIcon name="ic:round-arrow-back" />Eventos</NuxtLink>
          <span v-if="stats.titles" class="cg-chip cg-chip--y"><UIcon name="ic:round-emoji-events" />{{ stats.titles }} {{ stats.titles === 1 ? 'título' : 'títulos' }}</span>
          <UButton
            v-if="canResetPassword" size="sm" variant="outline" icon="ic:round-lock-reset" label="Redefinir senha"
            class="ml-auto" @click="resetOpen = true"
          />
        </div>
        <h1 class="cg-h1">{{ data.stats.name }}</h1>
        <p class="cg-lede cg-hero__lede">
          {{ stats.tournaments }} {{ stats.tournaments === 1 ? 'torneio encerrado' : 'torneios encerrados' }}<template v-if="tagFilter.active.value"> {{ tagFilter.phrase.value }}</template>
          <template v-if="stats.last_played"> · último em {{ formatDate(stats.last_played) }}</template>
          <template v-if="isMe"> · <NuxtLink to="/conta" class="underline">este é você</NuxtLink></template>
        </p>
      </div>
    </section>

    <CgTagFilter v-model:selected="tagFilter.selected.value" v-model:match-all="tagFilter.matchAll.value" :tags="availableTags" />

    <div class="stats">
      <div class="cg-block cg-block--yellow stat"><b class="cg-num">{{ stats.wins }}-{{ stats.draws }}-{{ stats.losses }}</b><span>vitórias-empates-derrotas</span></div>
      <div class="cg-block stat"><b class="cg-num">{{ pct(stats.wins, stats.matches) }}</b><span>mesas vencidas</span></div>
      <div class="cg-block stat"><b class="cg-num">{{ stats.top_cuts }}</b><span>top cuts</span></div>
      <div class="cg-block stat"><b class="cg-num">{{ commanders.length }}</b><span>{{ commanders.length === 1 ? 'comandante' : 'comandantes' }}</span></div>
    </div>

    <section class="cg-block">
      <div class="cg-block__head"><h2 class="cg-h2">Torneios<template v-if="tagFilter.active.value"> · {{ tagFilter.label.value }}</template></h2></div>
      <p v-if="!entries.length" class="cg-block__body cg-muted">{{ tagFilter.active.value ? `Nenhum torneio ${tagFilter.phrase.value}.` : 'Nenhum torneio ainda.' }}</p>
      <div v-for="e in entryPager.pageItems" :key="`${e.tournament_id}:${e.id}`" class="erow">
        <NuxtLink :to="`/eventos/${e.tournament_id}`" class="erow__t">
          <span class="cg-muted cg-num">{{ e.tournaments.date ? formatDate(e.tournaments.date) : '' }}</span>
          <b>{{ e.tournaments.name }}</b>
          <CgTags :tags="tagsOf(e.tournament_id)" />
        </NuxtLink>
        <NuxtLink v-if="e.commander && !e.privateList" :to="withTag(commanderPath(e.commander))" class="erow__cmd cmd-link">
          <PlayerName :name="commanderLabel(e.commander)" :commander="e.commander" :sub="false" size="sm" />
        </NuxtLink>
        <PlayerName v-else class="erow__cmd" :name="commanderLabel(e.commander ?? undefined) || (e.secretCommander ? 'comandante secreto' : 'sem comandante')" :commander="e.commander ?? undefined" :sub="false" size="sm" />
        <div class="erow__res">
          <span class="cg-tag" :class="e.champion ? 'cg-tag--dark' : 'cg-tag--line'">{{ finish(e) }}</span>
          <span v-if="!e.registrationOnly" class="cg-muted cg-num">{{ e.points }} pts · {{ e.wins }}-{{ e.draws }}-{{ e.losses }}</span>
          <UTooltip v-if="(e.decklist || e.deck_url) && e.privateList" text="Só você vê esta lista até o torneio terminar">
            <UButton size="xs" variant="outline" icon="ic:round-lock" label="Minha lista" @click="() => { viewing = e }" />
          </UTooltip>
          <!-- "Sem lista" só com o torneio encerrado: antes disso as listas dos outros são secretas. -->
          <DeckListButton v-else-if="e.decklist || e.deck_url || e.tournaments.status === 'finished'" :available="!!(e.decklist || e.deck_url)" @open="viewing = e" />
        </div>
      </div>
      <CgPager v-model:page="entryPager.page" :total="entryPager.total" :page-size="entryPager.pageSize" />
    </section>

    <section v-if="commanders.length > 1" class="cg-block">
      <div class="cg-block__head"><h2 class="cg-h2">Comandantes</h2></div>
      <div v-for="c in commanderPager.pageItems" :key="c.commander" class="crow">
        <NuxtLink :to="withTag(commanderPath(c.commander))" class="crow__name cmd-link">
          <PlayerName :name="commanderLabel(c.commander)" :commander="c.commander" :sub="false" size="sm" />
        </NuxtLink>
        <span class="cg-muted cg-num crow__n">{{ c.count }} {{ c.count === 1 ? 'torneio' : 'torneios' }}<template v-if="c.titles"> · {{ c.titles }} {{ c.titles === 1 ? 'título' : 'títulos' }}</template></span>
      </div>
      <CgPager v-model:page="commanderPager.page" :total="commanderPager.total" :page-size="commanderPager.pageSize" />
    </section>

    <RedefinirSenhaModal v-if="canResetPassword" v-model:open="resetOpen" :player="{ playerId: id, name: data.stats.name }" />

    <DeckListModal
      :open="!!viewing"
      :title="viewing ? `${viewing.tournaments.name} — ${commanderLabel(viewing.commander ?? undefined) || 'lista'}` : ''"
      :decklist="viewing?.decklist"
      :deck-url="viewing?.deck_url" :note="viewing?.privateList ? 'Só você vê esta lista até o torneio terminar.' : undefined"
      @update:open="v => { if (!v) viewing = null }"
    />
  </div>

  <div v-else class="cg-inner">
    <div class="cg-block cg-block__body empty">
      <p class="cg-h3">{{ pending ? 'Carregando…' : error ? 'Não foi possível carregar o jogador' : 'Jogador não encontrado' }}</p>
      <p v-if="error" class="cg-muted">{{ error }}</p>
      <UButton to="/eventos" label="Voltar aos eventos" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { commanderPath } from '~/domain/commanderStats'
import { commanderLabel } from '~/domain/commanders'
import { collectTags } from '@countergamehouse/libs/evento/tags'

interface PlayerStats {
  id: string
  name: string
  tournaments: number
  titles: number
  top_cuts: number
  last_played: string | null
  matches: number
  wins: number
  draws: number
  losses: number
}
interface EntryRow {
  tournament_id: string
  id: string
  commander: string | null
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
  /** Lista do próprio jogador num torneio não encerrado (só ele vê). */
  privateList?: boolean
  /** Inscrição online que ainda não entrou no torneio. */
  registrationOnly?: boolean
  /** Torneio ainda nas inscrições: o comandante só aparece no sorteio da 1ª rodada. */
  secretCommander?: boolean
}
interface MyCommander { tournament_id: string; entry_id: string | null; commander: string | null }
interface MyDecklist {
  tournament_id: string
  entry_id: string | null
  name: string
  date: string | null
  status: string
  player_count: number
  commander: string | null
  decklist: string | null
  deck_url: string | null
}

const route = useRoute()
const sb = useSupabase()
const cloud = useCloudSync()
const id = computed(() => String(route.params.id))

const { data, pending, error: fetchError } = useAsyncData(
  () => `jogador-${id.value}`,
  async () => {
    if (!sb) return null
    const [player, stats, entries, tags] = await Promise.all([
      sb.from('players').select('id, name, user_id').eq('id', id.value).maybeSingle(),
      sb.from('player_stats').select('*').eq('id', id.value).maybeSingle(),
      sb.from('tournament_entries')
        .select('tournament_id, id, commander, decklist, deck_url, rank, points, wins, draws, losses, top_cut_seed, champion, dropped_after_round, tournaments(name, date, player_count, status)')
        .eq('player_id', id.value),
      fetchTournamentTags(sb),
    ])
    const failed = player.error ?? stats.error ?? entries.error
    if (failed) throw new Error(failed.message)
    if (!player.data) return null
    // As estatísticas só somam torneios encerrados; quem ainda não terminou nenhum aparece zerado.
    const { user_id: userId, ...base } = player.data
    const empty: PlayerStats = { ...base, tournaments: 0, titles: 0, top_cuts: 0, last_played: null, matches: 0, wins: 0, draws: 0, losses: 0 }
    return { stats: (stats.data as PlayerStats | null) ?? empty, empty, hasAccount: !!userId, entries: (entries.data ?? []) as unknown as EntryRow[], tags }
  },
  { server: false, watch: [() => cloud.isOrganizer.value] },
)
const isMe = computed(() => cloud.profile.value?.id === id.value)
/** Organizador, na página de outro jogador com conta no site: pode redefinir a senha dele. */
const canResetPassword = computed(() => cloud.isOrganizer.value && !!data.value?.hasAccount && !isMe.value)
const resetOpen = ref(false)

// ---------- tags ----------
const tagFilter = useTagFilter()
const { withTag } = tagFilter
const tagsOf = (tournamentId: string) => data.value?.tags.get(tournamentId) ?? []
/** Com tags escolhidas, os números do topo vêm do banco só com os torneios que passam no filtro. */
const { data: taggedStats } = useAsyncData(
  () => `jogador-${id.value}-tag-${tagFilter.cacheKey.value}`,
  async () => {
    if (!sb || !tagFilter.active.value) return null
    const { data: row, error: e } = await sb.rpc('player_stats_for', tagFilter.rpcArgs.value).eq('id', id.value).maybeSingle()
    if (e) throw new Error(e.message)
    return row as PlayerStats | null
  },
  { server: false, watch: [tagFilter.cacheKey] },
)
const stats = computed(() => (tagFilter.active.value ? taggedStats.value ?? data.value!.empty : data.value!.stats))
const error = computed(() => fetchError.value?.message)

// Na própria página, o jogador vê as listas que mandou mesmo antes do torneio terminar.
const { data: myLists } = useAsyncData(
  () => `minhas-listas-${id.value}`,
  async () => {
    if (!sb || !isMe.value) return []
    const { data: rows, error: e } = await sb.rpc('my_decklists')
    return e ? [] : (rows ?? []) as MyDecklist[]
  },
  { server: false, watch: [isMe] },
)

// Antes do sorteio da 1ª rodada, o banco não mostra os comandantes; o jogador vê os próprios à parte.
const { data: myCommanders } = useAsyncData(
  () => `meus-comandantes-${id.value}`,
  async () => {
    if (!sb || !isMe.value) return []
    const { data: rows, error: e } = await sb.rpc('my_commanders')
    return e ? [] : (rows ?? []) as MyCommander[]
  },
  { server: false, watch: [isMe] },
)

const entries = computed(() => {
  const own = myLists.value ?? []
  const rows: EntryRow[] = (data.value?.entries ?? []).filter(e => tagFilter.matches(tagsOf(e.tournament_id))).map((e) => {
    const mine = own.find(m => m.tournament_id === e.tournament_id && m.entry_id === e.id)
    const row = mine && !e.decklist && !e.deck_url ? { ...e, decklist: mine.decklist, deck_url: mine.deck_url, privateList: true } : e
    if (row.tournaments.status !== 'registration' || row.commander) return row
    const commander = myCommanders.value?.find(c => c.tournament_id === e.tournament_id && c.entry_id === e.id)?.commander
    return commander ? { ...row, commander } : isMe.value ? row : { ...row, secretCommander: true }
  })
  for (const m of own) {
    if (m.entry_id || rows.some(r => r.tournament_id === m.tournament_id) || !tagFilter.matches(tagsOf(m.tournament_id))) continue
    rows.push({
      tournament_id: m.tournament_id, id: `inscricao-${m.tournament_id}`, commander: m.commander, decklist: m.decklist, deck_url: m.deck_url,
      rank: null, points: 0, wins: 0, draws: 0, losses: 0, top_cut_seed: null, champion: false, dropped_after_round: null,
      tournaments: { name: m.name, date: m.date, player_count: m.player_count, status: m.status },
      privateList: true, registrationOnly: true,
    })
  }
  return rows.sort((a, b) => (b.tournaments.date ?? '').localeCompare(a.tournaments.date ?? ''))
})

/** Para o filtro: toda tag já usada (do jogador ou não, mesmo de torneios excluídos). */
const catalog = useTagCatalog()
const availableTags = computed(() => collectTags([
  catalog.tags.value,
  ...(data.value?.entries ?? []).map(e => tagsOf(e.tournament_id)),
  ...(myLists.value ?? []).map(m => tagsOf(m.tournament_id)),
]))

const commanders = computed(() => {
  const map = new Map<string, { commander: string; count: number; titles: number }>()
  for (const e of entries.value) {
    if (!e.commander || e.registrationOnly) continue
    const row = map.get(e.commander) ?? { commander: e.commander, count: 0, titles: 0 }
    row.count++
    if (e.champion) row.titles++
    map.set(e.commander, row)
  }
  return [...map.values()].sort((a, b) => b.count - a.count || b.titles - a.titles)
})

const entryPager = reactive(usePaged(entries, 15))
const commanderPager = reactive(usePaged(commanders, 10))

function finish(e: EntryRow): string {
  if (e.registrationOnly) return e.tournaments.status === 'registration' ? 'Inscrito' : 'Inscrição pendente'
  if (e.champion) return 'Campeão'
  if (e.tournaments.status !== 'finished') return 'Em andamento'
  // Posição final: o top cut vem antes dos demais (o campeão em 1º, depois finalistas e top cut na ordem do suíço).
  if (e.top_cut_seed) return e.rank ? `${e.rank}º de ${e.tournaments.player_count} · top cut` : `Top cut · seed ${e.top_cut_seed}`
  if (e.dropped_after_round) return `Drop R${e.dropped_after_round}`
  return e.rank ? `${e.rank}º de ${e.tournaments.player_count}` : '—'
}

const pct = (wins: number, matches: number) => (matches ? `${Math.round((wins / matches) * 100)}%` : '—')

const viewing = ref<EntryRow | null>(null)
</script>

<style scoped>
.empty { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.stats { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 16px; }
.stat { padding: 16px 20px; border-radius: 28px; }
.stat b { display: block; font: 400 38px/1 var(--f-display); }
.stat span { font: 600 11px/1.3 var(--f-sans); letter-spacing: .16em; text-transform: uppercase; }
.erow { display: grid; grid-template-columns: minmax(200px, 1fr) minmax(240px, 1fr) auto; align-items: stretch; border-bottom: 2px solid var(--lilas); }
.erow:last-child { border-bottom: 0; }
.erow__t { display: flex; flex-direction: column; justify-content: center; gap: 2px; padding: 10px 24px; }
.erow__t b { font: 600 16px/1.2 var(--f-sans); }
.erow__t:hover b { text-decoration: underline; }
.erow__res { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 10px; padding: 8px 16px; }
@media (max-width: 860px) { .erow { grid-template-columns: minmax(0, 1fr); } .erow__res { justify-content: flex-start; } }
.crow { display: flex; flex-wrap: wrap; align-items: stretch; border-bottom: 2px solid var(--lilas); }
.crow:last-child { border-bottom: 0; }
.crow__name { flex: 1 1 280px; }
.cmd-link { display: flex; }
.cmd-link > :deep(.pn) { flex: 1; }
.cmd-link:hover :deep(.pn) { text-decoration: underline; }
.crow__n { display: flex; align-items: center; padding: 8px 24px; }
</style>
