<template>
  <div v-if="t">
    <CgTicker :items="ticker" />

    <div class="cg-inner">
      <!-- Cabeçalho -->
      <section class="cg-hero">
        <div class="cg-hero__main">
          <div class="cg-hero__chips">
            <span v-if="round && t.status !== 'finished'" class="cg-chip cg-chip--y"><i class="cg-live" />Ao vivo · {{ roundProgress }}</span>
            <span v-else class="cg-chip cg-chip--y">{{ STATUS_LABEL[t.status] }}</span>
            <span class="cg-chip cg-chip--ghost">{{ methodLabel }} · {{ roundsTimeLabel(t) }}</span>
            <CgTags :tags="t.settings.tags" ghost />
          </div>
          <h1 class="cg-h1">{{ t.settings.name }}</h1>
          <p class="cg-h1 cg-outline-y" aria-hidden="true">{{ formatDateTitle(t.settings.date) }}</p>
          <p class="cg-lede cg-hero__lede">
            {{ activeCount }} jogadores ativos · {{ roundsSummary(t) }} · {{ rulesSummary }}
          </p>
        </div>
        <div class="cg-hero__acts">
          <UButton :to="`/torneio/${t.id}/inscricao`" size="lg" variant="outline" icon="ic:round-how-to-reg" label="Inscrição" />
          <UButton v-if="cloud.isInCloud(t.id)" size="lg" variant="outline" icon="ic:round-share" label="Link público" @click="sharePublic" />
          <UButton size="lg" variant="outline" icon="ic:round-tv" label="Telão" @click="openDisplay" />
          <ShareResultImage v-if="t.status === 'finished'" :tournament="t" :url="cloud.isInCloud(t.id) ? cloud.publicUrl(t.id) : undefined" />
          <UButton v-if="t.status === 'finished' && canExportToLiga" size="lg" variant="outline" icon="ic:round-content-copy" label="Exportar para a Liga" @click="exportToLiga(t)" />
          <UTooltip v-if="t.status !== 'finished'" :text="step.kind === 'blocked' ? step.reason : ''" :disabled="step.kind !== 'blocked'">
            <UButton
              size="xl"
              :disabled="step.kind === 'blocked'"
              :icon="step.kind === 'finish' ? 'ic:round-flag' : 'ic:round-shuffle'"
              :label="stepLabel"
              @click="runNextStep"
            />
          </UTooltip>
        </div>
      </section>

      <!-- Campeão -->
      <section v-if="t.status === 'finished' && champion" class="cg-block cg-block--yellow champion">
        <div class="champion__label">
          <UIcon name="ic:round-emoji-events" class="champion__icon" />
          <span class="cg-kicker">Campeão</span>
        </div>
        <PlayerName :player="champion" size="lg" />
      </section>

      <!-- Abas -->
      <nav class="cg-tabs" aria-label="Seções do torneio">
        <button v-for="item in tabs" :key="item.value" type="button" :class="{ on: tab === item.value }" @click="tab = item.value">
          <UIcon :name="item.icon" class="size-4" />{{ item.label }}
        </button>
      </nav>

      <!-- Rodada atual -->
      <section v-if="tab === 'round'">
        <div v-if="!round" class="cg-block cg-block__body empty">
          <p class="cg-h3">Nenhuma rodada pareada</p>
          <p class="cg-muted">Inscreva os jogadores e clique em “{{ stepLabel }}” para parear a primeira rodada.</p>
        </div>
        <div v-else class="round">
          <div class="round__side">
            <div class="cg-block cg-block--dark timer-block">
              <div class="timer-wrap">
                <Timer :timer-id="timerId" :palette="palette" :show-delete="false" />
              </div>
              <div class="timer-acts">
                <UButton
                  icon="ic:round-timer"
                  :label="`Iniciar ${round.label} (${roundMinutes ? `${roundMinutes} min` : 'sem limite'})`"
                  :disabled="t.status === 'finished'"
                  @click="startRound(t, round)"
                />
                <UTooltip :text="isMuted ? 'Ativar sons' : 'Mutar sons'">
                  <UButton :icon="isMuted ? 'ic:round-volume-off' : 'ic:round-volume-up'" variant="outline" :aria-label="isMuted ? 'Ativar sons' : 'Mutar sons'" @click="toggleMute()" />
                </UTooltip>
              </div>
            </div>
            <div class="round__stats">
              <div class="cg-block cg-block--yellow stat"><b class="cg-num">{{ reported }}/{{ playablePods }}</b><span>mesas com resultado</span></div>
              <div class="cg-block stat">
                <b class="cg-num">{{ round.startedAt ? new Date(round.startedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—' }}</b>
                <span>início do timer</span>
              </div>
            </div>
          </div>

          <div class="round__pods">
            <div class="pods-head">
              <h2 class="cg-h2">{{ round.label }}<span v-if="t.status !== 'finished'">{{ podsHint }}</span></h2>
              <span v-if="pendingCount" class="cg-chip cg-chip--y">
                <UIcon name="ic:round-warning-amber" />{{ pendingCount }} {{ pendingCount === 1 ? 'mesa contestada' : 'mesas contestadas' }} pelos jogadores · decida
              </span>
              <UButton
                v-if="!hasReportedResults(round)"
                size="sm"
                variant="outline"
                icon="ic:round-undo"
                label="Desfazer pareamento"
                @click="undoRound"
              />
            </div>
            <p v-if="swappable" class="cg-block cg-block--md swap-hint">
              <UIcon name="ic:round-swap-horiz" class="swap-hint__icon size-5" />
              <span v-if="swapPick">Agora toque em <UIcon name="ic:round-swap-horiz" class="swap-hint__inline" /> no jogador que vai trocar de lugar com <b>{{ playerById(swapPick)?.name }}</b>.
                <button type="button" class="swap-hint__cancel" @click="swapPick = null">Cancelar</button></span>
              <span v-else>Mesas sorteadas. Para montar à mão, toque em <UIcon name="ic:round-swap-horiz" class="swap-hint__inline" /> em dois jogadores e eles trocam de lugar (antes do resultado da mesa).</span>
            </p>
            <div v-if="round.advancedIds?.length" class="cg-block cg-block--md advanced">
              <div class="cg-block__head"><span class="cg-h3">Aguardando na final</span></div>
              <PlayerName v-for="id in round.advancedIds" :key="id" :player="playerById(id)" />
            </div>
            <div class="pods">
              <PodCard
                v-for="pod in round.pods"
                :key="pod.table"
                :tournament="t"
                :pod="pod"
                :result-kind="resultKindFor(t, round)"
                :records="records.get(round.number)"
                :editable="t.status !== 'finished'"
                :reports="t.status !== 'finished' ? podReports(t, round, pod, playerReports) : undefined"
                :swappable="swappable"
                :swap-pick="swapPick"
                @report="result => guard(() => reportResult(t!, round!.number, pod.table, result))"
                @swap="pickSwap"
              />
            </div>
          </div>
        </div>
      </section>

      <!-- Jogadores -->
      <section v-else-if="tab === 'players'" class="cg-block">
        <div class="cg-block__head">
          <h2 class="cg-h2">Jogadores · {{ t.players.length }}</h2>
          <div class="flex flex-wrap gap-2">
            <UButton :to="`/torneio/${t.id}/inscricao`" icon="ic:round-person-add" label="Inscrever" />
            <PlayerImportModal v-if="canRegister" @import="importPlayers" />
            <EventLinkExportModal :players="activePlayers(t)" :file-base="fileBase" />
            <UButton variant="outline" icon="ic:round-download" label="CSV" :disabled="!t.players.length" @click="exportPlayers" />
          </div>
        </div>
        <p v-if="!t.players.length" class="cg-block__body cg-muted">Ninguém inscrito ainda.</p>
        <div v-for="p in t.players" :key="p.id" class="prow" :class="{ 'prow--drop': p.droppedAfterRound !== undefined }">
          <PlayerName :player="visible(p)" :sub="showsCommander(t, p, myPlayerId) ? commanderLabel(p.commander) || 'sem comandante' : false">
            <template v-if="p.droppedAfterRound !== undefined" #tags>
              <span class="cg-tag cg-tag--line">drop R{{ p.droppedAfterRound }}</span>
            </template>
            <!-- Antes do sorteio: só se o jogador já cadastrou o comandante e a lista, sem mostrar o conteúdo. -->
            <template v-if="!commandersArePublic(t)" #end>
              <SecretEntryTags :player="p" />
            </template>
          </PlayerName>
          <div class="prow__meta">
            <span class="prow__email">{{ p.email || 'sem e-mail' }}</span>
            <span class="cg-tag cg-tag--line">{{ SOURCE_LABEL[p.source] }}</span>
          </div>
          <div class="prow__acts">
            <DeckListButton :available="!!(p.decklist || p.deckUrl)" :secret="!organizerSeesDeck(t, p, myPlayerId)" :secret-until="listsHidden ? undefined : 'o sorteio da 1ª rodada'" @open="viewing = p" />
            <UButton :to="`/torneio/${t.id}/inscricao?editar=${p.id}`" size="xs" variant="outline" icon="ic:round-edit" label="Editar" />
            <template v-if="t.rounds.length">
              <UButton
                v-if="p.droppedAfterRound === undefined"
                size="xs" variant="outline" icon="ic:round-exit-to-app" label="Drop"
                @click="dropPlayer(t!, p.id)"
              />
              <UButton v-else size="xs" variant="outline" icon="ic:round-undo" label="Voltar" @click="undropPlayer(t!, p.id)" />
            </template>
            <UButton
              v-if="!hasPlayed(p.id)"
              size="xs" variant="outline" color="error" icon="ic:round-delete" aria-label="Remover"
              @click="removeOne(p)"
            />
          </div>
        </div>
        <p class="cg-block__foot">
          <template v-if="cloud.enabled.value">
            Os e-mails ficam neste navegador e, no histórico online, visíveis só para organizadores. O público vê nomes, comandantes,
            mesas e classificação; as listas, só depois que o torneio termina.
          </template>
          <template v-else>Os e-mails ficam só neste navegador.</template>
          Trate-os conforme a LGPD: use apenas para comunicação do evento e apague o torneio quando não precisar mais deles.
        </p>
      </section>

      <!-- Classificação -->
      <StandingsTable
        v-else-if="tab === 'standings'"
        :title="t.status === 'finished' ? 'Classificação final' : round ? `Classificação · ${round.label}` : 'Classificação'"
        :standings="standings"
        :cut-line="t.status === 'swiss' || t.status === 'registration' ? cutSize : finalCutLine(t)"
        :champion-id="t.championId"
        :finalists="t.status === 'finished' ? finalistIds(t) : undefined"
        :final="t.status === 'finished' && !!finalCutLine(t)"
        :playoffs="isPlayoffs(t)"
        :consolation-winner="consolationWinnerId(t)"
        :floor="t.settings.opponentWinFloor"
        :placement="t.settings.scoring.type === 'placement'"
        exportable
        @export="exportStandings"
      />

      <!-- Histórico -->
      <section v-else-if="tab === 'history'" class="history">
        <div v-if="!pastRounds.length" class="cg-block cg-block__body empty">
          <p class="cg-h3">Nenhuma rodada anterior</p>
        </div>
        <section v-for="r in pastRounds" :key="r.number" class="history__round">
          <h2 class="cg-h2 cg-on-casa">{{ r.label }}</h2>
          <div class="pods pods--compact">
            <PodCard v-for="pod in r.pods" :key="pod.table" :tournament="t" :pod="pod" :records="records.get(r.number)" compact />
          </div>
        </section>
      </section>

      <!-- Configurações -->
      <section v-else-if="tab === 'settings'" class="cg-block settings">
        <div class="cg-block__head"><h2 class="cg-h2">Regras e dados</h2></div>
        <div class="cg-block__body">
          <TournamentSettingsForm v-model="t.settings" :player-count="activeCount" :lock-scoring-type="anyResults" :started="t.rounds.length > 0" :round-started="!!round?.startedAt && t.status !== 'finished'" />
        </div>
        <div class="settings__acts">
          <UButton variant="outline" icon="ic:round-save-alt" label="Exportar backup (JSON)" @click="exportBackup" />
          <UButton variant="outline" icon="ic:round-table-view" label="Exportar classificação (CSV)" @click="exportStandings" />
          <UButton v-if="t.status === 'finished'" variant="outline" icon="ic:round-lock-open" label="Reabrir torneio" @click="reopen(t!)" />
          <UButton v-if="cloud.isInCloud(t.id)" :to="`/eventos/${t.id}`" variant="outline" icon="ic:round-public" label="Ver página pública" />
          <UButton color="error" variant="outline" icon="ic:round-delete-outline" label="Excluir" :loading="deleting" @click="deleteTournament" />
        </div>
      </section>
    </div>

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
      <p class="cg-h3">Torneio não encontrado</p>
      <TournamentNotFoundHint :id="String(route.params.id)" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { commanderLabel, splitCommanders } from '~/domain/commanders'
import { pendingTables, podReports } from '~/domain/resultReports'
import { consolationWinnerId, finalCutLine, finalistIds, finalStandings, recordsBeforeRounds } from '~/domain/standings'
import { canSwapPlayers, FINALS_ROUND_LABEL, isPlayoffs, listsHiddenFromOrganizer, swapPlayers } from '~/domain/playoffs'
import { playersMissingRequirements } from '~/domain/requirements'
import { commandersArePublic, organizerSeesDeck, showsCommander, withVisibleCommander } from '~/domain/secrecy'
import { PAIRING_METHOD_OPTIONS, SCORING_TYPE_OPTIONS, TOP_CUT_OPTIONS } from '~/domain/settings'
import {
  activePlayers, addPlayer, advance, currentRound, dropPlayer, hasReportedResults, nextStep, removePlayer, reopen,
  reportResult, resultKindFor, roundProgress as progressOf, roundsSummary, roundsTimeLabel, roundTimeLimit, topCutSize, undoCurrentRound, undropPlayer, type NewPlayer,
} from '~/domain/tournament'
import type { Player, PlayerSource } from '~/domain/types'

definePageMeta({ middleware: 'organizador' })

const route = useRoute()
const toast = useToast()
/** Jogador cuja lista está aberta na janela da lista. */
const viewing = ref<Player | null>(null)
const { useTournament } = useTournaments()
const cloud = useCloudSync()
const { canExportToLiga, exportToLiga } = useLigaExport()
const t = useTournament(() => String(route.params.id))

const { timerId, palette, startRound, prepareRound } = useRoundTimer()
const { isMuted, toggleMute } = useSound()

const SOURCE_LABEL: Record<PlayerSource, string> = { manual: 'manual', csv: 'lista', eventlink: 'EventLink', online: 'online' }

/** Link da página pública do evento: inscrição e acompanhamento das rodadas pelo celular. */
async function sharePublic() {
  const url = cloud.publicUrl(t.value!.id)
  if (navigator.share) {
    try {
      await navigator.share({ title: t.value!.settings.name, text: 'Inscrição e rodadas pelo celular', url })
      return
    }
    catch { /* cancelado: copia */ }
  }
  await navigator.clipboard.writeText(url)
  toast.add({ title: 'Link copiado', description: url, color: 'success' })
}

async function removeOne(p: Player) {
  try {
    // Inscrito pela conta: cancela também a inscrição online, senão ela volta na próxima sincronização.
    if (p.playerId && cloud.isInCloud(t.value!.id)) await cloud.removeRegistration(t.value!.id, p.playerId)
    removePlayer(t.value!, p.id)
  }
  catch (e) {
    toast.add({ title: (e as Error).message, color: 'error' })
  }
}

const tabs = [
  { label: 'Rodada', icon: 'ic:round-table-restaurant', value: 'round' },
  { label: 'Jogadores', icon: 'ic:round-people', value: 'players' },
  { label: 'Classificação', icon: 'ic:round-leaderboard', value: 'standings' },
  { label: 'Histórico', icon: 'ic:round-history', value: 'history' },
  { label: 'Regras', icon: 'ic:round-settings', value: 'settings' },
]
const tab = ref(t.value?.rounds.length ? 'round' : 'players')

const round = computed(() => (t.value ? currentRound(t.value) : undefined))
// Etapa sem limite de tempo: o timer já mostra 00:00 (conta para cima). Depois de
// montar, para vir depois do timer salvo no navegador (useTimerSync). Também quando
// a etapa muda (semifinal → final) ou o organizador muda o tempo nas Regras.
const prepareTimer = () => {
  if (t.value) prepareRound(t.value, round.value)
}
onMounted(prepareTimer)
watch(() => [t.value?.id, round.value?.stage, round.value?.label, t.value && roundTimeLimit(t.value, round.value)], prepareTimer)
const pastRounds = computed(() => (t.value ? t.value.rounds.slice(0, -1).reverse() : []))
const records = computed(() => (t.value ? recordsBeforeRounds(t.value) : new Map()))
/** Resultados lançados pelos jogadores pela página do evento (sem contestação já entram no torneio sozinhos). */
const playerReports = computed(() => (t.value ? cloud.reportsFor(t.value.id) : []))
const pendingCount = computed(() => (t.value ? pendingTables(t.value, playerReports.value).length : 0))
const reported = computed(() => round.value?.pods.filter(p => p.result && !p.bye).length ?? 0)
const playablePods = computed(() => round.value?.pods.filter(p => !p.bye).length ?? 0)
const anyResults = computed(() => t.value?.rounds.some(hasReportedResults) ?? false)
/** Tempo da rodada atual; sem limite, o timer conta a partir de 00:00. */
const roundMinutes = computed(() => roundTimeLimit(t.value!, round.value))
const activeCount = computed(() => (t.value ? activePlayers(t.value).length : 0))
/** Encerrado: classificação final (campeão em 1º); antes disso, a do suíço. */
const standings = computed(() => (t.value ? finalStandings(t.value) : []))
const step = computed(() => nextStep(t.value!))
const champion = computed(() => t.value?.players.find(p => p.id === t.value?.championId))
const canRegister = computed(() => t.value?.status === 'registration' || (t.value?.status === 'swiss' && !isPlayoffs(t.value)))
const cutSize = computed(() => (t.value ? topCutSize(t.value) || undefined : undefined))
const playoffs = computed(() => (t.value ? isPlayoffs(t.value) : false))
/** Playoffs antes do fim: as listas ficam secretas também para o organizador. */
const listsHidden = computed(() => (t.value ? listsHiddenFromOrganizer(t.value) : false))
/** Antes do sorteio da 1ª rodada, o organizador também só vê o próprio comandante (`domain/secrecy.ts`). */
const myPlayerId = computed(() => cloud.profile.value?.id)
const visible = (p: Player) => withVisibleCommander(t.value!, p, myPlayerId.value)
/** Playoffs: trocar jogadores de mesa na rodada 1 ou 2 (montar as mesas à mão). */
const swappable = computed(() => (t.value ? canSwapPlayers(t.value, round.value) : false))
const swapPick = ref<string | null>(null)
watch(() => round.value?.number, () => { swapPick.value = null })
function pickSwap(id: string) {
  if (!swapPick.value || swapPick.value === id) {
    swapPick.value = swapPick.value === id ? null : id
    return
  }
  const first = swapPick.value
  swapPick.value = null
  guard(() => swapPlayers(t.value!, first, id))
}
const podsHint = computed(() => {
  const r = round.value
  if (!r) return ''
  if (playoffs.value) return r.stage === 'swiss' ? 'o vencedor de cada mesa vai para a final' : 'quem vence a final é o campeão'
  return r.stage === 'swiss' ? 'clique no troféu para lançar a vitória' : 'só o vencedor da mesa avança'
})
const ticker = computed(() => (t.value ? tickerItems(t.value) : []))
const methodLabel = computed(() => PAIRING_METHOD_OPTIONS.find(o => o.value === t.value!.settings.pairing.method)?.label ?? '')
const roundProgress = computed(() => (round.value ? progressOf(t.value!, round.value) : ''))
const playerById = (id: string) => t.value?.players.find(p => p.id === id)
const rulesSummary = computed(() => {
  const s = t.value!.settings
  const method = PAIRING_METHOD_OPTIONS.find(o => o.value === s.pairing.method)?.label
  const scoring = s.scoring.type === 'wdl'
    ? `${s.scoring.win}/${s.scoring.draw}/${s.scoring.loss}`
    : `${SCORING_TYPE_OPTIONS.find(o => o.value === 'placement')!.label.toLowerCase()} ${s.scoring.placement.slice(0, 4).join('/')}`
  if (isPlayoffs(t.value!)) return `pontuação ${scoring} · final e mesa de consolação`
  const leftovers = s.pairing.incompletePods === 'byes' ? 'byes' : 'mesas de 3'
  const top = TOP_CUT_OPTIONS.find(o => o.value === s.topCut)?.label ?? ''
  return `${method} · ${leftovers} · pontuação ${scoring} · ${top}`
})

const stepLabel = computed(() => {
  const s = step.value
  switch (s.kind) {
    case 'swiss': return `Parear rodada ${s.number}`
    case 'playoffs': return s.number === 1 ? 'Sortear rodada 1' : s.number === 2 ? 'Parear rodada 2' : 'Parear finais'
    case 'top-start': return `Iniciar top ${cutSize.value}`
    case 'top-next': return 'Parear final'
    case 'finish': return 'Encerrar torneio'
    default: return round.value ? 'Próxima rodada' : 'Parear rodada 1'
  }
})

function guard(action: () => void) {
  try { action() }
  catch (e) { toast.add({ title: (e as Error).message, color: 'error' }) }
}

/** Desfaz o pareamento e apaga os resultados que os jogadores lançaram nele. */
function undoRound() {
  const number = round.value?.number
  guard(() => undoCurrentRound(t.value!))
  if (number !== undefined && round.value?.number !== number) void cloud.clearRoundReports(t.value!.id, number).catch(() => {})
}

function runNextStep() {
  // Comandante/lista obrigatórios: quem se inscreveu antes da regra (ou foi digitado sem eles) fica avisado aqui.
  if (t.value!.status === 'registration') {
    const missing = playersMissingRequirements(t.value!.settings, t.value!.players)
    if (missing.length) {
      const names = missing.map(m => `• ${m.player.name}: ${m.missing.map(r => (r === 'commander' ? 'sem comandante' : 'sem lista')).join(' e ')}`).join('\n')
      if (!confirm(`${missing.length === 1 ? 'Um inscrito não cumpre' : `${missing.length} inscritos não cumprem`} as regras de inscrição deste torneio:\n${names}\n\nParear a rodada 1 mesmo assim?`)) return
    }
  }
  guard(() => {
    const created = advance(t.value!)
    if (created) {
      tab.value = 'round'
      toast.add({ title: `${created.label} ${created.label === FINALS_ROUND_LABEL ? 'pareadas' : 'pareada'}`, description: 'Inicie o timer quando os jogadores estiverem sentados.', color: 'success' })
    }
    else {
      toast.add({ title: 'Torneio encerrado', color: 'success' })
    }
  })
}

function importPlayers(players: NewPlayer[], eventLinkEventId?: string) {
  guard(() => {
    let added = 0
    for (const p of players) if (addPlayer(t.value!, p)) added++
    if (eventLinkEventId) t.value!.eventLinkEventId = eventLinkEventId
    const skipped = players.length - added
    toast.add({ title: `${added} jogador(es) inscritos`, description: skipped ? `${skipped} já estavam na lista.` : undefined, color: 'success' })
  })
}

function hasPlayed(id: string) {
  return t.value!.rounds.some(r => r.pods.some(p => p.playerIds.includes(id)))
}

function openDisplay() {
  window.open(`${useRuntimeConfig().app.baseURL}torneio/${t.value!.id}/telao`, `telao-${t.value!.id}`, 'popup')
}

const fileBase = computed(() => `${slugify(t.value?.settings.name ?? 'torneio')}-${t.value?.settings.date}`)

function exportBackup() {
  // Leva junto o foco das artes ajustado à mão para os comandantes deste torneio.
  const artFocus = manualFocusFor(t.value!.players.flatMap(p => splitCommanders(p.commander)))
  const data = Object.keys(artFocus).length ? { ...t.value, artFocus: { ...t.value!.artFocus, ...artFocus } } : t.value
  downloadFile(`${fileBase.value}.json`, JSON.stringify(data, null, 2))
}

function exportPlayers() {
  downloadFile(`${fileBase.value}-jogadores.csv`, toCsv([
    ['nome', 'email', 'comandante'],
    ...t.value!.players.map(p => [p.name, p.email, visible(p).commander]),
  ]), 'text/csv')
}

function exportStandings() {
  downloadFile(`${fileBase.value}-classificacao.csv`, toCsv([
    ['posicao', 'posicao_suico', 'nome', 'email', 'comandante', 'pontos', 'vitorias', 'empates', 'derrotas', 'byes', 'ow%', 'drop'],
    ...standings.value.map(s => [
      s.rank, s.swissRank ?? s.rank, s.player.name, s.player.email, s.player.commander, s.points, s.wins, s.draws, s.losses, s.byes,
      (s.opponentWinRate * 100).toFixed(2), s.dropped ? 'sim' : '',
    ]),
  ]), 'text/csv')
}

const deleting = ref(false)

async function deleteTournament() {
  if (!confirm(`Excluir “${t.value!.settings.name}”?\n\nSomem os jogadores, as inscrições, as listas, as mesas e os resultados deste torneio. Esta ação não pode ser desfeita.`)) return
  deleting.value = true
  try {
    await cloud.deleteTournament(t.value!.id)
    navigateTo('/eventos')
  }
  finally {
    deleting.value = false
  }
}
</script>

<style scoped>
.empty { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }

.champion { display: flex; flex-wrap: wrap; align-items: stretch; }
.champion__label { display: flex; flex-direction: column; justify-content: center; gap: 6px; padding: 18px 24px; border-right: var(--borda); }
.champion__icon { width: 40px; height: 40px; }
.champion :deep(.pn) { background: var(--branco); }

.round { display: grid; grid-template-columns: minmax(300px, 380px) minmax(0, 1fr); gap: 24px; align-items: start; }
@media (max-width: 1000px) { .round { grid-template-columns: minmax(0, 1fr); } }
.round__side { display: flex; flex-direction: column; gap: 16px; }
.round__stats { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.stat { padding: 16px 20px; border-radius: 28px; }
.stat b { display: block; font: 400 38px/1 var(--f-display); }
.stat span { font: 600 11px/1.3 var(--f-sans); letter-spacing: .16em; text-transform: uppercase; }

.timer-block { padding: 8px 8px 20px; }
.timer-wrap { container-type: inline-size; }
.timer-wrap :deep([data-slot="root"]) { width: 100%; max-width: none; background: transparent; border: 0; box-shadow: none; }
/* Fonte, cores das pílulas e bloco escuro vêm do Timer do Time Walk; aqui só o tamanho e o branco do relógio. */
.timer-wrap :deep(.timer-display) { font-size: 27cqw; color: var(--branco); margin: 6px 0 16px; }
.timer-wrap :deep(.timer-name-label), .timer-wrap :deep(.timer-name-input) { font-size: 26px; line-height: 1; color: var(--amarelo) !important; }
.timer-wrap :deep(.timer-adjustments) { gap: 6px; }
.timer-wrap :deep(.timer-adjustments button) { padding: 5px 10px; color: var(--branco) !important; }
.timer-wrap :deep(.timer-adjustments button:hover) { border-color: var(--amarelo); }
.timer-acts { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; padding: 0 12px; }

.pods-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; color: var(--branco); }
.pods-head .cg-h2 span { margin-left: 12px; font: 500 15px/1 var(--f-sans); letter-spacing: 0; text-transform: none; color: var(--claro-2); }
.pods { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 360px), 1fr)); gap: 22px; align-items: start; }
.pods--compact { grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); }
.advanced { margin-bottom: 22px; }
.swap-hint { display: flex; align-items: flex-start; gap: 10px; padding: 12px 16px; margin-bottom: 16px; font-size: 14px; line-height: 1.45; }
.swap-hint__icon { flex: none; color: var(--magia); }
.swap-hint__inline { vertical-align: -3px; }
.swap-hint__cancel { margin-left: 8px; font-weight: 700; text-decoration: underline; color: var(--magia); cursor: pointer; }

.prow { display: flex; flex-wrap: wrap; align-items: stretch; border-bottom: 2px solid var(--lilas); }
.prow > :deep(.pn) { flex: 1 1 320px; }
.prow--drop { opacity: .55; }
.prow__meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 16px; flex: 0 1 380px; }
.prow__email { font: 500 14px/1.2 var(--f-sans); color: var(--tinta-2); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1 1 160px; }
.prow__acts { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px; padding: 8px 16px; }

.history { display: flex; flex-direction: column; gap: 28px; }
.history__round { display: flex; flex-direction: column; gap: 14px; }

.settings__acts { display: flex; flex-wrap: wrap; gap: 10px; padding: 16px 24px; background: var(--nevoa); border-top: 2px solid var(--lilas); }
</style>
