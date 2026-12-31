<template>
  <div v-if="t" class="cg-inner">
    <!-- No celular o topo fica enxuto (só o nome e os botões), para a "Sua mesa" caber na tela. -->
    <section class="cg-hero ev-hero" :class="{ 'ev-hero--bare': live && !t.settings.tags?.length }">
      <div class="cg-hero__main">
        <div class="cg-hero__chips">
          <NuxtLink to="/eventos" class="cg-chip cg-chip--ghost ev-wide"><UIcon name="ic:round-arrow-back" />Eventos</NuxtLink>
          <span v-if="live" class="cg-chip cg-chip--y ev-wide"><i class="cg-live" />Ao vivo · {{ round?.label }}</span>
          <span v-else class="cg-chip cg-chip--y">{{ t.status === 'registration' ? 'Inscrições abertas' : STATUS_LABEL[t.status] }}</span>
          <CgTags :tags="t.settings.tags" ghost />
        </div>
        <h1 class="cg-h1 ev-hero__name">{{ t.settings.name }}</h1>
        <p class="cg-h1 cg-outline-y ev-wide" aria-hidden="true">{{ formatDateTitle(t.settings.date) }}</p>
        <p class="cg-lede cg-hero__lede ev-wide">
          {{ playerCount }} {{ playerCount === 1 ? 'jogador' : 'jogadores' }} · {{ roundsSummary(t) }}{{ topLabel }}
        </p>
      </div>
      <div class="cg-hero__acts ev-hero__acts">
        <!-- No celular, só os ícones. -->
        <UButton size="lg" variant="outline" icon="ic:round-share" :aria-label="shareLabel" :title="shareLabel" @click="share">
          <span class="ev-act__label">{{ shareLabel }}</span>
        </UButton>
        <!-- Única diferença para o organizador nas páginas públicas: o acesso à página de organizador. -->
        <UButton v-if="cloud.isOrganizer.value" :to="`/torneio/${t.id}`" size="lg" icon="ic:round-settings" aria-label="Gerenciar" title="Gerenciar">
          <span class="ev-act__label">Gerenciar</span>
        </UButton>
      </div>
    </section>

    <!-- Minha mesa -->
    <section v-if="myPod && round && t.status !== 'finished'" class="cg-block cg-block--yellow mine">
      <div class="mine__head">
        <span class="cg-kicker">Sua mesa · {{ round.label }}</span>
        <b class="mine__table cg-num">{{ podTitle(myPod) }}</b>
        <span v-if="!myPod.bye" class="mine__seat">Você joga em {{ mySeat }}º</span>
      </div>
      <!-- Os jogadores lançam o resultado da mesa; sem contestação, vale sem o organizador. -->
      <MyTableReport
        v-if="live && !myPod.bye && myEntryId"
        :tournament="t"
        :round="round"
        :pod="myPod"
        :my-entry-id="myEntryId"
        :reports="myTableReports"
        :result-kind="resultKindFor(t, round)"
        :busy="reporting"
        @submit="sendResult"
        @withdraw="withdrawResult"
      />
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
        <h2 class="cg-h2">{{ playoffsEvent ? (myEntryId ? 'Sua lista' : 'Jogadores inscritos pelo organizador') : myRegistration ? 'Sua inscrição' : 'Inscrição' }}</h2>
        <span v-if="myRegistration || (playoffsEvent && myEntryId)" class="cg-chip cg-chip--ok"><UIcon name="ic:round-check" />Inscrito</span>
      </div>

      <div v-if="!cloud.session.value" class="cg-block__body register__cta">
        <p v-if="playoffsEvent" class="cg-muted">
          Neste Playoffs, os 8 jogadores foram inscritos pelo organizador. Se você é um deles, entre com a conta do e-mail que
          deu ao organizador para mandar a sua lista. Ela fica secreta até o fim do torneio, para todos.
        </p>
        <p v-else class="cg-muted">Entre ou crie sua conta para se inscrever. Seu nome e e-mail vêm do cadastro — nas próximas vezes, é só mandar a lista.</p>
        <UButton :to="`/conta?voltar=${encodeURIComponent(route.fullPath)}`" size="lg" icon="ic:round-login" label="Entrar ou criar conta" />
      </div>

      <!-- Playoffs: só os 8 inscritos pelo organizador mandam a lista; quem não está entre eles não se inscreve. -->
      <div v-else-if="playoffsEvent && !myEntryId" class="cg-block__body">
        <p class="cg-muted">
          Neste Playoffs, os 8 jogadores foram inscritos pelo organizador, e a sua conta
          ({{ cloud.session.value.user.email }}) não está entre eles. Se você vai jogar, peça ao organizador para usar este
          e-mail na sua inscrição e volte aqui para mandar a lista.
        </p>
      </div>

      <form v-else class="cg-block__body space-y-4" @submit.prevent="register">
        <p v-if="playoffsEvent" class="cg-muted">
          Você foi inscrito pelo organizador. Mande ou troque a lista que vai jogar até a rodada 1 ser pareada: ela fica secreta
          até o fim do torneio, para todos, inclusive o organizador.
        </p>
        <p class="cg-muted">
          {{ playoffsEvent ? 'Mandando a lista como' : 'Inscrevendo como' }} <strong>{{ cloud.profile.value?.name ?? '…' }}</strong>
          ({{ cloud.session.value.user.email }}) · <NuxtLink to="/conta" class="underline">alterar nome</NuxtLink>
        </p>
        <p v-if="required.length" class="register__rule"><UIcon name="ic:round-rule" />{{ requirementsSentence(required) }}</p>
        <UFormField v-if="myDecks.length" label="Usar uma lista que você já inscreveu" help="A lista escolhida aparece no campo abaixo; confira ou edite antes de se inscrever.">
          <USelectMenu
            v-model="selectedDeckKey"
            :items="savedDeckItems"
            value-key="value"
            :filter-fields="['label', 'description']"
            :search-input="{ placeholder: 'Buscar por comandante ou torneio' }"
            icon="ic:round-history"
            size="lg"
            class="w-full"
          >
            <template #default="{ ui }">
              <span v-if="selectedDeck" class="saved__pick">
                <b>{{ commanderLabel(selectedDeck.commander) || 'Sem comandante' }}</b>
                <span class="cg-muted">{{ savedDeckSub(selectedDeck) }}</span>
              </span>
              <span v-else :class="ui.placeholder()">Escolha uma lista anterior</span>
            </template>
          </USelectMenu>
        </UFormField>
        <DeckUrlField
          ref="deckUrlField"
          v-model="form.deckUrl"
          :help="`${required.includes('decklist') ? 'O' : 'Opcional: o'} endereço do seu deck no site onde ele está cadastrado (Moxfield, Archidekt, LigaMagic…), para os outros jogadores verem o deck com as cartas. Como a lista, só fica público quando o torneio terminar. Do Moxfield e do Archidekt, “Importar lista” preenche a lista abaixo.`"
          @imported="form.decklist = $event"
        />
        <UFormField label="Lista do deck (MTG Arena ou texto simples)" :required="needs('decklist')">
          <template #help>
            <b v-if="needs('decklist')" class="req">* {{ REQUIRED_HINTS.decklist }}</b>
            Importe pelo link acima (Moxfield, Archidekt) ou cole a lista exportada: no Moxfield/Archidekt, Export → MTG Arena ou texto simples; na LigaMagic, abra o deck, clique em Exportar → Magic Arena (MTGA) e copie o texto. Uma carta por linha (“1 Sol Ring”), com o nome em português ou inglês; inclua a seção “Commander”. Exatamente 100 cartas contando o(s) comandante(s), ou 101 com companion.<template v-if="!needs('decklist')"> Em branco: sem lista.</template> A lista só fica pública quando o torneio terminar.
          </template>
          <template #hint>
            <CgPasteButton empty-hint="Copie a lista no site do deck e tente de novo." @paste="pasteDecklist" />
          </template>
          <DeckTextarea v-model="form.decklist" :issues="deck?.lineIssues" :placeholder="DECK_PLACEHOLDER" />
        </UFormField>
        <DeckCheck v-if="deck" :deck="deck" />
        <UFormField v-if="!deck?.commanders.length" label="Comandante" :required="needs('commander')">
          <template #help>
            <b v-if="needs('commander')" class="req">* {{ REQUIRED_HINTS.commander }}</b>
            Quando a lista não identifica o comandante. Busque e escolha na lista do Scryfall; para partner ou Background, escolha os dois.
          </template>
          <CommanderPicker v-model="form.commander" />
        </UFormField>
        <div v-if="formCommander" class="preview">
          <PlayerName :name="cloud.profile.value?.name ?? ''" :commander="formCommander" />
        </div>
        <p v-if="missing.length && !checkingNames" class="register__missing" role="status">{{ missingSentence(missing) }}</p>
        <div class="flex flex-wrap justify-end gap-2 pt-2">
          <UButton v-if="myRegistration && !playoffsEvent" variant="outline" color="error" icon="ic:round-cancel" label="Cancelar inscrição" :loading="saving" @click="withdraw" />
          <UButton
            type="submit"
            size="lg"
            :icon="myRegistration ? 'ic:round-save' : playoffsEvent ? 'ic:round-send' : 'ic:round-how-to-reg'"
            :label="playoffsEvent ? (myRegistration ? 'Atualizar lista' : 'Enviar lista') : myRegistration ? 'Atualizar inscrição' : 'Inscrever-me'"
            :loading="saving"
            :disabled="!!deck?.errors.length || checkingNames || !deckUrlCheck.ok || !cloud.profile.value || !!missing.length"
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
        <PodCard v-for="pod in sortedPods" :key="pod.table" :tournament="t" :pod="pod" :records="records.get(round.number)" :class="{ 'pod--mine': pod === myPod }" />
      </div>
    </section>

    <!-- Inscritos -->
    <section v-else-if="tab === 'players'" class="cg-block" :style="{ '--rank-ch': rankDigits + 1 }">
      <div class="cg-block__head">
        <h2 class="cg-h2">{{ t.status === 'registration' ? 'Inscritos' : 'Jogadores' }} · {{ playerCount }}</h2>
        <UButton v-if="listsPublic && withDeck" variant="outline" icon="ic:round-description" label="Baixar listas (.txt)" @click="downloadDecklists" />
      </div>
      <p v-if="!roster.length" class="cg-block__body cg-muted">Ninguém inscrito ainda.</p>
      <div v-for="r in roster" :key="r.key" class="prow" :class="{ 'prow--me': r.me }">
        <NuxtLink v-if="r.link" :to="r.link" class="prow__name"><PlayerName :name="r.name" :commander="r.commander" /></NuxtLink>
        <div v-else class="prow__name"><PlayerName :name="r.name" :commander="r.commander" /></div>
        <!-- Colunas de largura fixa: a arte de todas as linhas termina no mesmo ponto. -->
        <div v-if="rankDigits || listsPublic" class="prow__acts">
          <span v-if="rankDigits" class="cg-tag cg-tag--line prow__rank" :class="{ invisible: !r.rank }">{{ r.rank }}º</span>
          <template v-if="listsPublic">
            <DeckListButton :available="!!(r.player?.decklist || r.player?.deckUrl)" @open="viewing = r.player ?? null" />
          </template>
        </div>
      </div>
      <p class="cg-block__foot">
        {{ listsPublic ? 'Listas publicadas com o fim do torneio.' : commandersPublic ? 'As listas ficam secretas até o fim do torneio.' : 'Os comandantes aparecem quando a 1ª rodada for sorteada. As listas ficam secretas até o fim do torneio.' }}
      </p>
    </section>

    <!-- Classificação -->
    <StandingsTable
      v-else-if="tab === 'standings'"
      :title="t.status === 'finished' ? 'Classificação final' : `Classificação${lastSwiss ? ` · ${lastSwiss.label}` : ''}`"
      :standings="standings"
      :cut-line="t.status === 'swiss' ? cutSize : finalCutLine(t)"
      :champion-id="t.championId"
      :finalists="t.status === 'finished' ? finalistIds(t) : undefined"
      :final="t.status === 'finished' && !!finalCutLine(t)"
      :playoffs="isPlayoffs(t)"
      :consolation-winner="consolationWinnerId(t)"
      :floor="t.settings.opponentWinFloor"
      :placement="t.settings.scoring.type === 'placement'"
    />

    <!-- Rodadas anteriores -->
    <section v-else-if="tab === 'rounds'" class="rounds">
      <section v-for="r in pastRounds" :key="r.number" class="rounds__round">
        <h2 class="cg-h2 cg-on-casa">{{ r.label }}</h2>
        <div class="pods pods--compact">
          <PodCard v-for="pod in r.pods" :key="pod.table" :tournament="t" :pod="pod" :records="records.get(r.number)" compact :class="{ 'pod--mine': myEntryId && pod.playerIds.includes(myEntryId) }" />
        </div>
      </section>
    </section>

    <p v-if="t.status !== 'finished'" class="cg-on-casa-muted note">
      {{ isLive(id) ? 'Atualiza sozinho, ao vivo' : `Atualiza sozinho a cada ${POLL_FALLBACK_MS / 1000} s` }}<template v-if="lastLoaded"> · última atualização às {{ lastLoaded }}</template>.
    </p>

    <DeckListModal
      :open="!!viewing"
      :title="viewing ? `${viewing.name} — ${commanderLabel(viewing.commander) || 'lista'}` : ''"
      :decklist="viewing?.decklist"
      :deck-url="viewing?.deckUrl"
      @update:open="v => { if (!v) viewing = null }"
    />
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
import { commandersArePublic, listsArePublic } from '~/domain/cloud'
import { missingRequirements, missingSentence, REQUIRED_HINTS, requirementsOf, requirementsSentence, type Requirement } from '~/domain/requirements'
import { canonicalCommander } from '~/composables/useScryfallCommanders'
import { commanderLabel, splitCommanders } from '~/domain/commanders'
import { deckKey, savedDecks, type DeckUse, type SavedDeck } from '~/domain/deckHistory'
import { parseArenaDecklist } from '~/domain/decklist'
import { useDeckNameCheck } from '~/composables/useCardNames'
import { checkDeckUrl, looksLikeDeckUrl, normalizeDeckUrl } from '~/domain/deckUrl'
import { importableLink, parseDeckLink } from '~~/supabase/functions/_shared/importar-deck'
import { decklistsText } from '~/domain/exporters'
import { consolationWinnerId, finalCutLine, finalistIds, finalStandings, recordsBeforeRounds } from '~/domain/standings'
import { isPlayoffs } from '~/domain/playoffs'
import { coalesce, pollDue, POLL_FALLBACK_MS, type LiveTable } from '~/domain/liveSync'
import type { ResultReport } from '~/domain/resultReports'
import { currentRound, podTitle, resultKindFor, roundsSummary, topCutSize } from '~/domain/tournament'
import type { Pod, PodResult, Tournament } from '~/domain/types'

const DECK_PLACEHOLDER = 'Commander\n1 Kinnan, Bonder Prodigy (IKO) 192\n\nDeck\n1 Arcane Signet (ELD) 331\n1 Sol Ring (C21) 263\n…'

interface Registered { player_id: string; name: string; commander: string | null }
interface MyCommander { tournament_id: string; entry_id: string | null; commander: string | null }
interface MyRegistration { commander: string | null; decklist: string | null; deck_url: string | null }

// Sem o site configurado, o torneio deste navegador abre na página de organizador.
definePageMeta({ middleware: 'evento' })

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
    const [tournament, entries, registered, mine] = await Promise.all([
      sb.from('tournaments').select('data').eq('id', id.value).maybeSingle(),
      sb.from('tournament_entries').select('id, player_id').eq('tournament_id', id.value),
      sb.rpc('registered_players', { tid: id.value }),
      // Antes do sorteio da 1ª rodada, o comandante do próprio jogador vem à parte (o documento público não tem os comandantes).
      cloud.profile.value?.id ? sb.rpc('my_commanders') : Promise.resolve({ data: [], error: null }),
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
      // Sem a migração 21 no banco, a consulta falha: o jogador só não vê o próprio comandante antes do sorteio.
      myCommanders: ((mine.error ? [] : mine.data ?? []) as MyCommander[]).filter(c => c.tournament_id === id.value),
    }
  },
  { server: false, watch: [() => cloud.isOrganizer.value, () => cloud.profile.value?.id] },
)
const error = computed(() => fetchError.value?.message)
const t = computed(() => data.value?.tournament)

// Acompanhamento ao vivo, enquanto o torneio não termina: o banco avisa quando algo muda
// (`domain/liveSync.ts`) e a página busca na hora. A busca periódica fica como rede de
// segurança (10 s sem o aviso ao vivo, 60 s com ele), só com a página visível.
const following = computed(() => !!t.value && t.value.status !== 'finished')
let lastPoll = Date.now()
function reload() {
  lastPoll = Date.now()
  if (!pending.value) void refresh()
}
const liveBurst = coalesce((tables: Set<LiveTable>) => {
  // Só um lançamento: basta a mesa do jogador (o resto muda quando o organizador salvar).
  if (tables.size === 1 && tables.has('result_reports')) void loadMyTableReports()
  else reload()
})
let stopLive: (() => void) | undefined
watch([following, id], ([on]) => {
  stopLive?.()
  stopLive = on ? listenTournament(id.value, table => liveBurst.push(table)) : undefined
})
const onVisible = () => {
  if (document.visibilityState === 'visible' && following.value) reload()
}
let poll: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  poll = setInterval(() => {
    if (document.visibilityState !== 'visible' || !following.value) return
    if (pollDue(lastPoll, Date.now(), isLive(id.value))) reload()
  }, 2_000)
  document.addEventListener('visibilitychange', onVisible)
})
onBeforeUnmount(() => {
  clearInterval(poll)
  stopLive?.()
  liveBurst.cancel()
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
/** Playoffs: os 8 são inscritos pelo organizador; pela página, o jogador só manda a lista. */
const playoffsEvent = computed(() => (t.value ? isPlayoffs(t.value) : false))
const live = computed(() => !!round.value && t.value?.status !== 'finished' && t.value?.status !== 'registration')
const myPod = computed<Pod | undefined>(() => (myEntryId.value ? round.value?.pods.find(p => p.playerIds.includes(myEntryId.value!)) : undefined))
const mySeat = computed(() => (myPod.value && myEntryId.value ? myPod.value.playerIds.indexOf(myEntryId.value) + 1 : 0))
const sortedPods = computed(() => {
  const pods = round.value?.pods ?? []
  return myPod.value ? [myPod.value, ...pods.filter(p => p !== myPod.value)] : pods
})

// ---------- resultado da minha mesa ----------
/** Lançamentos da mesa do jogador logado na rodada atual. */
const myTableReports = ref<ResultReport[]>([])
const reporting = ref(false)

async function loadMyTableReports() {
  const r = round.value
  if (!sb || !myEntryId.value || !r || !live.value || !myPod.value || myPod.value.bye) {
    myTableReports.value = []
    return
  }
  // Só a mesa do jogador: o organizador, que pelo banco lê todas, aqui vê como qualquer jogador.
  const { data: rows, error: e } = await sb.from('result_reports')
    .select('round_number, table_number, entry_id, result, updated_at')
    .eq('tournament_id', id.value).eq('round_number', r.number).eq('table_number', myPod.value.table)
  if (e) return
  myTableReports.value = ((rows ?? []) as { round_number: number; table_number: number; entry_id: string; result: PodResult; updated_at: string }[])
    .map(row => ({ round: row.round_number, table: row.table_number, entryId: row.entry_id, result: row.result, updatedAt: row.updated_at }))
}
// A cada atualização da página e quando o jogador entra na conta.
watch([data, myEntryId], loadMyTableReports, { immediate: true })

async function sendResult(result: PodResult) {
  if (!sb || !round.value) return
  reporting.value = true
  try {
    const { error: e } = await sb.rpc('report_result', { tid: id.value, round_no: round.value.number, report: result })
    if (e) throw new Error(e.message)
    toast.add({ title: 'Resultado enviado', description: 'Vale sem o organizador, a menos que alguém da mesa lance outro.', color: 'success' })
    await loadMyTableReports()
  }
  catch (e) {
    toast.add({ title: 'Não foi possível enviar o resultado', description: (e as Error).message, color: 'error' })
    await refresh()
  }
  finally {
    reporting.value = false
  }
}

async function withdrawResult() {
  if (!sb || !round.value) return
  reporting.value = true
  try {
    const { error: e } = await sb.rpc('withdraw_result_report', { tid: id.value, round_no: round.value.number })
    if (e) throw new Error(e.message)
    await loadMyTableReports()
  }
  catch (e) {
    toast.add({ title: 'Não foi possível desfazer', description: (e as Error).message, color: 'error' })
  }
  finally {
    reporting.value = false
  }
}

// ---------- inscrição ----------
const myRegistration = ref<MyRegistration | null>(null)
const form = reactive({ decklist: '', deckUrl: '', commander: '' })
const saving = ref(false)
const parsedDeck = computed(() => (form.decklist.trim() ? parseArenaDecklist(form.decklist) : null))
// A lista com os nomes das cartas conferidos no Scryfall (português ou inglês).
const { deck, checking: checkingNames } = useDeckNameCheck(parsedDeck)
const deckUrlCheck = computed(() => checkDeckUrl(form.deckUrl))

const deckUrlField = ref<{ importDeck: (url?: string) => Promise<void> } | null>(null)

/**
 * Botão "Colar" da lista: põe no campo o que está na área de transferência. Um
 * link vai para o campo do link e, se for de um deck do Moxfield ou do
 * Archidekt, a lista é importada.
 */
function pasteDecklist(text: string) {
  if (looksLikeDeckUrl(text)) {
    const url = normalizeDeckUrl(text) ?? ''
    form.deckUrl = url
    if (useSupabase() && importableLink(parseDeckLink(url))) {
      deckUrlField.value?.importDeck(url)
      return
    }
    toast.add({ title: 'Link do deck colado', description: 'O texto copiado era um link: ele foi para o campo “Link do deck”.', color: 'info' })
    return
  }
  form.decklist = text
}
const formCommander = computed(() => (deck.value?.commanders.length ? deck.value.commanders.join(' + ') : form.commander.trim() || undefined))
/** Comandante e/ou lista obrigatórios neste torneio (regra do organizador) e o que ainda falta no formulário. */
const required = computed(() => (t.value ? requirementsOf(t.value.settings) : []))
const needs = (r: Requirement) => required.value.includes(r)
const missing = computed(() => (t.value
  ? missingRequirements(t.value.settings, { commander: formCommander.value, decklist: form.decklist, deckUrl: deckUrlCheck.value.ok ? deckUrlCheck.value.url : undefined })
  : []))

async function loadMyRegistration() {
  myRegistration.value = null
  if (!sb || !myPlayerId.value) return
  const { data: row } = await sb.from('registrations').select('commander, decklist, deck_url')
    .eq('tournament_id', id.value).eq('player_id', myPlayerId.value).maybeSingle()
  myRegistration.value = row as MyRegistration | null
  form.decklist = row?.decklist ?? ''
  form.deckUrl = row?.deck_url ?? ''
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
      sb.from('tournament_entries').select('tournament_id, commander, decklist, deck_url, tournaments(name, date)')
        .eq('player_id', myPlayerId.value).not('decklist', 'is', null),
      sb.rpc('my_decklists'),
    ])
    const uses: DeckUse[] = []
    for (const e of (past.data ?? []) as unknown as { tournament_id: string; commander: string | null; decklist: string | null; deck_url: string | null; tournaments: { name: string; date: string | null } | null }[])
      uses.push({ tournamentId: e.tournament_id, tournamentName: e.tournaments?.name ?? '', date: e.tournaments?.date ?? null, commander: e.commander, decklist: e.decklist, deckUrl: e.deck_url })
    for (const m of (current.data ?? []) as { tournament_id: string; name: string; date: string | null; commander: string | null; decklist: string | null; deck_url: string | null }[])
      uses.push({ tournamentId: m.tournament_id, tournamentName: m.name, date: m.date, commander: m.commander, decklist: m.decklist, deckUrl: m.deck_url })
    return uses
  },
  { server: false, watch: [myPlayerId] },
)
/** Listas já usadas em outros torneios, da usada mais recentemente para a mais antiga. */
const myDecks = computed(() => savedDecks(myDeckUses.value ?? [], id.value))
const formDeckKey = computed(() => (form.decklist.trim() ? deckKey(form.decklist) : ''))
/** Opções do menu: comandante; embaixo, o último torneio em que a lista foi inscrita. */
const savedDeckItems = computed(() => myDecks.value.map(d => ({
  value: d.key,
  label: commanderLabel(d.commander) || 'Sem comandante',
  description: savedDeckSub(d),
})))
/** A lista anterior que está no campo "Lista do deck" (some se o jogador editar a lista). */
const selectedDeck = computed(() => myDecks.value.find(d => d.key === formDeckKey.value))
const selectedDeckKey = computed({
  get: () => selectedDeck.value?.key,
  set: (key) => {
    const d = myDecks.value.find(x => x.key === key)
    if (d) useSavedDeck(d)
  },
})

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
  form.deckUrl = d.deckUrl ?? ''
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
      deck_url: (deckUrlCheck.value.ok && deckUrlCheck.value.url) || null,
    })
    if (e) throw new Error(e.message)
    const done = playoffsEvent.value ? (myRegistration.value ? 'Lista atualizada' : 'Lista enviada') : myRegistration.value ? 'Inscrição atualizada' : 'Inscrição feita!'
    toast.add({ title: done, description: t.value?.settings.name, color: 'success' })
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
/** Antes do sorteio da 1ª rodada, cada um vê só o próprio comandante (o organizador também, na página pública). */
const commandersPublic = computed(() => (t.value ? commandersArePublic(t.value) : false))
function myCommander(entryId?: string) {
  const mine = data.value?.myCommanders ?? []
  return (mine.find(c => entryId && c.entry_id === entryId) ?? mine.find(c => !c.entry_id))?.commander ?? undefined
}
/** Encerrado: classificação final (campeão em 1º); antes disso, a do suíço. */
const standings = computed(() => (t.value ? finalStandings(t.value) : []))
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
    const me = !!myPlayerId.value && pid === myPlayerId.value
    return {
      key: p.id,
      name: p.name,
      commander: commandersPublic.value ? p.commander : me ? myCommander(p.id) : undefined,
      link: pid ? `/jogador/${pid}` : '',
      rank: t.value!.rounds.length ? rankOf.value.get(p.id) : undefined,
      player: p as PublicPlayer,
      me,
      pid,
    }
  })
  const known = new Set(rows.map(r => r.pid).filter(Boolean))
  for (const r of data.value?.registered ?? []) {
    if (known.has(r.player_id)) continue
    const me = r.player_id === myPlayerId.value
    rows.push({
      key: r.player_id, name: r.name, commander: commandersPublic.value || me ? r.commander ?? undefined : undefined, link: `/jogador/${r.player_id}`,
      rank: undefined, player: undefined as unknown as PublicPlayer, me, pid: r.player_id,
    })
  }
  return t.value.rounds.length ? rows.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999)) : rows
})
/** Algarismos da maior colocação (0 = ninguém tem colocação): fixa a largura da coluna. */
const rankDigits = computed(() => {
  const max = Math.max(0, ...roster.value.map(r => r.rank ?? 0))
  return max ? String(max).length : 0
})
const playerCount = computed(() => roster.value.length)
const withDeck = computed(() => t.value?.players.filter(p => p.decklist || p.deckUrl).length ?? 0)

const pastRounds = computed(() => {
  if (!t.value) return []
  const rounds = t.value.status === 'finished' ? t.value.rounds : t.value.rounds.slice(0, -1)
  return [...rounds].reverse()
})
const records = computed(() => (t.value ? recordsBeforeRounds(t.value) : new Map()))
const lastSwiss = computed(() => t.value?.rounds.filter(r => r.stage === 'swiss').at(-1))
const cutSize = computed(() => (t.value ? topCutSize(t.value) || undefined : undefined))
const champion = computed(() => t.value?.players.find(p => p.id === t.value?.championId))
const shareLabel = computed(() => (t.value?.status === 'finished' ? 'Link' : 'Compartilhar'))
const topLabel = computed(() => (t.value?.settings.topCut && !isPlayoffs(t.value) ? ` · top ${t.value.settings.topCut}` : ''))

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


async function share() {
  // Links antigos de "Ver página pública" tinham `?publico=1`, que não é mais usado.
  const link = new URL(window.location.href)
  link.searchParams.delete('publico')
  const url = link.toString()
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
.register__rule { display: flex; align-items: center; gap: 8px; font-weight: 600; color: var(--tinta); }
.req { display: block; color: var(--tinta); }
.register__missing { margin: 0; padding: 10px 14px; border-radius: 12px; background: #FFF3C4; color: #6B4B00; font-size: 14px; }
.saved__pick { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; min-width: 0; text-align: left; }
.saved__pick b { font-weight: 600; }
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
/* Mesma largura em todas as linhas (1º e 10º), para a arte não ficar desnivelada. */
.prow__rank { justify-content: center; min-width: calc(var(--rank-ch, 2) * 1ch + 20px); }

/* Celular: topo enxuto e "Sua mesa" compacta, para o lançamento do resultado caber na tela sem rolar. */
@media (max-width: 720px) {
  .ev-wide { display: none; }
  .ev-hero { flex-wrap: nowrap; align-items: flex-start; gap: 12px; }
  .ev-hero .cg-hero__main { flex: 1 1 auto; }
  .ev-hero .cg-hero__chips { margin-bottom: 8px; }
  .ev-hero--bare .cg-hero__chips { display: none; }
  .ev-hero__name { font-size: 30px; line-height: 1.05; }
  .ev-hero__acts { flex: none; flex-wrap: nowrap; gap: 8px; }
  .ev-act__label { display: none; }

  .mine { gap: 10px; padding: 14px 16px 16px; }
  .mine__head { flex-direction: row; flex-wrap: wrap; align-items: baseline; gap: 2px 12px; width: 100%; }
  .mine__head .cg-kicker { flex-basis: 100%; font-size: 12px; letter-spacing: .16em; }
  .mine__table { font-size: 36px; }
  .mine__seat { font-size: 15px; }
}
</style>
