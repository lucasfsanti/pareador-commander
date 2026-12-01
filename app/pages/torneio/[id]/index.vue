<template>
  <UContainer v-if="t" class="py-6 space-y-6">
    <!-- Cabeçalho -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-3xl font-bold">{{ t.settings.name }}</h1>
        <p class="opacity-70">
          {{ formatDate(t.settings.date) }} · {{ activeCount }} jogadores ativos · {{ t.settings.swissRounds }} rodadas de
          {{ t.settings.roundMinutes }} min · {{ rulesSummary }}
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <UBadge size="lg" variant="subtle" :label="STATUS_LABEL[t.status]" />
        <UButton :to="`/torneio/${t.id}/inscricao`" icon="ic:round-how-to-reg" variant="outline" label="Inscrição" />
        <UButton icon="ic:round-tv" variant="outline" label="Abrir telão" @click="openDisplay" />
        <UTooltip :text="step.kind === 'blocked' ? step.reason : ''" :disabled="step.kind !== 'blocked'">
          <UButton
            :disabled="step.kind === 'blocked'"
            :icon="step.kind === 'finish' ? 'ic:round-flag' : 'ic:round-shuffle'"
            :label="stepLabel"
            @click="runNextStep"
          />
        </UTooltip>
      </div>
    </div>

    <UAlert
      v-if="t.status === 'finished' && champion"
      color="success"
      variant="subtle"
      icon="ic:round-emoji-events"
      :title="`Campeão: ${champion.name}`"
      :description="champion.commander"
    />

    <UTabs v-model="tab" :items="tabs" class="w-full">
      <!-- Rodada atual -->
      <template #round>
        <div v-if="!round" class="py-6 opacity-70">
          Inscreva os jogadores e clique em “{{ stepLabel }}” para parear a primeira rodada.
        </div>
        <div v-else class="grid gap-6 pt-4 lg:grid-cols-[minmax(320px,420px)_1fr]">
          <div class="space-y-3">
            <div class="round-timer">
              <Timer :timer-id="timerId" :palette="palette" :show-delete="false" />
            </div>
            <div class="flex flex-wrap justify-center gap-2">
              <UButton
                icon="ic:round-timer"
                :label="`Iniciar ${round.label} (${roundMinutes} min)`"
                :disabled="t.status === 'finished'"
                @click="startRound(t, round)"
              />
              <UTooltip :text="pipSupported ? 'Timer flutuante (picture-in-picture)' : 'Requer Chrome ou Edge 116+'">
                <UButton icon="ic:round-picture-in-picture-alt" variant="outline" :disabled="!pipSupported" @click="pipOpen ? closePiP() : openPiP()" />
              </UTooltip>
              <UTooltip :text="isMuted ? 'Ativar sons' : 'Mutar sons'">
                <UButton :icon="isMuted ? 'ic:round-volume-off' : 'ic:round-volume-up'" variant="outline" @click="toggleMute()" />
              </UTooltip>
            </div>
            <p v-if="round.startedAt" class="text-center text-xs opacity-60">
              Timer iniciado às {{ new Date(round.startedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) }}
            </p>
          </div>

          <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-xl font-bold">
                {{ round.label }}
                <span class="text-sm font-normal opacity-70">— {{ reported }}/{{ playablePods }} mesas com resultado</span>
              </h2>
              <UButton
                v-if="!hasReportedResults(round)"
                size="sm"
                variant="ghost"
                icon="ic:round-undo"
                label="Desfazer pareamento"
                @click="guard(() => undoCurrentRound(t!))"
              />
            </div>
            <p v-if="round.advancedIds?.length" class="text-sm opacity-80">
              Aguardando na final: {{ round.advancedIds.map(id => playerName(t!, id)).join(', ') }}
            </p>
            <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <PodCard
                v-for="pod in round.pods"
                :key="pod.table"
                :tournament="t"
                :pod="pod"
                :result-kind="resultKindFor(t, round)"
                :editable="t.status !== 'finished'"
                @report="result => guard(() => reportResult(t!, round!.number, pod.table, result))"
              />
            </div>
          </div>
        </div>
      </template>

      <!-- Jogadores -->
      <template #players>
        <div class="space-y-4 pt-4">
          <div class="flex flex-wrap items-center gap-2">
            <UButton :to="`/torneio/${t.id}/inscricao`" icon="ic:round-person-add" label="Inscrever jogadores (nome, e-mail e lista)" />
            <PlayerImportModal v-if="canRegister" @import="importPlayers" />
            <EventLinkExportModal :players="activePlayers(t)" :file-base="fileBase" />
            <UButton variant="ghost" icon="ic:round-download" label="Exportar lista (CSV)" :disabled="!t.players.length" @click="exportPlayers" />
          </div>

          <div class="overflow-x-auto">
            <table class="players w-full text-sm">
              <thead>
                <tr><th>#</th><th class="text-left">Nome</th><th class="text-left">E-mail</th><th class="text-left">Comandante</th><th>Lista</th><th>Origem</th><th /></tr>
              </thead>
              <tbody>
                <tr v-for="(p, i) in t.players" :key="p.id" :class="{ 'opacity-50': p.droppedAfterRound !== undefined }">
                  <td class="text-center">{{ i + 1 }}</td>
                  <td><UInput v-model="p.name" variant="ghost" size="sm" class="w-full" /></td>
                  <td><UInput v-model="p.email" variant="ghost" size="sm" type="email" class="w-full" placeholder="—" /></td>
                  <td><UInput v-model="p.commander" variant="ghost" size="sm" class="w-full" placeholder="—" /></td>
                  <td class="text-center">
                    <UIcon v-if="p.decklist" name="ic:round-check-circle" class="text-success" aria-label="Com lista" />
                    <span v-else class="opacity-40">—</span>
                  </td>
                  <td class="text-center"><UBadge size="sm" variant="outline" :label="SOURCE_LABEL[p.source]" /></td>
                  <td class="whitespace-nowrap text-right">
                    <template v-if="t.rounds.length">
                      <UButton
                        v-if="p.droppedAfterRound === undefined"
                        size="xs" variant="ghost" color="warning" icon="ic:round-exit-to-app" label="Drop"
                        @click="dropPlayer(t!, p.id)"
                      />
                      <UButton v-else size="xs" variant="ghost" icon="ic:round-undo" :label="`Voltar (drop após R${p.droppedAfterRound})`" @click="undropPlayer(t!, p.id)" />
                    </template>
                    <UButton
                      v-if="!hasPlayed(p.id)"
                      size="xs" variant="ghost" color="error" icon="ic:round-delete" aria-label="Remover"
                      @click="guard(() => removePlayer(t!, p.id))"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="text-xs opacity-60">
            Os e-mails ficam só neste navegador. Trate-os conforme a LGPD: use apenas para comunicação do evento e apague o torneio quando não precisar mais deles.
          </p>
        </div>
      </template>

      <!-- Classificação -->
      <template #standings>
        <div class="pt-4">
          <StandingsTable
            :standings="standings"
            :cut-line="t.status === 'swiss' || t.status === 'registration' ? cutSize : undefined"
            :champion-id="t.championId"
            :floor="t.settings.opponentWinFloor"
            :placement="t.settings.scoring.type === 'placement'"
          />
        </div>
      </template>

      <!-- Histórico -->
      <template #history>
        <div class="space-y-6 pt-4">
          <p v-if="!pastRounds.length" class="opacity-70">Nenhuma rodada anterior.</p>
          <section v-for="r in pastRounds" :key="r.number" class="space-y-2">
            <h3 class="text-lg font-bold">{{ r.label }}</h3>
            <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <PodCard v-for="pod in r.pods" :key="pod.table" :tournament="t" :pod="pod" />
            </div>
          </section>
        </div>
      </template>

      <!-- Configurações -->
      <template #settings>
        <div class="max-w-2xl space-y-6 pt-4">
          <TournamentSettingsForm v-model="t.settings" :player-count="activeCount" :lock-scoring-type="anyResults" />
          <div class="flex flex-wrap gap-2">
            <UButton variant="outline" icon="ic:round-save-alt" label="Exportar backup (JSON)" @click="exportBackup" />
            <UButton variant="outline" icon="ic:round-table-view" label="Exportar classificação (CSV)" @click="exportStandings" />
            <UButton v-if="t.status === 'finished'" variant="outline" icon="ic:round-lock-open" label="Reabrir torneio" @click="reopen(t!)" />
            <UButton color="error" variant="soft" icon="ic:round-delete-forever" label="Excluir torneio" @click="deleteTournament" />
          </div>
        </div>
      </template>
    </UTabs>
  </UContainer>

  <UContainer v-else class="py-10">
    <p>Torneio não encontrado.</p>
    <UButton to="/" class="mt-4" label="Voltar" />
  </UContainer>
</template>

<script setup lang="ts">
import { computeStandings } from '~/domain/standings'
import { PAIRING_METHOD_OPTIONS, SCORING_TYPE_OPTIONS, TOP_CUT_OPTIONS } from '~/domain/settings'
import { effectiveTopCut } from '~/domain/topcut'
import {
  activePlayers, addPlayer, advance, currentRound, dropPlayer, hasReportedResults, nextStep, playerName, removePlayer, reopen,
  reportResult, resultKindFor, undoCurrentRound, undropPlayer, type NewPlayer,
} from '~/domain/tournament'
import type { PlayerSource } from '~/domain/types'

const route = useRoute()
const toast = useToast()
const { useTournament, remove } = useTournaments()
const t = useTournament(() => String(route.params.id))

const { timerId, palette, startRound } = useRoundTimer()
const { isOpen: pipOpen, isSupported: pipSupported, openPiP, closePiP } = usePiP()
const { isMuted, toggleMute } = useSound()

const SOURCE_LABEL: Record<PlayerSource, string> = { manual: 'manual', csv: 'lista', eventlink: 'EventLink' }

const tabs = [
  { label: 'Rodada', icon: 'ic:round-table-restaurant', slot: 'round' as const, value: 'round' },
  { label: 'Jogadores', icon: 'ic:round-people', slot: 'players' as const, value: 'players' },
  { label: 'Classificação', icon: 'ic:round-leaderboard', slot: 'standings' as const, value: 'standings' },
  { label: 'Histórico', icon: 'ic:round-history', slot: 'history' as const, value: 'history' },
  { label: 'Configurações', icon: 'ic:round-settings', slot: 'settings' as const, value: 'settings' },
]
const tab = ref(t.value?.rounds.length ? 'round' : 'players')

const round = computed(() => (t.value ? currentRound(t.value) : undefined))
const pastRounds = computed(() => (t.value ? t.value.rounds.slice(0, -1).reverse() : []))
const reported = computed(() => round.value?.pods.filter(p => p.result && !p.bye).length ?? 0)
const playablePods = computed(() => round.value?.pods.filter(p => !p.bye).length ?? 0)
const anyResults = computed(() => t.value?.rounds.some(hasReportedResults) ?? false)
const roundMinutes = computed(() => (round.value?.stage === 'top' ? t.value!.settings.topCutMinutes : t.value!.settings.roundMinutes))
const activeCount = computed(() => (t.value ? activePlayers(t.value).length : 0))
const standings = computed(() => (t.value ? computeStandings(t.value) : []))
const step = computed(() => nextStep(t.value!))
const champion = computed(() => t.value?.players.find(p => p.id === t.value?.championId))
const canRegister = computed(() => t.value?.status === 'registration' || t.value?.status === 'swiss')
const cutSize = computed(() => (t.value ? effectiveTopCut(t.value.settings.topCut, activeCount.value) || undefined : undefined))
const rulesSummary = computed(() => {
  const s = t.value!.settings
  const method = PAIRING_METHOD_OPTIONS.find(o => o.value === s.pairing.method)?.label
  const scoring = s.scoring.type === 'wdl'
    ? `${s.scoring.win}/${s.scoring.draw}/${s.scoring.loss}`
    : `${SCORING_TYPE_OPTIONS.find(o => o.value === 'placement')!.label.toLowerCase()} ${s.scoring.placement.slice(0, 4).join('/')}`
  const leftovers = s.pairing.incompletePods === 'byes' ? 'byes' : 'mesas de 3'
  const top = TOP_CUT_OPTIONS.find(o => o.value === s.topCut)?.label ?? ''
  return `${method} · ${leftovers} · pontuação ${scoring} · ${top}`
})

const stepLabel = computed(() => {
  const s = step.value
  switch (s.kind) {
    case 'swiss': return `Parear rodada ${s.number}`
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

function runNextStep() {
  guard(() => {
    const created = advance(t.value!)
    if (created) {
      tab.value = 'round'
      toast.add({ title: `${created.label} pareada`, description: 'Inicie o timer quando os jogadores estiverem sentados.', color: 'success' })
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
  downloadFile(`${fileBase.value}.json`, JSON.stringify(t.value, null, 2))
}

function exportPlayers() {
  downloadFile(`${fileBase.value}-jogadores.csv`, toCsv([
    ['nome', 'email', 'comandante'],
    ...t.value!.players.map(p => [p.name, p.email, p.commander]),
  ]), 'text/csv')
}

function exportStandings() {
  downloadFile(`${fileBase.value}-classificacao.csv`, toCsv([
    ['posicao', 'nome', 'email', 'comandante', 'pontos', 'vitorias', 'empates', 'derrotas', 'byes', 'ow%', 'drop'],
    ...standings.value.map(s => [
      s.rank, s.player.name, s.player.email, s.player.commander, s.points, s.wins, s.draws, s.losses, s.byes,
      (s.opponentWinRate * 100).toFixed(2), s.dropped ? 'sim' : '',
    ]),
  ]), 'text/csv')
}

function deleteTournament() {
  if (!confirm(`Excluir “${t.value!.settings.name}” e todos os dados dos jogadores? Esta ação não pode ser desfeita.`)) return
  remove(t.value!.id)
  navigateTo('/')
}
</script>

<style scoped>
.players th, .players td { padding: 0.25rem 0.5rem; border-bottom: 1px solid var(--ui-border); }
.round-timer { container-type: inline-size; }
.round-timer :deep([data-slot="root"]) { width: 100%; max-width: none; }
.round-timer :deep(.timer-display) { font-size: 24cqw; text-align: center; }
</style>
