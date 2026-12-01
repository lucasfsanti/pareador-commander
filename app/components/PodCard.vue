<template>
  <UCard :class="['pod-card w-full max-w-none', { 'pod-card--done': pod.result }]" :ui="{ root: 'max-w-none mx-0' }">
    <template #header>
      <div class="flex items-center justify-between gap-2">
        <span class="text-lg font-bold">Mesa {{ pod.table }}</span>
        <UBadge v-if="pod.result?.kind === 'win'" color="success" variant="subtle" icon="ic:round-emoji-events" label="Vitória" />
        <UBadge v-else-if="pod.result?.kind === 'draw'" color="warning" variant="subtle" icon="ic:round-handshake" label="Empate" />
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
        <span class="w-6 shrink-0 text-sm opacity-70">{{ seat + 1 }}º</span>
        <UCheckbox
          v-if="editable && drawMode"
          :model-value="drawSelection.includes(id)"
          :aria-label="`Empate: ${name(id)}`"
          @update:model-value="toggleDraw(id)"
        />
        <span class="flex-1 truncate">
          {{ name(id) }}
          <span v-if="seedOf(id)" class="text-xs opacity-60"> (seed {{ seedOf(id) }})</span>
          <span v-if="commander(id)" class="block text-xs opacity-60 truncate">{{ commander(id) }}</span>
        </span>
        <UButton
          v-if="editable && !drawMode"
          size="xs"
          :variant="pod.result?.kind === 'win' && pod.result.winnerId === id ? 'solid' : 'ghost'"
          icon="ic:round-emoji-events"
          :aria-label="`Vitória de ${name(id)}`"
          @click="emit('report', { kind: 'win', winnerId: id })"
        />
      </li>
    </ol>

    <template v-if="editable" #footer>
      <div class="flex flex-wrap gap-2 justify-end">
        <template v-if="drawMode">
          <UButton size="sm" variant="ghost" label="Cancelar" @click="() => { drawMode = false }" />
          <UButton size="sm" color="warning" :disabled="drawSelection.length < 2" label="Confirmar empate" @click="confirmDraw" />
        </template>
        <template v-else>
          <UButton size="sm" variant="outline" icon="ic:round-handshake" label="Empate" @click="startDraw" />
          <UButton v-if="pod.result" size="sm" variant="ghost" icon="ic:round-clear" label="Limpar" @click="emit('report', undefined)" />
        </template>
      </div>
    </template>
  </UCard>
</template>

<script setup lang="ts">
import type { Pod, PodResult, Tournament } from '~/domain/types'
import { outcomeFor } from '~/domain/standings'

const props = defineProps<{
  tournament: Tournament
  pod: Pod
  editable?: boolean
}>()

const emit = defineEmits<{ report: [result: PodResult | undefined] }>()

const drawMode = ref(false)
const drawSelection = ref<string[]>([])

const player = (id: string) => props.tournament.players.find(p => p.id === id)
const name = (id: string) => player(id)?.name ?? '—'
const commander = (id: string) => player(id)?.commander
const seedOf = (id: string) => {
  const index = props.tournament.topCutSeeds?.indexOf(id) ?? -1
  return props.tournament.status !== 'swiss' && index >= 0 ? index + 1 : undefined
}

function rowClass(id: string) {
  if (!props.pod.result) return ''
  const outcome = outcomeFor(props.pod.result, id)
  if (outcome === 'win') return 'bg-success/15 font-bold'
  if (outcome === 'draw') return 'bg-warning/15'
  return 'opacity-60'
}

function startDraw() {
  drawSelection.value = props.pod.result?.kind === 'draw' ? [...props.pod.result.drawIds] : [...props.pod.playerIds]
  drawMode.value = true
}

function toggleDraw(id: string) {
  drawSelection.value = drawSelection.value.includes(id)
    ? drawSelection.value.filter(x => x !== id)
    : [...drawSelection.value, id]
}

function confirmDraw() {
  emit('report', { kind: 'draw', drawIds: props.pod.playerIds.filter(id => drawSelection.value.includes(id)) })
  drawMode.value = false
}
</script>
