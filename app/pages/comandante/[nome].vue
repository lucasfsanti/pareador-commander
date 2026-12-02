<template>
  <div v-if="data?.entries.length" class="cg-inner">
    <section class="cg-hero">
      <div class="cg-hero__main">
        <div class="cg-hero__chips">
          <NuxtLink to="/eventos?aba=comandantes" class="cg-chip cg-chip--ghost"><UIcon name="ic:round-arrow-back" />Comandantes</NuxtLink>
          <span v-if="stats.titles" class="cg-chip cg-chip--y"><UIcon name="ic:round-emoji-events" />{{ stats.titles }} {{ stats.titles === 1 ? 'título' : 'títulos' }}</span>
        </div>
        <h1 class="cg-h1">{{ commanderLabel(commander) }}</h1>
        <p class="cg-lede cg-hero__lede">
          <template v-if="splitCommanders(commander).length > 1">{{ commander }} · </template>
          {{ stats.entries }} {{ stats.entries === 1 ? 'deck' : 'decks' }} de {{ stats.players }} {{ stats.players === 1 ? 'jogador' : 'jogadores' }}
        </p>
      </div>
    </section>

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
      <p v-if="!matchups.length" class="cg-block__body cg-muted">Nenhuma mesa com resultado ainda.</p>
      <div v-else class="scroll">
        <table class="cg-table">
          <thead>
            <tr>
              <th>Adversário</th>
              <th class="num">Mesas</th>
              <th class="num" :title="`Mesas vencidas por ${commanderLabel(commander)}`">Vitórias</th>
              <th class="num" title="Mesas vencidas pelo adversário">Derrotas p/ ele</th>
              <th class="num">Empates</th>
              <th class="num" :title="`Mesas vencidas por ${commanderLabel(commander)} / mesas juntos`">Win rate</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in matchups" :key="m.opponent">
              <td class="cmd">
                <NuxtLink :to="commanderPath(m.opponent)" class="cmd__link">
                  <PlayerName :name="commanderLabel(m.opponent)" :commander="m.opponent" :sub="false" size="sm" />
                </NuxtLink>
              </td>
              <td class="num">{{ m.matches }}</td>
              <td class="num">{{ m.wins }}</td>
              <td class="num">{{ m.opponentWins }}</td>
              <td class="num">{{ m.draws || '—' }}</td>
              <td class="num"><b>{{ pct(m.wins, m.matches) }}</b></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Cartas mais presentes -->
    <section class="cg-block">
      <div class="cg-block__head">
        <h2 class="cg-h2">Cartas mais jogadas</h2>
        <span v-if="cards.total" class="cg-muted cg-num">{{ cards.total }} {{ cards.total === 1 ? 'lista' : 'listas' }}</span>
      </div>
      <p v-if="!cards.total" class="cg-block__body cg-muted">Nenhuma lista de torneio encerrado ainda.</p>
      <template v-else>
        <div v-if="basics.total" class="basics">
          <h3 class="cg-h3">Terrenos básicos</h3>
          <p class="cg-muted note-inline">Quantos básicos as listas usam · média {{ basicsAverage }}</p>
          <ol class="cards cards--basics">
            <li v-for="b in basics.counts" :key="b.basics" class="card">
              <span class="card__name">{{ b.basics }} {{ b.basics === 1 ? 'básico' : 'básicos' }}</span>
              <span class="card__bar" aria-hidden="true"><i :style="{ width: `${(b.decks / basics.total) * 100}%` }" /></span>
              <span class="card__n cg-num">{{ b.decks }}/{{ basics.total }} · {{ pct(b.decks, basics.total) }}</span>
            </li>
          </ol>
        </div>
        <p class="cg-block__body cg-muted note">Em quantas listas cada carta aparece, sem o comandante, o sideboard e os terrenos básicos.</p>
        <ol class="cards">
          <li v-for="c in visibleCards" :key="c.name" class="card">
            <a :href="scryfallUrl(c.name)" target="_blank" rel="noopener" class="card__name">{{ c.name }}</a>
            <span class="card__bar" aria-hidden="true"><i :style="{ width: `${(c.decks / cards.total) * 100}%` }" /></span>
            <span class="card__n cg-num">{{ c.decks }}/{{ cards.total }} · {{ pct(c.decks, cards.total) }}</span>
          </li>
        </ol>
        <div v-if="cards.cards.length > CARD_LIMIT" class="cg-block__body more">
          <UButton
            variant="outline" size="sm"
            :icon="showAllCards ? 'ic:round-expand-less' : 'ic:round-expand-more'"
            :label="showAllCards ? 'Mostrar menos' : `Mostrar todas (${cards.cards.length})`"
            @click="showAllCards = !showAllCards"
          />
        </div>
      </template>
    </section>

    <!-- Jogadores e listas, lado a lado -->
    <div class="duo">
      <section class="cg-block">
        <div class="cg-block__head"><h2 class="cg-h2">Jogadores · {{ players.length }}</h2></div>
        <p v-if="!players.length" class="cg-block__body cg-muted">Nenhum torneio encerrado ainda.</p>
        <div v-else class="scroll">
          <table class="cg-table cg-table--compact">
            <thead>
              <tr>
                <th>Jogador</th>
                <th class="num" title="Torneios com o comandante">Torn.</th>
                <th class="num hide-sm">Títulos</th>
                <th class="num" title="Vitórias-Empates-Derrotas com o comandante, incluindo o top cut">V-E-D</th>
                <th class="num" title="Mesas vencidas / mesas jogadas com o comandante">Win rate</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in players" :key="p.player_id">
                <td><NuxtLink :to="`/jogador/${p.player_id}`" class="link">{{ p.name }}</NuxtLink></td>
                <td class="num">{{ p.tournaments }}</td>
                <td class="num hide-sm">{{ p.titles || '—' }}</td>
                <td class="num">{{ p.wins }}-{{ p.draws }}-{{ p.losses }}</td>
                <td class="num"><b>{{ pct(p.wins, p.matches) }}</b></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="cg-block">
        <div class="cg-block__head"><h2 class="cg-h2">Listas · {{ entries.length }}</h2></div>
        <template v-for="g in listGroups" :key="g.tournament_id">
          <NuxtLink :to="`/eventos/${g.tournament_id}`" class="lgroup">
            <span class="cg-num">{{ g.date ? formatDate(g.date) : '' }}</span>
            <b>{{ g.name }}</b>
          </NuxtLink>
          <div v-for="e in g.entries" :key="`${e.tournament_id}:${e.id}`" class="lrow">
            <NuxtLink :to="`/jogador/${e.player_id}`" class="lrow__p">{{ e.name }}</NuxtLink>
            <span class="cg-tag" :class="e.champion ? 'cg-tag--dark' : 'cg-tag--line'">{{ finish(e) }}</span>
            <span class="cg-muted cg-num lrow__ved" title="Vitórias-Empates-Derrotas no suíço">{{ e.wins }}-{{ e.draws }}-{{ e.losses }}</span>
            <UButton v-if="e.decklist" size="xs" variant="outline" icon="ic:round-visibility" label="Lista" @click="() => { viewing = e }" />
            <span v-else class="cg-tag cg-tag--line">sem lista</span>
          </div>
        </template>
      </section>
    </div>

    <UModal :open="!!viewing" :title="viewing ? `${viewing.name} — ${viewing.tournaments.name}` : ''" @update:open="v => { if (!v) viewing = null }">
      <template #body>
        <pre class="whitespace-pre-wrap text-xs font-mono">{{ viewing?.decklist }}</pre>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton variant="outline" icon="ic:round-content-copy" label="Copiar" @click="copyDecklist" />
          <UButton label="Fechar" @click="() => { viewing = null }" />
        </div>
      </template>
    </UModal>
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
import { basicLandSpread, cardFrequency, commanderPath, commanderSummary, compareByTournamentAndResult, headToHead, playerRecords, type SeatRow } from '~/domain/commanderStats'
import { commanderLabel, splitCommanders } from '~/domain/commanders'

interface EntryRow {
  tournament_id: string
  id: string
  player_id: string
  name: string
  decklist: string | null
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
interface SeatQueryRow extends Omit<SeatRow, 'commander'> {
  tournament_entries: { commander: string | null } | null
}

const CARD_LIMIT = 30
/** O Supabase devolve no máximo 1000 linhas por consulta. */
const PAGE = 1000

const route = useRoute()
const toast = useToast()
const sb = useSupabase()
const cloud = useCloudSync()
const commander = computed(() => String(route.params.nome))

const { data, pending, error: fetchError } = useAsyncData(
  () => `comandante-${commander.value}`,
  async () => {
    if (!sb) return null
    const entries = await sb.from('tournament_entries')
      .select('tournament_id, id, player_id, name, decklist, rank, points, wins, draws, losses, top_cut_seed, champion, dropped_after_round, tournaments(name, date, player_count, status)')
      .eq('commander', commander.value)
    if (entries.error) throw new Error(entries.error.message)

    // Todas as mesas dos torneios em que o comandante jogou, com o comandante de cada assento.
    const tids = [...new Set((entries.data ?? []).map(e => e.tournament_id))]
    const seats: SeatRow[] = []
    for (let from = 0; tids.length; from += PAGE) {
      const { data: rows, error: e } = await sb.from('match_seats')
        .select('tournament_id, round_number, table_number, entry_id, outcome, tournament_entries(commander)')
        .in('tournament_id', tids)
        .order('tournament_id').order('round_number').order('table_number').order('entry_id')
        .range(from, from + PAGE - 1)
      if (e) throw new Error(e.message)
      for (const r of (rows ?? []) as unknown as SeatQueryRow[]) {
        const { tournament_entries: te, ...seat } = r
        seats.push({ ...seat, commander: te?.commander ?? null })
      }
      if ((rows?.length ?? 0) < PAGE) break
    }

    return { entries: (entries.data ?? []) as unknown as EntryRow[], seats }
  },
  { server: false, watch: [() => cloud.isOrganizer.value] },
)
const error = computed(() => fetchError.value?.message)

const entries = computed(() => [...(data.value?.entries ?? [])].sort(compareByTournamentAndResult))

// Estatísticas só com torneios encerrados (os em andamento aparecem nas listas, ainda sem a lista do deck).
const finishedEntries = computed(() => entries.value.filter(e => e.tournaments.status === 'finished'))
const finishedSeats = computed(() => {
  const finished = new Set(finishedEntries.value.map(e => e.tournament_id))
  return (data.value?.seats ?? []).filter(s => finished.has(s.tournament_id))
})
const finishedLists = computed(() => finishedEntries.value.map(e => e.decklist).filter((d): d is string => !!d))

const stats = computed(() => commanderSummary(commander.value, finishedEntries.value, finishedSeats.value))
const players = computed(() => playerRecords(finishedEntries.value, finishedSeats.value))
// Listas agrupadas por torneio, na ordem de `entries` (mais recente primeiro, melhor resultado no topo).
const listGroups = computed(() => {
  const groups: { tournament_id: string; name: string; date: string | null; entries: EntryRow[] }[] = []
  for (const e of entries.value) {
    const last = groups[groups.length - 1]
    if (last?.tournament_id === e.tournament_id) last.entries.push(e)
    else groups.push({ tournament_id: e.tournament_id, name: e.tournaments.name, date: e.tournaments.date, entries: [e] })
  }
  return groups
})
const matchups = computed(() => headToHead(commander.value, finishedSeats.value))
const cards = computed(() => cardFrequency(finishedLists.value))
const basics = computed(() => basicLandSpread(finishedLists.value))
const basicsAverage = computed(() => {
  const { total, counts } = basics.value
  const avg = total ? counts.reduce((sum, c) => sum + c.basics * c.decks, 0) / total : 0
  return avg.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
})
const showAllCards = ref(false)
const visibleCards = computed(() => (showAllCards.value ? cards.value.cards : cards.value.cards.slice(0, CARD_LIMIT)))

useHead(() => ({ title: commanderLabel(commander.value) }))

function finish(e: EntryRow): string {
  if (e.champion) return 'Campeão'
  if (e.tournaments.status !== 'finished') return 'Em andamento'
  if (e.top_cut_seed) return `Top cut · seed ${e.top_cut_seed}`
  if (e.dropped_after_round) return `Drop R${e.dropped_after_round}`
  return e.rank ? `${e.rank}º de ${e.tournaments.player_count}` : '—'
}

const pct = (wins: number, matches: number) => (matches ? `${Math.round((wins / matches) * 100)}%` : '—')
const scryfallUrl = (name: string) => `https://scryfall.com/search?q=${encodeURIComponent(`!"${name}"`)}`

const viewing = ref<EntryRow | null>(null)
async function copyDecklist() {
  if (viewing.value?.decklist) await navigator.clipboard.writeText(viewing.value.decklist)
  toast.add({ title: 'Lista copiada', color: 'success' })
}
</script>

<style scoped>
.empty { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.stats { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 16px; }
.stat { padding: 16px 20px; border-radius: 28px; }
.stat b { display: block; font: 400 38px/1 var(--f-display); }
.stat span { font: 600 11px/1.3 var(--f-sans); letter-spacing: .16em; text-transform: uppercase; }
.duo { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 24px; align-items: start; }
@media (max-width: 1000px) { .duo { grid-template-columns: minmax(0, 1fr); } }
.cg-table.cg-table--compact { min-width: 0; }
.lgroup { display: flex; align-items: baseline; gap: 10px; padding: 10px 24px; background: var(--nevoa); border-bottom: 2px solid var(--lilas); }
.lgroup span { color: var(--tinta); font-size: 13px; }
.lgroup b { font-weight: 600; }
.lgroup:hover b { text-decoration: underline; }
.lrow { display: grid; grid-template-columns: minmax(0, 1fr) auto 56px 74px; align-items: center; gap: 10px; padding: 8px 16px 8px 24px; border-bottom: 2px solid var(--lilas); }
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
.card__n { font-size: 13px; text-align: right; white-space: nowrap; min-width: 84px; }
.more { display: flex; justify-content: center; border-top: 2px solid var(--lilas); }
.basics { padding: 18px 0 6px; border-bottom: 2px solid var(--lilas); }
.basics .cg-h3, .note-inline { padding: 0 24px; }
.note-inline { font-size: 13px; margin-top: 2px; }
</style>
