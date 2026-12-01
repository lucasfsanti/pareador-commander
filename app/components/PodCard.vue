<template>
  <UCard :class="['pod-card w-full max-w-none', { 'pod-card--done': pod.result }]" :ui="{ root: 'max-w-none mx-0' }">
    <template #header>
      <div class="flex items-center justify-between gap-2">
        <span class="text-lg font-bold">{{ pod.bye ? 'Bye' : `Mesa ${pod.table}` }}</span>
        <UBadge v-if="pod.bye" color="info" variant="subtle" icon="ic:round-weekend" :label="`Folga · ${scoring.bye} pts`" />
        <UBadge v-else-if="pod.result?.kind === 'win'" color="success" variant="subtle" icon="ic:round-emoji-events" label="Vitória" />
        <UBadge v-else-if="pod.result?.kind === 'draw'" color="warning" variant="subtle" icon="ic:round-handshake" label="Empate" />
        <UBadge v-else-if="pod.result?.kind === 'ranking'" color="success" variant="subtle" icon="ic:round-format-list-numbered" label="Colocação" />
        <UBadge v-else color="neutral" variant="outline" label="Em jogo" />
      </div>
    </template>

    <ol class="space-y-1">
      <li
        v-for="(id, seat) in pod.playerIds"
        :key="id"
        class="flex items-center gap-2 rounded px-2 py-1"
        :class="rowClass(id)"
      >
        <span v-if="!pod.bye" class="w-6 shrink-0 text-sm opacity-70" title="Assento">{{ seat + 1 }}º</span>
        <UCheckbox
          v-if="editable && mode === 'draw'"
          :model-value="drawSelection.includes(id)"
          :aria-label="`Empate: ${name(id)}`"
          @update:model-value="toggleDraw(id)"
        />
        <span class="flex-1 truncate">
          {{ name(id) }}
          <span v-if="seedOf(id)" class="text-xs opacity-60"> (seed {{ seedOf(id) }})</span>
          <span v-if="commander(id)" class="block text-xs opacity-60 truncate">{{ commander(id) }}</span>
        </span>

        <!-- Colocação já lançada / em edição -->
        <UBadge
          v-if="placeLabel(id)"
          size="sm"
          :color="placeLabel(id) === '1º' ? 'success' : 'neutral'"
          variant="subtle"
          :label="`${placeLabel(id)} · ${placePoints(id)} pts`"
        />

        <template v-if="editable && !pod.bye">
          <UButton
            v-if="mode === 'idle' && resultKind === 'wdl'"
            size="xs"
            :variant="pod.result?.kind === 'win' && pod.result.winnerId === id ? 'solid' : 'ghost'"
            icon="ic:round-emoji-events"
            :aria-label="`Vitória de ${name(id)}`"
            @click="emit('report', { kind: 'win', winnerId: id })"
          />
          <UButton
            v-else-if="mode === 'ranking' && !rankingSelection.includes(id)"
            size="xs"
            variant="outline"
            :label="`${rankingSelection.length + 1}º`"
            :aria-label="`${rankingSelection.length + 1}º lugar: ${name(id)}`"
            @click="pickPlace(id)"
          />
        </template>
      </li>
    </ol>

    <template v-if="editable && !pod.bye" #footer>
      <div class="flex flex-wrap gap-2 justify-end">
        <template v-if="mode === 'draw'">
          <UButton size="sm" variant="ghost" label="Cancelar" @click="() => { mode = 'idle' }" />
          <UButton size="sm" color="warning" :disabled="drawSelection.length < 2" label="Confirmar empate" @click="confirmDraw" />
        </template>
        <template v-else-if="mode === 'ranking'">
          <span class="me-auto self-center text-xs opacity-70">Clique do 1º ao último colocado</span>
          <UButton size="sm" variant="ghost" label="Cancelar" @click="() => { mode = 'idle' }" />
          <UButton v-if="rankingSelection.length" size="sm" variant="ghost" icon="ic:round-undo" label="Voltar" @click="() => { rankingSelection.pop() }" />
        </template>
        <template v-else>
          <UButton v-if="resultKind === 'wdl'" size="sm" variant="outline" icon="ic:round-handshake" label="Empate" @click="startDraw" />
          <UButton v-else size="sm" variant="outline" icon="ic:round-format-list-numbered" :label="pod.result ? 'Refazer colocação' : 'Lançar colocação'" @click="startRanking" />
          <UButton v-if="pod.result" size="sm" variant="ghost" icon="ic:round-clear" label="Limpar" @click="emit('report', undefined)" />
        </template>
      </div>
    </template>
  </UCard>
</template>

<script setup lang="ts">
import { outcomeFor, placementOf } from '~/domain/standings'
import type { Pod, PodResult, Tournament } from '~/domain/types'

const props = defineProps<{
  tournament: Tournament
  pod: Pod
  /** Como o resultado é lançado: vencedor/empate ou colocação. */
  resultKind?: 'wdl' | 'ranking'
  editable?: boolean
}>()

const emit = defineEmits<{ report: [result: PodResult | undefined] }>()

const mode = ref<'idle' | 'draw' | 'ranking'>('idle')
const drawSelection = ref<string[]>([])
const rankingSelection = ref<string[]>([])
const resultKind = computed(() => props.resultKind ?? 'wdl')
const scoring = computed(() => props.tournament.settings.scoring)

const player = (id: string) => props.tournament.players.find(p => p.id === id)
const name = (id: string) => player(id)?.name ?? '—'
const commander = (id: string) => player(id)?.commander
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

function rowClass(id: string) {
  if (!props.pod.result || props.pod.bye || mode.value !== 'idle') return ''
  const outcome = outcomeFor(props.pod.result, id)
  if (outcome === 'win') return 'bg-success/15 font-bold'
  if (outcome === 'draw') return 'bg-warning/15'
  return props.pod.result.kind === 'ranking' ? '' : 'opacity-60'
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
