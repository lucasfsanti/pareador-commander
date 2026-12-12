<template>
  <div class="mtr">
    <!-- Lançado pelo organizador: não muda mais. -->
    <p v-if="locked" class="mtr__done">
      <UIcon name="ic:round-verified" class="size-5" />
      <span><b>{{ describeResult(tournament, pod.result!) }}</b> · lançado pelo organizador</span>
    </p>

    <!-- Alguém já lançou: confirmar ou lançar outro (contestar). -->
    <template v-else-if="!showEditor">
      <p class="mtr__title">{{ summary.divergent ? 'Resultado contestado' : 'Resultado lançado' }}</p>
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
          <UButton v-else size="sm" icon="ic:round-check" label="Confirmar" :loading="busy" @click="emit('submit', g.result)" />
        </div>
      </div>
      <p class="mtr__hint" :class="{ 'mtr__hint--warn': summary.divergent }">
        <UIcon :name="summary.divergent ? 'ic:round-warning-amber' : 'ic:round-info'" class="size-4 shrink-0" />
        <span>{{ hint }}</span>
      </p>
      <div class="mtr__foot">
        <UButton variant="outline" icon="ic:round-emoji-events" label="Lançar outro resultado" @click="startEditing" />
      </div>
    </template>

    <!-- Ninguém lançou ainda (ou o jogador quer lançar outro): o editor já aberto. -->
    <template v-else>
      <p class="mtr__title">{{ resultKind === 'ranking' ? 'Lançar resultado: toque do 1º ao último' : 'Lançar resultado: toque no troféu de quem venceu' }}</p>
      <PodCard :tournament="tournament" :pod="draftPod" :result-kind="resultKind" editable compact headless class="mtr__pod" @report="r => { draft = r }" />
      <div class="mtr__foot">
        <UButton v-if="summary.groups.length" variant="ghost" label="Cancelar" @click="() => { editing = false }" />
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
/** O organizador lançou a mesa: os jogadores não lançam mais. */
const locked = computed(() => !!props.pod.result && props.pod.resultBy !== 'players')
const editing = ref(false)
/** Abre direto no editor enquanto ninguém lançou o resultado. */
const showEditor = computed(() => !locked.value && (editing.value || !summary.value.groups.length))
const draft = ref<PodResult>()
const draftPod = computed<Pod>(() => ({ ...props.pod, result: draft.value, resultBy: undefined }))
const hint = computed(() => {
  if (summary.value.divergent) return 'Há resultados diferentes: o organizador vai decidir.'
  if (props.pod.result) return 'Valendo. Se estiver errado, lance outro resultado antes do fim da rodada.'
  return 'Vale sem o organizador. Se estiver errado, lance outro resultado.'
})

/** "Ana lançou · Bia confirmou", com "você" no lugar do próprio nome. */
function reporters(g: ReportGroup): string {
  const names = g.entryIds.map(id => (id === props.myEntryId ? 'você' : playerName(props.tournament, id)))
  const [first, ...others] = names
  const head = first === 'você' ? 'Você lançou' : `${first} lançou`
  if (!others.length) return head
  return `${head} · ${joinNames(others)} ${others.length === 1 ? 'confirmou' : 'confirmaram'}`
}

function startEditing() {
  draft.value = undefined
  editing.value = true
}

function send() {
  if (!draft.value) return
  emit('submit', draft.value)
}

// Editor reaberto (ex.: desfez o lançamento) ou rodada nova: começa em branco.
watch(showEditor, (open) => { if (open) draft.value = undefined })
watch(() => `${props.round.number}|${props.pod.table}`, () => {
  editing.value = false
  draft.value = undefined
})

// Enviado com sucesso (o lançamento do jogador apareceu): fecha o editor.
watch(() => props.reports, () => {
  if (editing.value && draft.value && props.reports.some(r => r.entryId === props.myEntryId && resultKey(r.result) === resultKey(draft.value!))) editing.value = false
})
</script>

<style scoped>
.mtr { display: flex; flex-direction: column; gap: 10px; flex: 1 1 360px; min-width: 0; max-width: 640px; }
.mtr__title { margin: 0; font: 600 13px/1.2 var(--f-sans); letter-spacing: .12em; text-transform: uppercase; }
.mtr__done { display: flex; align-items: center; gap: 8px; margin: 0; font: 500 15px/1.4 var(--f-sans); }
.mtr__group { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; padding: 10px 14px; background: var(--branco); border: 2px solid var(--dark); border-radius: 14px; }
.mtr__group--mine { box-shadow: inset 6px 0 0 var(--magia); }
.mtr__text { display: flex; flex-direction: column; min-width: 0; }
.mtr__text b { font: 600 16px/1.25 var(--f-sans); }
.mtr__text span { font: 500 13px/1.3 var(--f-sans); color: var(--tinta-2); }
.mtr__acts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.mtr__hint { display: flex; align-items: flex-start; gap: 6px; margin: 0; font: 500 13px/1.35 var(--f-sans); }
.mtr__hint--warn { font-weight: 600; font-size: 14px; }
.mtr__foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px 12px; }
</style>
