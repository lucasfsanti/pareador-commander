<template>
  <div class="mtr">
    <p v-if="pod.result" class="mtr__done">
      <UIcon name="ic:round-verified" class="size-5" />
      <span><b>{{ describeResult(tournament, pod.result) }}</b> · confirmado pelo organizador</span>
    </p>

    <template v-else-if="!editing">
      <p class="mtr__title">Resultado da mesa</p>
      <p v-if="!summary.groups.length" class="mtr__empty">Ninguém lançou o resultado ainda.</p>
      <div v-for="g in summary.groups" :key="resultKey(g.result)" class="mtr__group" :class="{ 'mtr__group--mine': g.entryIds.includes(myEntryId) }">
        <div class="mtr__text">
          <b>{{ describeResult(tournament, g.result) }}</b>
          <span>{{ reporters(g) }}</span>
        </div>
        <div class="mtr__acts">
          <template v-if="g.entryIds.includes(myEntryId)">
            <span class="cg-chip cg-chip--dark">Seu lançamento</span>
            <UButton size="sm" variant="outline" icon="ic:round-undo" label="Desfazer" :loading="busy" @click="emit('withdraw')" />
          </template>
          <UButton v-else size="sm" icon="ic:round-thumb-up" label="Concordo" :loading="busy" @click="emit('submit', g.result)" />
        </div>
      </div>
      <p v-if="summary.divergent" class="mtr__warn">
        <UIcon name="ic:round-warning-amber" class="size-4" />Há resultados diferentes: o organizador vai decidir.
      </p>
      <div class="mtr__foot">
        <span class="mtr__hint">Só vale depois que o organizador confirmar.</span>
        <UButton
          :variant="summary.groups.length ? 'outline' : 'solid'"
          icon="ic:round-emoji-events"
          :label="summary.groups.length ? 'Lançar outro resultado' : 'Lançar resultado'"
          @click="startEditing"
        />
      </div>
    </template>

    <template v-else>
      <p class="mtr__title">{{ resultKind === 'ranking' ? 'Toque do 1º ao último colocado' : 'Toque no troféu de quem venceu, ou em Empate' }}</p>
      <PodCard :tournament="tournament" :pod="draftPod" :result-kind="resultKind" editable compact @report="r => { draft = r }" />
      <div class="mtr__foot">
        <UButton variant="ghost" label="Cancelar" @click="() => { editing = false }" />
        <UButton icon="ic:round-send" label="Enviar resultado" :disabled="!draft" :loading="busy" @click="send" />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { describeResult, joinNames, podReports, resultKey, type ReportGroup, type ResultReport } from '~/domain/resultReports'
import { playerName } from '~/domain/tournament'
import type { Pod, PodResult, Round, Tournament } from '~/domain/types'

const props = defineProps<{
  tournament: Tournament
  round: Round
  pod: Pod
  /** Inscrição do jogador logado nesta mesa. */
  myEntryId: string
  /** Lançamentos da mesa (o do jogador e os dos colegas). */
  reports: ResultReport[]
  resultKind: 'wdl' | 'ranking'
  busy?: boolean
}>()

const emit = defineEmits<{ submit: [result: PodResult]; withdraw: [] }>()

const summary = computed(() => podReports(props.tournament, props.round, props.pod, props.reports))
const editing = ref(false)
const draft = ref<PodResult>()
const draftPod = computed<Pod>(() => ({ ...props.pod, result: draft.value }))

/** "Ana lançou · Bia concordou", com "você" no lugar do próprio nome. */
function reporters(g: ReportGroup): string {
  const names = g.entryIds.map(id => (id === props.myEntryId ? 'você' : playerName(props.tournament, id)))
  const [first, ...others] = names
  const head = first === 'você' ? 'Você lançou' : `${first} lançou`
  if (!others.length) return head
  return `${head} · ${joinNames(others)} ${others.length === 1 ? 'concordou' : 'concordaram'}`
}

function startEditing() {
  draft.value = undefined
  editing.value = true
}

function send() {
  if (!draft.value) return
  emit('submit', draft.value)
}

// Enviado com sucesso (o lançamento do jogador apareceu): fecha o editor.
watch(() => props.reports, () => {
  if (editing.value && draft.value && props.reports.some(r => r.entryId === props.myEntryId && resultKey(r.result) === resultKey(draft.value!))) editing.value = false
})
</script>

<style scoped>
.mtr { display: flex; flex-direction: column; gap: 10px; width: 100%; }
.mtr__title { margin: 0; font: 600 13px/1.1 var(--f-sans); letter-spacing: .18em; text-transform: uppercase; }
.mtr__empty { margin: 0; font: 500 15px/1.4 var(--f-sans); }
.mtr__done { display: flex; align-items: center; gap: 8px; margin: 0; font: 500 15px/1.4 var(--f-sans); }
.mtr__group { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; padding: 10px 14px; background: var(--branco); border: 2px solid var(--dark); border-radius: 14px; }
.mtr__group--mine { box-shadow: inset 6px 0 0 var(--magia); }
.mtr__text { display: flex; flex-direction: column; min-width: 0; }
.mtr__text b { font: 600 16px/1.25 var(--f-sans); }
.mtr__text span { font: 500 13px/1.3 var(--f-sans); color: var(--tinta-2); }
.mtr__acts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.mtr__warn { display: flex; align-items: center; gap: 6px; margin: 0; font: 600 14px/1.3 var(--f-sans); }
.mtr__foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px 12px; }
.mtr__hint { margin-right: auto; font: 500 13px/1.3 var(--f-sans); }
</style>
