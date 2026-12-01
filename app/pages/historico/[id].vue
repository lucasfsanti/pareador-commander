<template>
  <div v-if="t" class="cg-inner">
    <section class="cg-hero">
      <div class="cg-hero__main">
        <div class="cg-hero__chips">
          <NuxtLink to="/historico" class="cg-chip cg-chip--ghost"><UIcon name="ic:round-arrow-back" />Histórico</NuxtLink>
          <span class="cg-chip cg-chip--y">{{ STATUS_LABEL[t.status] }}</span>
        </div>
        <h1 class="cg-h1">{{ t.settings.name }}</h1>
        <p class="cg-h1 cg-outline-y" aria-hidden="true">{{ formatDateTitle(t.settings.date) }}</p>
        <p class="cg-lede cg-hero__lede">
          {{ t.players.length }} jogadores · {{ swissRounds }} rodadas de {{ t.settings.roundMinutes }} min{{ topLabel }}
        </p>
      </div>
      <div v-if="cloud.isOrganizer.value" class="cg-hero__acts">
        <UButton size="lg" variant="outline" icon="ic:round-edit" label="Abrir para editar" :loading="busy" @click="openHere" />
        <UButton size="lg" variant="outline" color="error" icon="ic:round-delete-forever" label="Excluir do histórico" :loading="busy" @click="deleteHere" />
      </div>
    </section>

    <section v-if="champion" class="cg-block cg-block--yellow champion">
      <div class="champion__label">
        <UIcon name="ic:round-emoji-events" class="champion__icon" />
        <span class="cg-kicker">Campeão</span>
      </div>
      <NuxtLink :to="playerLink(champion.id)" class="champion__name">
        <PlayerName :player="champion" size="lg" />
      </NuxtLink>
    </section>

    <nav class="cg-tabs" aria-label="Seções do torneio">
      <button v-for="item in tabs" :key="item.value" type="button" :class="{ on: tab === item.value }" @click="tab = item.value">
        <UIcon :name="item.icon" class="size-4" />{{ item.label }}
      </button>
    </nav>

    <StandingsTable
      v-if="tab === 'standings'"
      title="Classificação do suíço"
      :standings="standings"
      :champion-id="t.championId"
      :floor="t.settings.opponentWinFloor"
      :placement="t.settings.scoring.type === 'placement'"
    />

    <section v-else-if="tab === 'rounds'" class="rounds">
      <section v-for="r in rounds" :key="r.number" class="rounds__round">
        <h2 class="cg-h2 cg-on-casa">{{ r.label }}</h2>
        <div class="pods">
          <PodCard v-for="pod in r.pods" :key="pod.table" :tournament="t" :pod="pod" compact />
        </div>
      </section>
    </section>

    <section v-else class="cg-block">
      <div class="cg-block__head">
        <h2 class="cg-h2">Jogadores e listas</h2>
        <UButton variant="outline" icon="ic:round-description" label="Baixar listas (.txt)" :disabled="!withDeck" @click="downloadDecklists" />
      </div>
      <div v-for="s in standings" :key="s.player.id" class="prow">
        <NuxtLink :to="playerLink(s.player.id)" class="prow__name">
          <PlayerName :player="s.player" :sub="commanderLabel(s.player.commander) || 'sem comandante'" />
        </NuxtLink>
        <div class="prow__acts">
          <span class="cg-tag cg-tag--line">{{ s.rank }}º</span>
          <UButton v-if="s.player.decklist" size="xs" variant="outline" icon="ic:round-visibility" label="Lista" @click="() => { viewing = s.player }" />
          <span v-else class="cg-tag cg-tag--line">sem lista</span>
        </div>
      </div>
    </section>

    <UModal :open="!!viewing" :title="viewing ? `${viewing.name} — ${commanderLabel(viewing.commander) || 'lista'}` : ''" @update:open="v => { if (!v) viewing = null }">
      <template #body>
        <pre class="whitespace-pre-wrap text-xs font-mono">{{ viewing?.decklist }}</pre>
      </template>
      <template #footer>
        <UButton variant="outline" icon="ic:round-content-copy" label="Copiar" @click="copyDecklist" />
      </template>
    </UModal>
  </div>

  <div v-else class="cg-inner">
    <div class="cg-block cg-block__body empty">
      <p class="cg-h3">{{ pending ? 'Carregando…' : error ? 'Não foi possível carregar o torneio' : 'Torneio não encontrado no histórico' }}</p>
      <p v-if="error" class="cg-muted">{{ error }}</p>
      <UButton to="/historico" label="Voltar ao histórico" />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { PublicPlayer, PublicTournament } from '~/domain/cloud'
import { commanderLabel } from '~/domain/commanders'
import { decklistsText } from '~/domain/exporters'
import { computeStandings } from '~/domain/standings'
import type { Tournament } from '~/domain/types'

const route = useRoute()
const toast = useToast()
const sb = useSupabase()
const cloud = useCloudSync()
const id = computed(() => String(route.params.id))

const { data, pending, error: fetchError } = useAsyncData(
  () => `historico-${id.value}`,
  async () => {
    if (!sb) return null
    const [tournament, entries] = await Promise.all([
      sb.from('tournaments').select('data').eq('id', id.value).maybeSingle(),
      sb.from('tournament_entries').select('id, player_id').eq('tournament_id', id.value),
    ])
    const failed = tournament.error ?? entries.error
    if (failed) throw new Error(failed.message)
    if (!tournament.data) return null
    return {
      // O documento público não tem e-mails; para as telas, é um torneio como outro qualquer.
      tournament: (tournament.data as { data: PublicTournament }).data as Tournament,
      playerIds: Object.fromEntries((entries.data ?? []).map(e => [e.id, e.player_id])) as Record<string, string>,
    }
  },
  { server: false, watch: [() => cloud.isOrganizer.value] },
)
const error = computed(() => fetchError.value?.message)
const t = computed(() => data.value?.tournament)

const tabs = [
  { label: 'Classificação', icon: 'ic:round-leaderboard', value: 'standings' },
  { label: 'Rodadas', icon: 'ic:round-history', value: 'rounds' },
  { label: 'Jogadores e listas', icon: 'ic:round-style', value: 'players' },
]
const tab = ref('standings')

const standings = computed(() => (t.value ? computeStandings(t.value) : []))
const rounds = computed(() => (t.value ? [...t.value.rounds].reverse() : []))
const swissRounds = computed(() => t.value?.rounds.filter(r => r.stage === 'swiss').length ?? 0)
const champion = computed(() => t.value?.players.find(p => p.id === t.value?.championId))
const topLabel = computed(() => {
  const top = t.value?.rounds.find(r => r.stage === 'top')
  return top ? ` · top ${new Set(t.value!.rounds.filter(r => r.stage === 'top').flatMap(r => [...r.pods.flatMap(p => p.playerIds), ...(r.advancedIds ?? [])])).size}` : ''
})
const withDeck = computed(() => t.value?.players.filter(p => p.decklist).length ?? 0)
const viewing = ref<PublicPlayer | null>(null)

const playerLink = (entryId: string) => {
  const pid = data.value?.playerIds[entryId]
  return pid ? `/jogador/${pid}` : ''
}

function downloadDecklists() {
  downloadFile(`${slugify(t.value!.settings.name)}-${t.value!.settings.date}-listas.txt`, decklistsText(t.value!.players), 'text/plain')
}

async function copyDecklist() {
  if (viewing.value?.decklist) await navigator.clipboard.writeText(viewing.value.decklist)
  toast.add({ title: 'Lista copiada', color: 'success' })
}

const busy = ref(false)

async function openHere() {
  busy.value = true
  try {
    const local = await cloud.openFromCloud(id.value)
    navigateTo(`/torneio/${local.id}`)
  }
  catch (e) {
    toast.add({ title: 'Não foi possível abrir', description: (e as Error).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

async function deleteHere() {
  if (!confirm(`Excluir “${t.value!.settings.name}” do histórico online e deste navegador? Esta ação não pode ser desfeita.`)) return
  busy.value = true
  try {
    await cloud.deleteFromCloud(id.value)
    toast.add({ title: 'Torneio excluído do histórico', color: 'success' })
    navigateTo('/historico')
  }
  catch (e) {
    toast.add({ title: 'Não foi possível excluir', description: (e as Error).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
</script>

<style scoped>
.empty { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.champion { display: flex; flex-wrap: wrap; align-items: stretch; }
.champion__label { display: flex; flex-direction: column; justify-content: center; gap: 6px; padding: 18px 24px; border-right: var(--borda); }
.champion__icon { width: 40px; height: 40px; }
.champion__name { flex: 1 1 320px; display: flex; }
.champion__name :deep(.pn) { flex: 1; background: var(--branco); }
.rounds { display: flex; flex-direction: column; gap: 28px; }
.rounds__round { display: flex; flex-direction: column; gap: 14px; }
.pods { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: 22px; align-items: start; }
.prow { display: flex; flex-wrap: wrap; align-items: stretch; border-bottom: 2px solid var(--lilas); }
.prow__name { flex: 1 1 320px; display: flex; }
.prow__name :deep(.pn) { flex: 1; }
.prow__name:hover :deep(.pn__nm) { text-decoration: underline; }
.prow__acts { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; padding: 8px 16px; }
</style>
