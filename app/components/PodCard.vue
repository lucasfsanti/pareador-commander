<template>
  <article class="cg-block cg-block--md pod" :class="{ 'pod--compact': compact }">
    <header v-if="!headless" class="cg-block__head pod__head">
      <span class="cg-h3">{{ podTitle(pod) }}</span>
      <span v-if="pod.bye" class="cg-chip cg-chip--dark">Folga · {{ scoring.bye }} pts</span>
      <span v-else-if="pod.result?.kind === 'win'" class="cg-chip cg-chip--ok">Vitória</span>
      <span v-else-if="pod.result?.kind === 'draw'" class="cg-chip cg-chip--y">Empate</span>
      <span v-else-if="pod.result?.kind === 'ranking'" class="cg-chip cg-chip--ok">Colocação</span>
      <span v-else-if="pendingGroups.length" class="cg-chip cg-chip--y">{{ reports?.divergent ? 'Contestada' : 'Lançada' }}</span>
      <span v-else class="cg-chip cg-chip--line">Em jogo</span>
    </header>

    <ol class="pod__rows">
      <li v-for="(id, seat) in pod.playerIds" :key="id" class="pod__row" :class="[rowClass(id), { 'pod__row--pick': swapPick === id }]">
        <span v-if="!pod.bye" class="pod__seat" title="Assento">{{ seat + 1 }}</span>
        <PlayerName :player="player(id)" :size="compact ? 'sm' : 'md'">
          <template v-if="seedOf(id) || pointsOf(id) !== undefined" #tags>
            <span v-if="pointsOf(id) !== undefined" class="pod__pts" :title="`${pointsOf(id)} pontos antes da rodada`">{{ pointsOf(id) }}<small>pts</small></span>
            <span v-if="seedOf(id)" class="cg-tag cg-tag--mana">seed {{ seedOf(id) }}</span>
          </template>
          <template v-if="placeLabel(id) || (editable && !pod.bye) || isWinner(id)" #end>
            <!-- Playoffs: montar as mesas à mão, trocando dois jogadores de lugar. -->
            <button
              v-if="canSwap"
              type="button"
              class="trophy trophy--swap"
              :class="{ on: swapPick === id }"
              :aria-pressed="swapPick === id"
              :aria-label="swapPick && swapPick !== id ? `Trocar com ${name(id)}` : `Trocar ${name(id)} de mesa`"
              :title="swapPick && swapPick !== id ? `Trocar com ${name(id)}` : `Trocar ${name(id)} de mesa`"
              @click="emit('swap', id)"
            >
              <UIcon name="ic:round-swap-horiz" />
            </button>
            <UCheckbox
              v-if="editable && mode === 'draw'"
              class="pod__check"
              :model-value="drawSelection.includes(id)"
              :aria-label="`Empate: ${name(id)}`"
              @update:model-value="toggleDraw(id)"
            />
            <span v-if="placeLabel(id)" class="cg-chip pod__place" :class="placeLabel(id) === '1º' ? 'cg-chip--y' : 'cg-chip--dark'">
              {{ placeLabel(id) }} · {{ placePoints(id) }} pts
            </span>
            <template v-if="editable && !pod.bye">
              <button
                v-if="mode === 'idle' && resultKind === 'wdl'"
                type="button"
                class="trophy"
                :class="{ on: isWinner(id) }"
                :aria-label="`Vitória de ${name(id)}`"
                :title="`Vitória de ${name(id)}`"
                @click="emit('report', { kind: 'win', winnerId: id })"
              >
                <UIcon name="ic:round-emoji-events" />
              </button>
              <button
                v-else-if="mode === 'ranking' && !rankingSelection.includes(id)"
                type="button"
                class="trophy trophy--place"
                :aria-label="`${rankingSelection.length + 1}º lugar: ${name(id)}`"
                @click="pickPlace(id)"
              >
                {{ rankingSelection.length + 1 }}º
              </button>
            </template>
            <span v-else-if="isWinner(id)" class="trophy on" aria-label="Vencedor"><UIcon name="ic:round-emoji-events" /></span>
          </template>
        </PlayerName>
      </li>
    </ol>

    <!-- Resultados lançados pelos jogadores: sem contestação já valem; aqui aparecem as versões que o organizador precisa decidir. -->
    <section v-if="editable && pendingGroups.length && mode === 'idle'" class="pod__reports" :class="{ 'pod__reports--warn': warn }">
      <p class="pod__reports-title">
        <UIcon :name="warn ? 'ic:round-warning-amber' : 'ic:round-smartphone'" class="size-4" />
        {{ reportsTitle }}
      </p>
      <div v-for="g in pendingGroups" :key="resultKey(g.result)" class="pod__report">
        <div class="pod__report-text">
          <b>{{ describeResult(tournament, g.result) }}</b>
          <span>{{ describeReporters(tournament, g) }}</span>
        </div>
        <UButton size="sm" icon="ic:round-check" :label="pod.result ? 'Usar este' : 'Confirmar'" @click="emit('report', g.result)" />
      </div>
    </section>

    <footer v-if="editable && !pod.bye" class="pod__foot">
      <template v-if="mode === 'draw'">
        <UButton size="sm" variant="ghost" label="Cancelar" @click="() => { mode = 'idle' }" />
        <UButton size="sm" :disabled="drawSelection.length < 2" label="Confirmar empate" @click="confirmDraw" />
      </template>
      <template v-else-if="mode === 'ranking'">
        <span class="me-auto self-center cg-muted">Clique do 1º ao último colocado</span>
        <UButton size="sm" variant="ghost" label="Cancelar" @click="() => { mode = 'idle' }" />
        <UButton v-if="rankingSelection.length" size="sm" variant="outline" icon="ic:round-undo" label="Voltar" @click="() => { rankingSelection.pop() }" />
      </template>
      <template v-else>
        <span v-if="pod.result && pod.resultBy === 'players'" class="me-auto self-center cg-muted pod__by"><UIcon name="ic:round-smartphone" />Lançado pelos jogadores</span>
        <span v-else-if="resultKind === 'wdl' && !pod.result" class="me-auto self-center cg-muted">Troféu = vencedor</span>
        <UButton v-if="resultKind === 'wdl'" size="sm" variant="outline" icon="ic:round-handshake" label="Empate" @click="startDraw" />
        <UButton v-else size="sm" variant="outline" icon="ic:round-format-list-numbered" :label="pod.result ? 'Refazer colocação' : 'Lançar colocação'" @click="startRanking" />
        <UButton v-if="pod.result" size="sm" variant="outline" icon="ic:round-clear" label="Limpar" @click="emit('report', undefined)" />
      </template>
    </footer>
  </article>
</template>

<script setup lang="ts">
import { describeReporters, describeResult, resultKey, sameResult, type PodReports } from '~/domain/resultReports'
import { outcomeFor, placementOf } from '~/domain/standings'
import { podTitle } from '~/domain/tournament'
import type { Pod, PodResult, Standing, Tournament } from '~/domain/types'

const props = defineProps<{
  tournament: Tournament
  pod: Pod
  /** Como o resultado é lançado: vencedor/empate ou colocação. */
  resultKind?: 'wdl' | 'ranking'
  editable?: boolean
  /** Versão menor (histórico). */
  compact?: boolean
  /** Sem o cabeçalho (mesa e situação), quando quem usa já mostra isso (ex.: "Sua mesa"). */
  headless?: boolean
  /** Pontos e V-E-D de cada jogador antes da rodada (`recordsBeforeRounds`). */
  records?: Map<string, Standing>
  /** Resultados lançados pelos jogadores nesta mesa (`podReports`), para o organizador decidir as contestações. */
  reports?: PodReports
  /** Playoffs: mostra o botão de trocar jogadores de mesa (`swapPlayers`). */
  swappable?: boolean
  /** Jogador escolhido para a troca, à espera do segundo. */
  swapPick?: string | null
}>()

const emit = defineEmits<{ report: [result: PodResult | undefined]; swap: [playerId: string] }>()

/** Troca liberada nesta mesa: sem resultado e fora dos modos de empate/colocação. */
const canSwap = computed(() => !!props.swappable && props.editable && !props.pod.bye && !props.pod.result && mode.value === 'idle')

const mode = ref<'idle' | 'draw' | 'ranking'>('idle')

/** Versões lançadas pelos jogadores que ainda não são o resultado da mesa. */
const pendingGroups = computed(() => (props.reports?.groups ?? []).filter(g => !sameResult(g.result, props.pod.result)))
/** Divergência entre os jogadores, ou entre eles e o que o organizador lançou. */
const warn = computed(() => !!props.reports?.divergent || !!props.pod.result)
const reportsTitle = computed(() => {
  if (props.pod.result) return pendingGroups.value.length > 1 ? 'Jogadores lançaram outros resultados' : 'Jogador lançou outro resultado'
  return props.reports?.divergent ? 'Resultado contestado: escolha uma versão' : 'Lançado pelos jogadores'
})
const drawSelection = ref<string[]>([])
const rankingSelection = ref<string[]>([])
const resultKind = computed(() => props.resultKind ?? 'wdl')
const scoring = computed(() => props.tournament.settings.scoring)

/** Pontos antes da rodada; somem na 1ª rodada (ninguém jogou ainda). */
const pointsOf = (id: string) => {
  const r = props.records?.get(id)
  return r && r.matches > 0 ? r.points : undefined
}

const player = (id: string) => props.tournament.players.find(p => p.id === id)
const name = (id: string) => player(id)?.name ?? '—'
const seedOf = (id: string) => {
  const index = props.tournament.topCutSeeds?.indexOf(id) ?? -1
  return props.tournament.status !== 'swiss' && index >= 0 ? index + 1 : undefined
}

function currentPlace(id: string): number | undefined {
  if (mode.value === 'ranking') {
    const i = rankingSelection.value.indexOf(id)
    return i >= 0 ? i + 1 : undefined
  }
  return props.pod.result ? placementOf(props.pod.result, id) : undefined
}
const placeLabel = (id: string) => {
  const place = currentPlace(id)
  return place ? `${place}º` : ''
}
const placePoints = (id: string) => scoring.value.placement[(currentPlace(id) ?? 1) - 1] ?? 0

function isWinner(id: string) {
  return !!props.pod.result && !props.pod.bye && outcomeFor(props.pod.result, id) === 'win'
}

function rowClass(id: string) {
  if (!props.pod.result || props.pod.bye || mode.value !== 'idle') return ''
  const outcome = outcomeFor(props.pod.result, id)
  if (outcome === 'win') return 'pod__row--win'
  if (outcome === 'draw') return 'pod__row--draw'
  return props.pod.result.kind === 'ranking' ? '' : 'pod__row--lose'
}

function startDraw() {
  drawSelection.value = props.pod.result?.kind === 'draw' ? [...props.pod.result.drawIds] : [...props.pod.playerIds]
  mode.value = 'draw'
}

function toggleDraw(id: string) {
  drawSelection.value = drawSelection.value.includes(id)
    ? drawSelection.value.filter(x => x !== id)
    : [...drawSelection.value, id]
}

function confirmDraw() {
  emit('report', { kind: 'draw', drawIds: props.pod.playerIds.filter(id => drawSelection.value.includes(id)) })
  mode.value = 'idle'
}

function startRanking() {
  rankingSelection.value = []
  mode.value = 'ranking'
}

function pickPlace(id: string) {
  rankingSelection.value.push(id)
  // O último colocado é deduzido quando só resta um jogador.
  const remaining = props.pod.playerIds.filter(p => !rankingSelection.value.includes(p))
  if (remaining.length === 1) rankingSelection.value.push(remaining[0]!)
  if (rankingSelection.value.length === props.pod.playerIds.length) {
    emit('report', { kind: 'ranking', order: [...rankingSelection.value] })
    mode.value = 'idle'
  }
}
</script>

<style scoped>
.pod { display: flex; flex-direction: column; }
.pod__head { padding: 14px 20px; }
.pod__rows { list-style: none; margin: 0; padding: 0; flex: 1; }
.pod__row { display: flex; align-items: stretch; border-bottom: 2px solid var(--lilas); }
.pod__row:last-child { border-bottom: 0; }
.pod__seat { width: 48px; flex: none; display: grid; place-items: center; font: 400 22px/1 var(--f-display); color: var(--magia); background: var(--nevoa); border-right: 2px solid var(--lilas); }
.pod__row--win .pod__seat { background: var(--amarelo); color: var(--dark); }
.pod__row--draw .pod__seat { background: var(--lilas); color: var(--dark); }
.pod__row--lose { opacity: .55; }
.pod__place { box-shadow: 0 2px 0 var(--dark); }
.pod__check { background: var(--branco); border-radius: 6px; padding: 4px; }
.pod__reports { display: flex; flex-direction: column; gap: 8px; padding: 12px 18px; background: var(--amarelo); border-top: 2px solid var(--dark); }
.pod__reports--warn { background: var(--branco); border-top-color: var(--amarelo); box-shadow: inset 6px 0 0 var(--amarelo); }
.pod__reports-title { display: flex; align-items: center; gap: 6px; margin: 0; font: 700 11px/1.2 var(--f-num); letter-spacing: .08em; text-transform: uppercase; color: var(--dark); }
.pod__report { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.pod__report-text { display: flex; flex-direction: column; min-width: 0; }
.pod__report-text b { font: 600 15px/1.25 var(--f-sans); color: var(--dark); }
.pod__report-text span { font-size: 12px; color: var(--tinta-2); }
.pod__by { display: inline-flex; align-items: center; gap: 4px; }
.pod__foot { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; padding: 12px 18px; background: var(--nevoa); border-top: 2px solid var(--lilas); }
/* Pontos logo depois do nome: só texto, em roxo, sem competir com o nome. */
.pod__pts { flex: none; display: inline-flex; align-items: baseline; gap: 2px; color: var(--magia); font: 400 18px/1 var(--f-display); font-variant-numeric: tabular-nums; letter-spacing: .02em; }
.pod__pts::before { content: '·'; margin-right: 6px; color: var(--tinta-2); }
.pod__pts small { font: 700 9px/1 var(--f-num); letter-spacing: .08em; text-transform: uppercase; color: var(--tinta-2); }
.pod--compact .pod__head { padding: 10px 16px; }
.pod--compact .pod__pts { font-size: 15px; }
.pod--compact .pod__seat { width: 38px; font-size: 18px; }

.trophy {
  width: 36px; height: 36px; flex: none; display: grid; place-items: center; border-radius: 50%;
  border: 2px solid var(--dark); background: var(--branco); color: var(--dark); box-shadow: 0 3px 0 var(--dark);
  font: 400 16px/1 var(--f-display); cursor: pointer; transition: transform .08s, box-shadow .08s;
}
.trophy :deep(svg), .trophy :deep(span) { width: 20px; height: 20px; }
button.trophy:hover { transform: translateY(1px); box-shadow: 0 2px 0 var(--dark); }
.trophy.on { background: var(--amarelo); }
span.trophy { cursor: default; }
.trophy--place { background: var(--dark); color: var(--amarelo); }
.trophy--swap { margin-right: 6px; background: var(--nevoa); }
.trophy--swap.on { background: var(--magia); color: var(--branco); }
.pod__row--pick { background: var(--nevoa); }
</style>
