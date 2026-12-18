<template>
  <div class="cg-inner">
    <section class="cg-hero">
      <div class="cg-hero__main">
        <div class="cg-hero__chips">
          <span class="cg-chip cg-chip--y">Commander · Counter Game House</span>
        </div>
        <h1 class="cg-h1">Eventos</h1>
        <p class="cg-lede cg-hero__lede">
          Inscreva-se nos próximos torneios, acompanhe as rodadas pelo celular e veja o histórico — classificação, mesas,
          listas e o retrospecto de cada jogador e comandante.
        </p>
      </div>
      <div v-if="canOrganize" class="cg-hero__acts">
        <label class="restore">
          <input type="file" accept="application/json,.json" class="sr-only" @change="importFile">
          <UButton as="span" size="lg" variant="outline" icon="ic:round-restore" label="Restaurar backup" />
        </label>
        <UButton to="/novo" size="xl" icon="ic:round-add" label="Novo torneio" />
      </div>
    </section>

    <nav v-if="sb" class="cg-tabs" aria-label="Seções dos eventos">
      <button v-for="item in tabs" :key="item.value" type="button" :class="{ on: tab === item.value }" @click="tab = item.value">
        <UIcon :name="item.icon" class="size-4" />{{ item.label }}
      </button>
    </nav>

    <CgTagFilter v-model:selected="tagFilter.selected.value" v-model:match-all="tagFilter.matchAll.value" :tags="availableTags" />

    <div v-if="error" class="cg-block cg-block__body empty">
      <p class="cg-h3">Não foi possível carregar os eventos</p>
      <p class="cg-muted">{{ error }}<template v-if="tab === 'tournaments' && localTournaments.length">. Abaixo, os torneios guardados neste navegador.</template></p>
      <UButton label="Tentar de novo" @click="() => refresh()" />
    </div>

    <div v-else-if="loading" class="cg-block cg-block__body cg-muted">Carregando…</div>

    <!-- Torneios (do site e, para quem organiza, também os deste navegador ainda não enviados) -->
    <template v-if="tab === 'tournaments' && !loading && (!error || localTournaments.length)">
      <div v-if="!rows.length && !error" class="cg-block cg-block__body empty">
        <p class="cg-h3">Nenhum evento ainda</p>
        <p v-if="canOrganize" class="cg-muted">Crie um novo para inscrever jogadores com suas listas, parear as mesas e rodar o timer do Time Walk.</p>
        <p v-else class="cg-muted">Os torneios aparecem aqui quando o organizador abre as inscrições.</p>
      </div>
      <div v-else-if="rows.length && !groups.length" class="cg-block cg-block__body empty">
        <p class="cg-h3">Nenhum torneio {{ tagFilter.phrase.value }}</p>
        <UButton label="Ver todos" @click="tagFilter.clear" />
      </div>
      <section v-for="group in groups" :key="group.title" class="group">
        <h2 class="cg-h2 cg-on-casa">{{ group.title }}</h2>
        <div class="list">
          <NuxtLink v-for="t in group.pager.pageItems" :key="t.id" :to="cardLink(t.id)" class="cg-block cg-block--md card">
            <div class="card__head">
              <span class="cg-chip" :class="t.status === 'finished' ? 'cg-chip--dark' : 'cg-chip--y'">
                <i v-if="t.status === 'swiss' || t.status === 'top'" class="cg-live" />{{ t.status === 'registration' ? 'Inscrições abertas' : STATUS_LABEL[t.status] }}
              </span>
              <span class="card__right">
                <UTooltip v-if="cloud.isPending(t.id)" text="Mudanças deste navegador ainda não enviadas ao site">
                  <UIcon name="ic:round-cloud-upload" class="size-5 cg-muted" aria-label="A enviar" />
                </UTooltip>
                <span class="cg-muted cg-num">{{ t.date ? formatDate(t.date) : '' }}</span>
                <!-- Organizador: a página pública é igual à de todos, com acesso à página de organizador. -->
                <UTooltip v-if="manageLink(t.id)" text="Gerenciar">
                  <UButton
                    size="xs" variant="ghost" icon="ic:round-settings" aria-label="Gerenciar"
                    @click.prevent.stop="openManage(t.id)"
                  />
                </UTooltip>
              </span>
            </div>
            <h2 class="cg-h2 card__name">{{ t.name }}</h2>
            <CgTags v-if="t.tags?.length" :tags="t.tags" class="card__tags" />
            <p class="cg-muted card__meta">
              {{ t.status === 'registration' ? 'Inscreva-se pelo site' : `${t.player_count} jogadores` }}
            </p>
            <div v-if="t.tournament_entries[0]" class="card__champ">
              <PlayerName :name="t.tournament_entries[0].name" :commander="t.tournament_entries[0].commander ?? undefined" size="sm">
                <template #tags><UIcon name="ic:round-emoji-events" class="size-5 text-magia" aria-label="Campeão" /></template>
              </PlayerName>
            </div>
          </NuxtLink>
        </div>
        <CgPager v-model:page="group.pager.page" :total="group.pager.total" :page-size="group.pager.pageSize" standalone />
      </section>

      <p v-if="canOrganize" class="cg-on-casa-muted note">
        <template v-if="cloud.enabled.value && cloud.isOrganizer.value">
          Os torneios ficam salvos neste navegador e são enviados ao histórico online automaticamente (sem internet, quando a
          conexão voltar). Um torneio criado em outro computador é baixado para cá quando você o abre.
        </template>
        <template v-else-if="cloud.enabled.value">
          Os torneios criados aqui ficam salvos apenas neste navegador até um organizador <NuxtLink to="/conta" class="underline">entrar</NuxtLink>;
          aí passam a ser enviados ao histórico online.
        </template>
        <template v-else>
          Eventos online não configurados: os dados ficam salvos apenas neste navegador (localStorage). Use “Exportar backup” nas
          regras do torneio para guardar ou levar para outro computador.
        </template>
      </p>
    </template>

    <!-- Jogadores -->
    <section v-else-if="tab === 'players' && !error && !loading" class="cg-block">
      <div class="cg-block__head">
        <h2 class="cg-h2">Jogadores<template v-if="tagFilter.active.value"> · {{ tagFilter.label.value }}</template> · {{ allPlayers.length }}</h2>
        <UInput v-model="search" icon="ic:round-search" placeholder="Buscar jogador" />
      </div>
      <div class="scroll">
        <table class="cg-table">
          <thead>
            <tr>
              <SortTh v-model:sort="playerSort" label="Jogador" sort-key="name" first-dir="asc" />
              <SortTh v-model:sort="playerSort" label="Torneios" sort-key="tournaments" num />
              <SortTh v-model:sort="playerSort" label="Títulos" sort-key="titles" num />
              <SortTh v-model:sort="playerSort" label="Top cuts" sort-key="top_cuts" num />
              <SortTh v-model:sort="playerSort" label="V-E-D" sort-key="record" num title="Vitórias-Empates-Derrotas, incluindo o top cut" />
              <SortTh v-model:sort="playerSort" label="Vitórias" sort-key="win_rate" num title="Mesas vencidas / mesas jogadas, incluindo o top cut" />
              <SortTh v-model:sort="playerSort" label="Último" sort-key="last_played" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in playerPager.pageItems" :key="p.id">
              <td><NuxtLink :to="withTag(`/jogador/${p.id}`)" class="link">{{ p.name }}</NuxtLink></td>
              <td class="num">{{ p.tournaments }}</td>
              <td class="num">{{ p.titles || '—' }}</td>
              <td class="num">{{ p.top_cuts || '—' }}</td>
              <td class="num">{{ p.wins }}-{{ p.draws }}-{{ p.losses }}</td>
              <td class="num">{{ pct(p.wins, p.matches) }}</td>
              <td class="cg-num">{{ p.last_played ? formatDate(p.last_played) : '' }}</td>
            </tr>
          </tbody>
        </table>
        <p v-if="!filteredPlayers.length" class="cg-block__body cg-muted">Nenhum jogador encontrado.</p>
      </div>
      <CgPager v-model:page="playerPager.page" :total="playerPager.total" :page-size="playerPager.pageSize" />
    </section>

    <!-- Comandantes -->
    <section v-else-if="tab === 'commanders' && !error && !loading" class="cg-block">
      <div class="cg-block__head">
        <h2 class="cg-h2">Comandantes<template v-if="tagFilter.active.value"> · {{ tagFilter.label.value }}</template> · {{ allCommanders.length }}</h2>
        <UInput v-model="search" icon="ic:round-search" placeholder="Buscar comandante" />
      </div>
      <div class="scroll">
        <table class="cg-table">
          <thead>
            <tr>
              <SortTh v-model:sort="commanderSort" label="Comandante" sort-key="commander" first-dir="asc" />
              <SortTh v-model:sort="commanderSort" label="Decks" sort-key="entries" num />
              <SortTh v-model:sort="commanderSort" label="Jogadores" sort-key="players" num />
              <SortTh v-model:sort="commanderSort" label="Títulos" sort-key="titles" num />
              <SortTh v-model:sort="commanderSort" label="Top cuts" sort-key="top_cuts" num />
              <SortTh v-model:sort="commanderSort" label="Vitórias" sort-key="win_rate" num title="Mesas vencidas / mesas jogadas, incluindo o top cut" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in commanderPager.pageItems" :key="c.commander">
              <td class="cmd">
                <NuxtLink :to="withTag(commanderPath(c.commander))" class="cmd__link">
                  <PlayerName :name="commanderLabel(c.commander)" :commander="c.commander" :sub="false" size="sm" />
                </NuxtLink>
              </td>
              <td class="num">{{ c.entries }}</td>
              <td class="num">{{ c.players }}</td>
              <td class="num">{{ c.titles || '—' }}</td>
              <td class="num">{{ c.top_cuts || '—' }}</td>
              <td class="num">{{ c.wins }}/{{ c.matches }} · {{ pct(c.wins, c.matches) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-if="!filteredCommanders.length" class="cg-block__body cg-muted">Nenhum comandante encontrado.</p>
      </div>
      <CgPager v-model:page="commanderPager.page" :total="commanderPager.total" :page-size="commanderPager.pageSize" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { commanderPath } from '~/domain/commanderStats'
import { commanderLabel } from '~/domain/commanders'
import { eventCardLinks, mergeEventRows, type EventRow } from '~/domain/eventList'
import { collectTags } from '@countergamehouse/libs/evento/tags'
import { PLAYER_SORT, COMMANDER_SORT, sortCommanders, sortPlayers } from '~/domain/statsSort'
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
interface CommanderStats {
  commander: string
  entries: number
  players: number
  titles: number
  top_cuts: number
  matches: number
  wins: number
}

const sb = useSupabase()
const cloud = useCloudSync()
const toast = useToast()
const { tournaments: localTournaments, importBackup } = useTournaments()
/** Organiza (ou o app está só neste navegador, ou já há torneios criados aqui): cria, restaura e exclui. */
const canOrganize = computed(() => !cloud.enabled.value || cloud.isOrganizer.value || localTournaments.value.length > 0)

const tabs = [
  { label: 'Torneios', icon: 'ic:round-emoji-events', value: 'tournaments' },
  { label: 'Jogadores', icon: 'ic:round-people', value: 'players' },
  { label: 'Comandantes', icon: 'ic:round-style', value: 'commanders' },
]
// A aba fica na URL (?aba=jogadores), para o "voltar" das páginas de jogador e comandante.
const TAB_QUERY: Record<string, string> = { tournaments: 'torneios', players: 'jogadores', commanders: 'comandantes' }
const route = useRoute()
const router = useRouter()
// Sem o histórico online só há a lista de torneios (deste navegador).
const tabFromQuery = () => (sb && Object.keys(TAB_QUERY).find(k => TAB_QUERY[k] === route.query.aba)) || 'tournaments'
const tab = ref(tabFromQuery())
const search = ref('')
watch(tab, (value) => {
  search.value = ''
  router.replace({ query: { ...route.query, aba: value === 'tournaments' ? undefined : TAB_QUERY[value] } })
})
watch(() => route.query.aba, () => { tab.value = tabFromQuery() })

// Recarrega ao entrar/sair: organizadores também veem torneios em andamento.
const { data, pending, error: fetchError, refresh } = useAsyncData(
  'eventos',
  async () => {
    if (!sb) return { tournaments: [], players: [], commanders: [] }
    const [tournaments, players, commanders] = await Promise.all([
      sb.from('tournaments')
        .select('id, name, date, status, player_count, created_at, tags:data->settings->tags, tournament_entries(name, commander)')
        .eq('tournament_entries.champion', true)
        .order('date', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false }),
      sb.from('player_stats').select('*').order('tournaments', { ascending: false }).order('name'),
      sb.from('commander_stats').select('*').order('entries', { ascending: false }).order('commander'),
    ])
    const failed = tournaments.error ?? players.error ?? commanders.error
    if (failed) throw new Error(failed.message)
    return {
      tournaments: tournaments.data as EventRow[],
      players: players.data as PlayerStats[],
      commanders: commanders.data as CommanderStats[],
    }
  },
  { server: false, watch: [() => cloud.session.value?.user.id, () => cloud.isOrganizer.value] },
)
const error = computed(() => fetchError.value?.message ?? taggedError.value?.message)

// ---------- tags ----------
const tagFilter = useTagFilter()
const { withTag } = tagFilter
const catalog = useTagCatalog()
/** Toda tag já usada, mesmo que os torneios dela tenham sido excluídos. */
const availableTags = computed(() => collectTags([catalog.tags.value, ...rows.value.map(t => t.tags)]))
/** Com tags escolhidas, as estatísticas vêm do banco só com os torneios que passam no filtro. */
const { data: tagged, pending: taggedPending, error: taggedError } = useAsyncData(
  () => `eventos-tag-${tab.value === 'tournaments' ? '' : tagFilter.cacheKey.value}`,
  async () => {
    // Na aba Torneios o filtro é só na lista (já carregada): nada a buscar.
    if (!sb || !tagFilter.active.value || tab.value === 'tournaments') return null
    const [players, commanders] = await Promise.all([
      sb.rpc('player_stats_for', tagFilter.rpcArgs.value).order('tournaments', { ascending: false }).order('name'),
      sb.rpc('commander_stats_for', tagFilter.rpcArgs.value).order('entries', { ascending: false }).order('commander'),
    ])
    const failed = players.error ?? commanders.error
    if (failed) throw new Error(failed.message)
    return { players: players.data as PlayerStats[], commanders: commanders.data as CommanderStats[] }
  },
  { server: false, watch: [tagFilter.cacheKey, tab] },
)
const loading = computed(() => !error.value && (pending.value || (tagFilter.active.value && tab.value !== 'tournaments' && taggedPending.value)))
const allPlayers = computed(() => (tagFilter.active.value ? tagged.value?.players : data.value?.players) ?? [])
const allCommanders = computed(() => (tagFilter.active.value ? tagged.value?.commanders : data.value?.commanders) ?? [])

const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Os do site mais os deste navegador ainda não enviados (ou com mudanças a enviar, que valem as daqui). */
const rows = computed(() => mergeEventRows(data.value?.tournaments ?? [], localTournaments.value, cloud.isPending))
const cloudIds = computed(() => new Set((data.value?.tournaments ?? []).map(t => t.id)))
// Excluído aqui com a exclusão ainda pendente: já some da lista.
const allTournaments = computed(() => rows.value.filter(t => !cloud.isDeleting(t.id) && tagFilter.matches(t.tags)))

/** O cartão abre a página pública; o torneio que ainda não está no site (só neste navegador) não tem uma. */
function cardLink(id: string) {
  return eventCardLinks(id, { onSite: cloudIds.value.has(id), organizer: cloud.isOrganizer.value }).open
}
/** Botão "Gerenciar" do cartão (só organizadores, e só quando o cartão abre a página pública). */
function manageLink(id: string) {
  return eventCardLinks(id, { onSite: cloudIds.value.has(id), organizer: cloud.isOrganizer.value }).manage
}
function openManage(id: string) {
  const to = manageLink(id)
  if (to) void navigateTo(to)
}

async function importFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const t = importBackup(await file.text())
    toast.add({ title: 'Backup restaurado', description: t.settings.name, color: 'success' })
  }
  catch (e) {
    toast.add({ title: 'Não foi possível restaurar', description: (e as Error).message, color: 'error' })
  }
  finally {
    input.value = ''
  }
}
const groupPagers = [
  // Todas as seções em ordem de data decrescente (a de `mergeEventRows`).
  { title: 'Inscrições abertas', pager: reactive(usePaged(() => allTournaments.value.filter(t => t.status === 'registration'), 12)) },
  { title: 'Acontecendo agora', pager: reactive(usePaged(() => allTournaments.value.filter(t => t.status === 'swiss' || t.status === 'top'), 12)) },
  { title: 'Encerrados', pager: reactive(usePaged(() => allTournaments.value.filter(t => t.status === 'finished'), 12)) },
]
const groups = computed(() => groupPagers.filter(g => g.pager.total))

// Ordem escolhida pelo cabeçalho; começa na mesma do banco (mais torneios / mais decks).
const playerSort = ref({ ...PLAYER_SORT })
const commanderSort = ref({ ...COMMANDER_SORT })
const filteredPlayers = computed(() => {
  const q = normalize(search.value.trim())
  return sortPlayers(allPlayers.value.filter(p => !q || normalize(p.name).includes(q)), playerSort.value)
})
const filteredCommanders = computed(() => {
  const q = normalize(search.value.trim())
  return sortCommanders(allCommanders.value.filter(c => !q || normalize(c.commander).includes(q)), commanderSort.value)
})
const playerPager = reactive(usePaged(filteredPlayers, 25))
const commanderPager = reactive(usePaged(filteredCommanders, 25))
// Ao reordenar, volta para a primeira página.
watch(playerSort, () => { playerPager.page = 1 })
watch(commanderSort, () => { commanderPager.page = 1 })

const pct = (wins: number, matches: number) => (matches ? `${Math.round((wins / matches) * 100)}%` : '—')
</script>

<style scoped>
.restore { cursor: pointer; }
.note { font: 500 13px/1.5 var(--f-sans); }
.empty { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.group { display: flex; flex-direction: column; gap: 16px; }
.list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 22px; }
.card { display: flex; flex-direction: column; transition: transform .1s, box-shadow .1s; }
.card:hover { transform: translateY(-2px); box-shadow: 0 9px 0 var(--dark); }
.card__head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 18px 22px 0; }
.card__right { display: inline-flex; align-items: center; gap: 6px; }
.card__name { padding: 14px 22px 0; }
.card__tags { padding: 8px 22px 0; }
.card__meta { padding: 8px 22px 18px; }
.card__champ { display: flex; margin-top: auto; border-top: 2px solid var(--lilas); }
.scroll { overflow-x: auto; }
.cg-table { min-width: 720px; }
.num { text-align: right; font-family: var(--f-num); font-variant-numeric: tabular-nums; white-space: nowrap; }
.cg-table th.num { text-align: right; }
.cmd { padding: 0; min-width: 280px; }
.cmd :deep(.pn) { min-height: 48px; }
.cmd__link { display: flex; }
.cmd__link > :deep(.pn) { flex: 1; }
.cmd__link:hover :deep(.pn) { text-decoration: underline; }
.link { font-weight: 600; text-decoration: underline; text-decoration-color: var(--lilas); text-underline-offset: 3px; }
.link:hover { text-decoration-color: var(--magia); }
</style>
