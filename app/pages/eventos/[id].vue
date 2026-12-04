<template>
  <div v-if="t" class="cg-inner">
    <section class="cg-hero">
      <div class="cg-hero__main">
        <div class="cg-hero__chips">
          <NuxtLink to="/eventos" class="cg-chip cg-chip--ghost"><UIcon name="ic:round-arrow-back" />Eventos</NuxtLink>
          <span v-if="live" class="cg-chip cg-chip--y"><i class="cg-live" />Ao vivo · {{ round?.label }}</span>
          <span v-else class="cg-chip cg-chip--y">{{ t.status === 'registration' ? 'Inscrições abertas' : STATUS_LABEL[t.status] }}</span>
        </div>
        <h1 class="cg-h1">{{ t.settings.name }}</h1>
        <p class="cg-h1 cg-outline-y" aria-hidden="true">{{ formatDateTitle(t.settings.date) }}</p>
        <p class="cg-lede cg-hero__lede">
          {{ playerCount }} {{ playerCount === 1 ? 'jogador' : 'jogadores' }} · {{ t.settings.swissRounds }} rodadas de {{ t.settings.roundMinutes }} min{{ topLabel }}
        </p>
      </div>
      <div class="cg-hero__acts">
        <UButton size="lg" variant="outline" icon="ic:round-share" label="Compartilhar" @click="share" />
        <template v-if="cloud.isOrganizer.value">
          <UButton size="lg" variant="outline" icon="ic:round-edit" label="Abrir para editar" :loading="busy" @click="openHere" />
          <UButton size="lg" variant="outline" color="error" icon="ic:round-delete-forever" label="Excluir do site" :loading="busy" @click="deleteHere" />
        </template>
      </div>
    </section>

    <!-- Minha mesa -->
    <section v-if="myPod && round && t.status !== 'finished'" class="cg-block cg-block--yellow mine">
      <div class="mine__head">
        <span class="cg-kicker">Sua mesa · {{ round.label }}</span>
        <b class="mine__table cg-num">{{ myPod.bye ? 'Bye' : `Mesa ${myPod.table}` }}</b>
        <span v-if="!myPod.bye" class="mine__seat">Você joga em {{ mySeat }}º</span>
      </div>
    </section>

    <!-- Campeão -->
    <section v-if="champion" class="cg-block cg-block--yellow champion">
      <div class="champion__label">
        <UIcon name="ic:round-emoji-events" class="champion__icon" />
        <span class="cg-kicker">Campeão</span>
      </div>
      <NuxtLink :to="playerLink(champion)" class="champion__name">
        <PlayerName :player="champion" size="lg" />
      </NuxtLink>
    </section>

    <!-- Inscrição -->
    <section v-if="t.status === 'registration'" class="cg-block register">
      <div class="cg-block__head">
        <h2 class="cg-h2">{{ myRegistration ? 'Sua inscrição' : 'Inscrição' }}</h2>
        <span v-if="myRegistration" class="cg-chip cg-chip--ok"><UIcon name="ic:round-check" />Inscrito</span>
      </div>

      <div v-if="!cloud.session.value" class="cg-block__body register__cta">
        <p class="cg-muted">Entre ou crie sua conta para se inscrever. Seu nome e e-mail vêm do cadastro — nas próximas vezes, é só mandar a lista.</p>
        <UButton :to="`/conta?voltar=${encodeURIComponent(route.fullPath)}`" size="lg" icon="ic:round-login" label="Entrar ou criar conta" />
      </div>

      <form v-else class="cg-block__body space-y-4" @submit.prevent="register">
        <p class="cg-muted">
          Inscrevendo como <strong>{{ cloud.profile.value?.name ?? '…' }}</strong>
          ({{ cloud.session.value.user.email }}) · <NuxtLink to="/conta" class="underline">alterar nome</NuxtLink>
        </p>
        <div v-if="savedDeckList.total" class="saved">
          <p class="saved__title">
            <UIcon name="ic:round-history" />Usar uma lista que você já inscreveu
          </p>
          <button
            v-for="d in savedDeckList.visible"
            :key="d.key"
            type="button"
            class="saved__row"
            :class="{ 'saved__row--on': d.key === formDeckKey }"
            :aria-pressed="d.key === formDeckKey"
            @click="useSavedDeck(d)"
          >
            <PlayerName :name="commanderLabel(d.commander) || 'Sem comandante'" :commander="d.commander" :sub="savedDeckSub(d)" size="sm">
              <template #end>
                <UIcon v-if="d.key === formDeckKey" name="ic:round-check-circle" class="saved__check" />
              </template>
            </PlayerName>
          </button>
          <UButton
            v-if="savedDeckList.remaining"
            size="sm"
            variant="outline"
            icon="ic:round-expand-more"
            :label="`Mostrar mais (${Math.min(savedDeckList.step, savedDeckList.remaining)})`"
            class="saved__more"
            @click="savedDeckList.more()"
          />
        </div>
        <UFormField label="Lista do deck (formato MTG Arena)" help="No Moxfield/Archidekt: Export → MTG Arena. Inclua a seção “Commander”. A lista só fica pública quando o torneio terminar.">
          <UTextarea v-model="form.decklist" :rows="10" class="w-full font-mono text-xs" :placeholder="DECK_PLACEHOLDER" />
        </UFormField>
        <DeckCheck v-if="deck" :deck="deck" />
        <UFormField v-if="!deck?.commanders.length" label="Comandante" help="Quando a lista não identifica o comandante. Busque e escolha na lista do Scryfall; para partner ou Background, escolha os dois.">
          <CommanderPicker v-model="form.commander" />
        </UFormField>
        <div v-if="formCommander" class="preview">
          <PlayerName :name="cloud.profile.value?.name ?? ''" :commander="formCommander" />
        </div>
        <div class="flex flex-wrap justify-end gap-2 pt-2">
          <UButton v-if="myRegistration" variant="outline" color="error" icon="ic:round-cancel" label="Cancelar inscrição" :loading="saving" @click="withdraw" />
          <UButton
            type="submit"
            size="lg"
            :icon="myRegistration ? 'ic:round-save' : 'ic:round-how-to-reg'"
            :label="myRegistration ? 'Atualizar inscrição' : 'Inscrever-me'"
            :loading="saving"
            :disabled="!!deck?.errors.length || !cloud.profile.value"
          />
        </div>
      </form>
    </section>

    <section v-else-if="myRegistration && !myEntryId && t.status !== 'finished'" class="cg-block cg-block__body">
      <p class="cg-muted">Sua inscrição online foi recebida, mas ainda não entrou no torneio. Procure o organizador.</p>
    </section>

    <nav v-if="tabs.length > 1" class="cg-tabs" aria-label="Seções do torneio">
      <button v-for="item in tabs" :key="item.value" type="button" :class="{ on: tab === item.value }" @click="pickTab(item.value)">
        <UIcon :name="item.icon" class="size-4" />{{ item.label }}
      </button>
    </nav>

    <!-- Rodada atual -->
    <section v-if="tab === 'round' && round" class="rounds">
      <div class="round-head">
        <h2 class="cg-h2 cg-on-casa">{{ round.label }}</h2>
      </div>
      <div v-if="round.advancedIds?.length" class="cg-block cg-block--md">
        <div class="cg-block__head"><span class="cg-h3">Aguardando na final</span></div>
        <PlayerName v-for="pid in round.advancedIds" :key="pid" :player="byId(pid)" />
      </div>
      <div class="pods">
        <PodCard v-for="pod in sortedPods" :key="pod.table" :tournament="t" :pod="pod" :class="{ 'pod--mine': pod === myPod }" />
      </div>
    </section>

    <!-- Inscritos -->
    <section v-else-if="tab === 'players'" class="cg-block">
      <div class="cg-block__head">
        <h2 class="cg-h2">{{ t.status === 'registration' ? 'Inscritos' : 'Jogadores' }} · {{ playerCount }}</h2>
        <UButton v-if="listsPublic && withDeck" variant="outline" icon="ic:round-description" label="Baixar listas (.txt)" @click="downloadDecklists" />
      </div>
      <p v-if="!roster.length" class="cg-block__body cg-muted">Ninguém inscrito ainda.</p>
      <div v-for="r in roster" :key="r.key" class="prow" :class="{ 'prow--me': r.me }">
        <NuxtLink v-if="r.link" :to="r.link" class="prow__name"><PlayerName :name="r.name" :commander="r.commander" /></NuxtLink>
        <div v-else class="prow__name"><PlayerName :name="r.name" :commander="r.commander" /></div>
        <div class="prow__acts">
          <span v-if="r.rank" class="cg-tag cg-tag--line">{{ r.rank }}º</span>
          <UButton v-if="r.player?.decklist" size="xs" variant="outline" icon="ic:round-visibility" label="Lista" @click="() => { viewing = r.player ?? null }" />
        </div>
      </div>
      <p class="cg-block__foot">
        {{ listsPublic ? 'Listas publicadas com o fim do torneio.' : 'As listas ficam secretas até o fim do torneio.' }}
      </p>
    </section>

    <!-- Classificação -->
    <StandingsTable
      v-else-if="tab === 'standings'"
      :title="t.status === 'finished' ? 'Classificação do suíço' : `Classificação${lastSwiss ? ` · ${lastSwiss.label}` : ''}`"
      :standings="standings"
      :cut-line="t.status === 'swiss' ? cutSize : undefined"
      :champion-id="t.championId"
      :floor="t.settings.opponentWinFloor"
      :placement="t.settings.scoring.type === 'placement'"
    />

    <!-- Rodadas anteriores -->
    <section v-else-if="tab === 'rounds'" class="rounds">
      <section v-for="r in pastRounds" :key="r.number" class="rounds__round">
        <h2 class="cg-h2 cg-on-casa">{{ r.label }}</h2>
        <div class="pods pods--compact">
          <PodCard v-for="pod in r.pods" :key="pod.table" :tournament="t" :pod="pod" compact :class="{ 'pod--mine': myEntryId && pod.playerIds.includes(myEntryId) }" />
        </div>
      </section>
    </section>

    <p v-if="t.status !== 'finished'" class="cg-on-casa-muted note">
      Atualiza sozinho a cada {{ REFRESH_SECONDS }} s<template v-if="lastLoaded"> · última atualização às {{ lastLoaded }}</template>.
    </p>

    <UModal :open="!!viewing" :title="viewing ? `${viewing.name} — ${commanderLabel(viewing.commander) || 'lista'}` : ''" @update:open="v => { if (!v) viewing = null }">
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
      <p class="cg-h3">{{ pending ? 'Carregando…' : error ? 'Não foi possível carregar o torneio' : 'Torneio não encontrado' }}</p>
      <p v-if="error" class="cg-muted">{{ error }}</p>
      <UButton to="/eventos" label="Voltar aos eventos" />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { PublicPlayer, PublicTournament } from '~/domain/cloud'
import { listsArePublic } from '~/domain/cloud'
import { canonicalCommander } from '~/composables/useScryfallCommanders'
import { commanderLabel, splitCommanders } from '~/domain/commanders'
import { deckKey, savedDecks, type DeckUse, type SavedDeck } from '~/domain/deckHistory'
import { parseArenaDecklist } from '~/domain/decklist'
import { decklistsText } from '~/domain/exporters'
import { computeStandings } from '~/domain/standings'
import { effectiveTopCut } from '~/domain/topcut'
import { activePlayers, currentRound } from '~/domain/tournament'
import type { Pod, Tournament } from '~/domain/types'

const DECK_PLACEHOLDER = 'Commander\n1 Kinnan, Bonder Prodigy (IKO) 192\n\nDeck\n1 Arcane Signet (ELD) 331\n1 Sol Ring (C21) 263\n…'
const REFRESH_SECONDS = 15

interface Registered { player_id: string; name: string; commander: string | null }
interface MyRegistration { commander: string | null; decklist: string | null }

const route = useRoute()
const toast = useToast()
const sb = useSupabase()
const cloud = useCloudSync()
const id = computed(() => String(route.params.id))
const lastLoaded = ref('')

const { data, pending, error: fetchError, refresh } = useAsyncData(
  () => `evento-${id.value}`,
  async () => {
    if (!sb) return null
    const [tournament, entries, registered] = await Promise.all([
      sb.from('tournaments').select('data').eq('id', id.value).maybeSingle(),
      sb.from('tournament_entries').select('id, player_id').eq('tournament_id', id.value),
      sb.rpc('registered_players', { tid: id.value }),
    ])
    const failed = tournament.error ?? entries.error ?? registered.error
    if (failed) throw new Error(failed.message)
    if (!tournament.data) return null
    lastLoaded.value = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    return {
      // O documento público não tem e-mails (nem listas, antes do fim); para as telas, é um torneio como outro qualquer.
      tournament: (tournament.data as { data: PublicTournament }).data as Tournament,
      playerIds: Object.fromEntries((entries.data ?? []).map(e => [e.id, e.player_id])) as Record<string, string>,
      registered: (registered.data ?? []) as Registered[],
    }
  },
  { server: false, watch: [() => cloud.isOrganizer.value] },
)
const error = computed(() => fetchError.value?.message)
const t = computed(() => data.value?.tournament)

// Acompanhamento ao vivo: recarrega enquanto o torneio não termina e a página está visível.
const onVisible = () => {
  if (document.visibilityState === 'visible' && t.value && t.value.status !== 'finished') void refresh()
}
let poll: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  poll = setInterval(() => {
    if (document.visibilityState === 'visible' && t.value?.status !== 'finished' && !pending.value) void refresh()
  }, REFRESH_SECONDS * 1000)
  document.addEventListener('visibilitychange', onVisible)
})
onBeforeUnmount(() => {
  clearInterval(poll)
  document.removeEventListener('visibilitychange', onVisible)
})

// ---------- jogador logado ----------
const myPlayerId = computed(() => cloud.profile.value?.id)
const myEntryId = computed(() => {
  const me = myPlayerId.value
  if (!me || !t.value) return undefined
  return t.value.players.find(p => p.playerId === me || data.value?.playerIds[p.id] === me)?.id
})

const round = computed(() => (t.value ? currentRound(t.value) : undefined))
const live = computed(() => !!round.value && t.value?.status !== 'finished' && t.value?.status !== 'registration')
const myPod = computed<Pod | undefined>(() => (myEntryId.value ? round.value?.pods.find(p => p.playerIds.includes(myEntryId.value!)) : undefined))
const mySeat = computed(() => (myPod.value && myEntryId.value ? myPod.value.playerIds.indexOf(myEntryId.value) + 1 : 0))
const sortedPods = computed(() => {
  const pods = round.value?.pods ?? []
  return myPod.value ? [myPod.value, ...pods.filter(p => p !== myPod.value)] : pods
})

// ---------- inscrição ----------
const myRegistration = ref<MyRegistration | null>(null)
const form = reactive({ decklist: '', commander: '' })
const saving = ref(false)
const deck = computed(() => (form.decklist.trim() ? parseArenaDecklist(form.decklist) : null))
const formCommander = computed(() => (deck.value?.commanders.length ? deck.value.commanders.join(' + ') : form.commander.trim() || undefined))

async function loadMyRegistration() {
  myRegistration.value = null
  if (!sb || !myPlayerId.value) return
  const { data: row } = await sb.from('registrations').select('commander, decklist')
    .eq('tournament_id', id.value).eq('player_id', myPlayerId.value).maybeSingle()
  myRegistration.value = row as MyRegistration | null
  form.decklist = row?.decklist ?? ''
  form.commander = row?.decklist ? '' : row?.commander ?? ''
}
watch(myPlayerId, loadMyRegistration, { immediate: true })

// ---------- listas anteriores ----------
/** Inscrições do jogador logado com lista: do histórico (torneios encerrados) e as privadas (em andamento). */
const { data: myDeckUses } = useAsyncData(
  () => `minhas-listas-anteriores-${myPlayerId.value ?? ''}`,
  async (): Promise<DeckUse[]> => {
    if (!sb || !myPlayerId.value) return []
    const [past, current] = await Promise.all([
      sb.from('tournament_entries').select('tournament_id, commander, decklist, tournaments(name, date)')
        .eq('player_id', myPlayerId.value).not('decklist', 'is', null),
      sb.rpc('my_decklists'),
    ])
    const uses: DeckUse[] = []
    for (const e of (past.data ?? []) as unknown as { tournament_id: string; commander: string | null; decklist: string | null; tournaments: { name: string; date: string | null } | null }[])
      uses.push({ tournamentId: e.tournament_id, tournamentName: e.tournaments?.name ?? '', date: e.tournaments?.date ?? null, commander: e.commander, decklist: e.decklist })
    for (const m of (current.data ?? []) as { tournament_id: string; name: string; date: string | null; commander: string | null; decklist: string | null }[])
      uses.push({ tournamentId: m.tournament_id, tournamentName: m.name, date: m.date, commander: m.commander, decklist: m.decklist })
    return uses
  },
  { server: false, watch: [myPlayerId] },
)
/** Listas já usadas em outros torneios, da usada mais recentemente para a mais antiga. */
const myDecks = computed(() => savedDecks(myDeckUses.value ?? [], id.value))
const savedDeckList = reactive(useShowMore(myDecks, 3))
const formDeckKey = computed(() => (form.decklist.trim() ? deckKey(form.decklist) : ''))

/** Último torneio em que a lista foi inscrita: "Liga cEDH Novembro · 08/11/2026". */
function savedDeckSub(d: SavedDeck): string {
  const { name, date } = d.lastTournament
  return [name || 'Torneio sem nome', date ? formatDate(date) : ''].filter(Boolean).join(' · ')
}

function useSavedDeck(d: SavedDeck) {
  if (d.key === formDeckKey.value) return
  // Só pergunta se a lista do formulário foi digitada agora (não é a inscrição salva nem outra lista anterior).
  const typed = !!formDeckKey.value
    && formDeckKey.value !== (myRegistration.value?.decklist ? deckKey(myRegistration.value.decklist) : '')
    && !myDecks.value.some(s => s.key === formDeckKey.value)
  if (typed && !confirm('Trocar a lista que está no formulário por esta?')) return
  form.decklist = d.decklist
  form.commander = parseArenaDecklist(d.decklist).commanders.length ? '' : d.commander ?? ''
}

async function register() {
  if (!sb) return
  saving.value = true
  try {
    // Só nomes que o Scryfall reconhece como comandante, gravados com o nome oficial.
    const commander = await canonicalCommander(deck.value?.commanders.length ? deck.value.commanders : splitCommanders(form.commander))
    const { error: e } = await sb.rpc('register_for_tournament', {
      tid: id.value,
      commander: commander ?? null,
      decklist: form.decklist.trim() || null,
    })
    if (e) throw new Error(e.message)
    toast.add({ title: myRegistration.value ? 'Inscrição atualizada' : 'Inscrição feita!', description: t.value?.settings.name, color: 'success' })
    await Promise.all([loadMyRegistration(), refresh()])
  }
  catch (e) {
    toast.add({ title: 'Não foi possível salvar a inscrição', description: (e as Error).message, color: 'error' })
  }
  finally {
    saving.value = false
  }
}

async function withdraw() {
  if (!sb || !confirm('Cancelar sua inscrição neste torneio?')) return
  saving.value = true
  try {
    const { error: e } = await sb.rpc('withdraw_registration', { tid: id.value })
    if (e) throw new Error(e.message)
    toast.add({ title: 'Inscrição cancelada', color: 'success' })
    await Promise.all([loadMyRegistration(), refresh()])
  }
  catch (e) {
    toast.add({ title: 'Não foi possível cancelar', description: (e as Error).message, color: 'error' })
  }
  finally {
    saving.value = false
  }
}

// ---------- jogadores, classificação ----------
const listsPublic = computed(() => (t.value ? listsArePublic(t.value) : false))
const standings = computed(() => (t.value ? computeStandings(t.value) : []))
const rankOf = computed(() => new Map(standings.value.map(s => [s.player.id, s.rank])))
const byId = (pid: string) => t.value?.players.find(p => p.id === pid)
const playerLink = (p: PublicPlayer) => {
  const pid = p.playerId ?? data.value?.playerIds[p.id]
  return pid ? `/jogador/${pid}` : ''
}

/** Inscritos no torneio + inscrições online que o organizador ainda não sincronizou. */
const roster = computed(() => {
  if (!t.value) return []
  const rows = t.value.players.map((p) => {
    const pid = p.playerId ?? data.value?.playerIds[p.id]
    return {
      key: p.id,
      name: p.name,
      commander: p.commander,
      link: pid ? `/jogador/${pid}` : '',
      rank: t.value!.rounds.length ? rankOf.value.get(p.id) : undefined,
      player: p as PublicPlayer,
      me: !!myPlayerId.value && pid === myPlayerId.value,
      pid,
    }
  })
  const known = new Set(rows.map(r => r.pid).filter(Boolean))
  for (const r of data.value?.registered ?? []) {
    if (known.has(r.player_id)) continue
    rows.push({
      key: r.player_id, name: r.name, commander: r.commander ?? undefined, link: `/jogador/${r.player_id}`,
      rank: undefined, player: undefined as unknown as PublicPlayer, me: r.player_id === myPlayerId.value, pid: r.player_id,
    })
  }
  return t.value.rounds.length ? rows.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999)) : rows
})
const playerCount = computed(() => roster.value.length)
const withDeck = computed(() => t.value?.players.filter(p => p.decklist).length ?? 0)

const pastRounds = computed(() => {
  if (!t.value) return []
  const rounds = t.value.status === 'finished' ? t.value.rounds : t.value.rounds.slice(0, -1)
  return [...rounds].reverse()
})
const lastSwiss = computed(() => t.value?.rounds.filter(r => r.stage === 'swiss').at(-1))
const cutSize = computed(() => (t.value ? effectiveTopCut(t.value.settings.topCut, activePlayers(t.value).length) || undefined : undefined))
const champion = computed(() => t.value?.players.find(p => p.id === t.value?.championId))
const topLabel = computed(() => (t.value?.settings.topCut ? ` · top ${t.value.settings.topCut}` : ''))

const tabs = computed(() => {
  const list: { label: string; icon: string; value: string }[] = []
  if (live.value) list.push({ label: 'Rodada', icon: 'ic:round-table-restaurant', value: 'round' })
  if (t.value?.rounds.length) list.push({ label: 'Classificação', icon: 'ic:round-leaderboard', value: 'standings' })
  if (pastRounds.value.length) list.push({ label: t.value?.status === 'finished' ? 'Rodadas' : 'Anteriores', icon: 'ic:round-history', value: 'rounds' })
  list.push({ label: t.value?.status === 'registration' ? 'Inscritos' : listsPublic.value ? 'Jogadores e listas' : 'Jogadores', icon: 'ic:round-people', value: 'players' })
  return list
})
const tab = ref('')
/** Até o jogador escolher uma aba, segue a mais importante do momento (ex.: "Rodada" quando começa). */
const pickedTab = ref(false)
watch(tabs, (list) => {
  if (!pickedTab.value || !list.some(i => i.value === tab.value)) tab.value = list[0]?.value ?? 'players'
}, { immediate: true })
function pickTab(value: string) {
  tab.value = value
  pickedTab.value = true
}

const viewing = ref<PublicPlayer | null>(null)

function downloadDecklists() {
  downloadFile(`${slugify(t.value!.settings.name)}-${t.value!.settings.date}-listas.txt`, decklistsText(t.value!.players), 'text/plain')
}

async function copyDecklist() {
  if (viewing.value?.decklist) await navigator.clipboard.writeText(viewing.value.decklist)
  toast.add({ title: 'Lista copiada', color: 'success' })
}

async function share() {
  const url = window.location.href
  if (navigator.share) {
    try {
      await navigator.share({ title: t.value!.settings.name, url })
      return
    }
    catch { /* cancelado: copia */ }
  }
  await navigator.clipboard.writeText(url)
  toast.add({ title: 'Link copiado', description: url, color: 'success' })
}

// ---------- organizador ----------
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
  if (!confirm(`Excluir “${t.value!.settings.name}” do site e deste navegador?\n\nSomem o histórico, a página pública, as inscrições e as listas dos jogadores, as mesas e os resultados deste torneio. Esta ação não pode ser desfeita.`)) return
  busy.value = true
  try {
    await cloud.deleteFromCloud(id.value)
    toast.add({ title: 'Torneio excluído do site', color: 'success' })
    navigateTo('/eventos')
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
.note { font: 500 13px/1.5 var(--f-sans); }

.mine { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 24px; padding: 20px 24px; }
.mine__head { display: flex; flex-direction: column; gap: 4px; }
.mine__table { font: 400 56px/1 var(--f-display); text-transform: uppercase; }
.mine__seat { font: 600 16px/1.2 var(--f-sans); }

.champion { display: flex; flex-wrap: wrap; align-items: stretch; }
.champion__label { display: flex; flex-direction: column; justify-content: center; gap: 6px; padding: 18px 24px; border-right: var(--borda); }
.champion__icon { width: 40px; height: 40px; }
.champion__name { flex: 1 1 320px; display: flex; }
.champion__name :deep(.pn) { flex: 1; background: var(--branco); }

.register { max-width: 860px; }
.register__cta { display: flex; flex-direction: column; align-items: flex-start; gap: 14px; }
.saved { display: flex; flex-direction: column; gap: 8px; }
.saved__title { display: flex; align-items: center; gap: 6px; margin: 0; font: 600 14px/1.3 var(--f-sans); }
.saved__row { display: flex; width: 100%; padding: 0; border: 2px solid var(--lilas); border-radius: 14px; overflow: hidden; background: var(--branco); text-align: left; cursor: pointer; }
.saved__row > :deep(.pn) { flex: 1; }
.saved__row:hover, .saved__row:focus-visible { border-color: var(--dark); }
.saved__row--on { border-color: var(--dark); box-shadow: 0 0 0 3px var(--amarelo); }
.saved__check { width: 22px; height: 22px; color: var(--verde); }
.saved__more { align-self: flex-start; }
.preview { display: flex; margin: 4px -24px 0; border-top: 2px solid var(--lilas); }

.round-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
.rounds { display: flex; flex-direction: column; gap: 22px; }
.rounds__round { display: flex; flex-direction: column; gap: 14px; }
.pods { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 360px), 1fr)); gap: 22px; align-items: start; }
.pods--compact { grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); }
.pod--mine { outline: 5px solid var(--amarelo); outline-offset: 3px; }

.prow { display: flex; align-items: stretch; border-bottom: 2px solid var(--lilas); }
.prow--me { background: #FFF6CC; }
.prow__name { flex: 1 1 auto; min-width: 0; display: flex; }
.prow__name :deep(.pn) { flex: 1; }
a.prow__name:hover :deep(.pn__nm) { text-decoration: underline; }
.prow__acts { flex: none; display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 8px 16px; }

@media (max-width: 720px) {
  .mine__table { font-size: 44px; }
}
</style>
