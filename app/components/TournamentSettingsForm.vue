<template>
  <div class="space-y-8">
    <!-- Geral -->
    <section class="space-y-4">
      <h3 class="section-title">Evento</h3>
      <div class="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <UFormField label="Nome do torneio" required>
          <UInput v-model="settings.name" class="w-full" />
        </UFormField>
        <UFormField label="Data">
          <UInput v-model="settings.date" type="date" class="w-full" />
        </UFormField>
      </div>
      <UFormField
        label="Tags"
        help="Separam as estatísticas de jogadores e comandantes e filtram o histórico. Escolha uma tag da lista ou digite uma nova e tecle Enter."
      >
        <UInputMenu
          v-model="tags"
          v-model:search-term="tagSearch"
          v-model:open="tagMenuOpen"
          :items="picker.items.value"
          multiple
          create-item
          ignore-filter
          open-on-click
          icon="ic:round-sell"
          placeholder="Escolha ou crie tags…"
          class="w-full"
          :ui="{ content: 'tag-picker' }"
          @create="addTag"
        >
          <template #create-item-label="{ item }">Criar a tag “{{ item }}”</template>
          <template #content-bottom>
            <p v-if="picker.loading.value" class="tag-picker__more">Carregando tags…</p>
          </template>
        </UInputMenu>
      </UFormField>
    </section>

    <!-- Rodadas e tempo -->
    <section class="space-y-4">
      <h3 class="section-title">Rodadas e tempo</h3>
      <div class="grid gap-4 sm:grid-cols-3">
        <UFormField label="Rodadas" :help="playerCount ? `Sugestão para ${playerCount} jogadores: ${suggested}` : undefined">
          <UInputNumber v-model="settings.swissRounds" :min="1" :max="15" class="w-full" />
        </UFormField>
        <UFormField label="Tempo da rodada (min)">
          <UInputNumber v-model="settings.roundMinutes" :min="10" :max="240" :step="5" class="w-full" />
        </UFormField>
        <UFormField v-if="settings.topCut" label="Tempo do top cut (min)">
          <UInputNumber v-model="settings.topCutMinutes" :min="10" :max="240" :step="5" class="w-full" />
        </UFormField>
      </div>
    </section>

    <!-- Pareamento -->
    <section class="space-y-4">
      <h3 class="section-title">Pareamento</h3>
      <UFormField label="Tipo de pareamento">
        <URadioGroup v-model="settings.pairing.method" :items="PAIRING_METHOD_OPTIONS" variant="card" orientation="horizontal" class="w-full" :ui="radioUi" />
      </UFormField>
      <UFormField label="Quando sobram jogadores (total não múltiplo de 4)">
        <URadioGroup v-model="settings.pairing.incompletePods" :items="INCOMPLETE_POD_OPTIONS" variant="card" orientation="horizontal" class="w-full" :ui="radioUi" />
      </UFormField>
      <UFormField label="Ordem de assento">
        <URadioGroup v-model="settings.pairing.seating" :items="SEATING_OPTIONS" variant="card" orientation="horizontal" class="w-full" :ui="radioUi" />
      </UFormField>
      <USwitch v-model="settings.pairing.avoidRematches" label="Evitar reencontros" description="Minimiza jogadores que já dividiram mesa no torneio." />
      <UFormField
        v-if="settings.pairing.method === 'swiss' && settings.pairing.avoidRematches"
        label="Pair-down: diferença máxima de pontos"
        :help="`Para evitar reencontro, um jogador pode descer de mesa trocando de lugar com alguém de até ${pairDownGap} pontos a menos; acima disso, repete o oponente. ${settings.pairing.maxPairDownGap === undefined ? 'Automático: vitória + empate.' : ''}`"
      >
        <div class="flex flex-wrap items-center gap-2">
          <UInputNumber v-model="pairDownGap" :min="0" class="w-40" />
          <UButton
            v-if="settings.pairing.maxPairDownGap !== undefined"
            size="sm" variant="outline" icon="ic:round-autorenew" :label="`Automático (${autoPairDownGap})`"
            @click="() => { delete settings.pairing.maxPairDownGap }"
          />
        </div>
      </UFormField>
    </section>

    <!-- Pontuação -->
    <section class="space-y-4">
      <h3 class="section-title">Pontuação</h3>
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-sm text-tinta">Modelos:</span>
        <UButton
          v-for="preset in availablePresets"
          :key="preset.label"
          size="sm"
          :variant="activePreset === preset ? 'solid' : 'outline'"
          :icon="activePreset === preset ? 'ic:round-check' : undefined"
          :aria-pressed="activePreset === preset"
          :label="preset.label"
          @click="applyPreset(preset.scoring)"
        />
        <span v-if="!activePreset" class="text-sm text-tinta">Personalizada</span>
      </div>
      <UFormField label="Tipo de pontuação" :help="lockScoringType ? 'Não pode mudar depois que há resultados lançados.' : undefined">
        <URadioGroup
          v-model="settings.scoring.type"
          :items="SCORING_TYPE_OPTIONS"
          :disabled="lockScoringType"
          variant="card"
          orientation="horizontal"
          class="w-full"
          :ui="radioUi"
        />
      </UFormField>
      <div v-if="settings.scoring.type === 'wdl'" class="grid gap-4 grid-cols-2 sm:grid-cols-4">
        <UFormField label="Vitória"><UInputNumber v-model="settings.scoring.win" :min="1" class="w-full" /></UFormField>
        <UFormField label="Empate"><UInputNumber v-model="settings.scoring.draw" :min="0" class="w-full" /></UFormField>
        <UFormField label="Derrota"><UInputNumber v-model="settings.scoring.loss" :min="0" class="w-full" /></UFormField>
        <UFormField v-if="settings.pairing.incompletePods === 'byes'" label="Bye"><UInputNumber v-model="settings.scoring.bye" :min="0" class="w-full" /></UFormField>
      </div>
      <div v-else class="grid gap-4 grid-cols-2 sm:grid-cols-5">
        <UFormField v-for="(_, i) in 4" :key="i" :label="`${i + 1}º lugar`">
          <UInputNumber v-model="settings.scoring.placement[i]" :min="0" class="w-full" />
        </UFormField>
        <UFormField v-if="settings.pairing.incompletePods === 'byes'" label="Bye"><UInputNumber v-model="settings.scoring.bye" :min="0" class="w-full" /></UFormField>
      </div>
      <p class="text-sm text-tinta">
        <template v-if="settings.scoring.type === 'wdl'">
          Empate: os jogadores ainda vivos no fim do tempo empatam; quem foi eliminado antes leva derrota.
        </template>
        <template v-else>
          Na mesa, marque os jogadores na ordem de colocação (1º = último sobrevivente). Mesas de 3 usam os pontos de 1º a 3º.
          No top cut, vale apenas quem vence a mesa.
        </template>
        Desempates: pontos → OW% → vitórias → sorteio.
      </p>
    </section>

    <!-- Top cut -->
    <section class="space-y-4">
      <h3 class="section-title">Top cut</h3>
      <USwitch
        :model-value="settings.topCut > 0"
        label="Com top cut"
        description="Depois das rodadas, os melhores colocados disputam semifinais e/ou final."
        @update:model-value="toggleTopCut"
      />
      <UFormField v-if="settings.topCut" label="Formato">
        <USelect v-model="settings.topCut" :items="TOP_CUT_OPTIONS.filter(o => o.value)" class="w-full sm:w-96" />
      </UFormField>
    </section>
  </div>
</template>

<script setup lang="ts">
import { suggestedSwissRounds } from '~/domain/pods'
import { normalizeTag, normalizeTags } from '@countergamehouse/libs/evento/tags'
import {
  defaultPairDownGap, INCOMPLETE_POD_OPTIONS, matchingPreset, PAIRING_METHOD_OPTIONS, SCORING_PRESETS, SCORING_TYPE_OPTIONS,
  SEATING_OPTIONS, TOP_CUT_OPTIONS,
} from '~/domain/settings'
import type { ScoringConfig, TopCutSize, TournamentSettings } from '~/domain/types'

const props = defineProps<{ playerCount?: number; lockScoringType?: boolean }>()
const settings = defineModel<TournamentSettings>({ required: true })
const suggested = computed(() => suggestedSwissRounds(props.playerCount ?? 0))
const radioUi = { fieldset: 'grid gap-2 sm:grid-cols-2 w-full', item: 'w-full' }

// Tags do torneio: as do catálogo no banco (padrão e já usadas, mesmo de torneios
// excluídos), 25 por vez: a primeira página ao abrir o formulário, as outras ao rolar.
const tagSearch = ref('')
const tagMenuOpen = ref(false)
const picker = useTagPicker(tagSearch)
const tags = computed({
  get: () => settings.value.tags ?? [],
  set: (value: string[]) => { settings.value.tags = normalizeTags(value) },
})

/** Área de rolagem da lista (o menu é renderizado fora do formulário). */
let viewport: HTMLElement | null = null
/** Perto do fim da lista (ou sem rolagem ainda): pede a próxima página. */
function loadMoreIfNeeded() {
  if (viewport && viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 48) picker.more()
}
watch(tagMenuOpen, async (open) => {
  viewport?.removeEventListener('scroll', loadMoreIfNeeded)
  viewport = null
  if (!open) return
  await nextTick()
  viewport = document.querySelector<HTMLElement>('.tag-picker [data-slot="viewport"]')
  viewport?.addEventListener('scroll', loadMoreIfNeeded, { passive: true })
})
// Página nova que não chega a encher a lista: pede a seguinte.
watch(() => picker.items.value.length, () => nextTick(loadMoreIfNeeded))
onBeforeUnmount(() => viewport?.removeEventListener('scroll', loadMoreIfNeeded))
function addTag(item: string) {
  const tag = normalizeTag(item)
  if (tag) tags.value = [...tags.value, tag]
  tagSearch.value = ''
}

const activePreset = computed(() => matchingPreset(settings.value.scoring))
const autoPairDownGap = computed(() => defaultPairDownGap(settings.value.scoring))
/** Mostra o limite em vigor; ao editar, passa a valer o número escolhido (sai do automático). */
const pairDownGap = computed({
  get: () => settings.value.pairing.maxPairDownGap ?? autoPairDownGap.value,
  set: (value: number | null | undefined) => {
    if (typeof value !== 'number') return
    // Enquanto estiver no automático, digitar o próprio valor automático não fixa nada.
    if (settings.value.pairing.maxPairDownGap === undefined && value === autoPairDownGap.value) return
    settings.value.pairing.maxPairDownGap = value
  },
})
const availablePresets = computed(() =>
  props.lockScoringType ? SCORING_PRESETS.filter(p => p.scoring.type === settings.value.scoring.type) : SCORING_PRESETS,
)

function applyPreset(preset: Partial<ScoringConfig>) {
  settings.value.scoring = { ...settings.value.scoring, ...preset, placement: [...(preset.placement ?? settings.value.scoring.placement)] }
}

let lastTopCut: TopCutSize = settings.value.topCut || 4
function toggleTopCut(on: boolean) {
  if (on) settings.value.topCut = lastTopCut
  else {
    lastTopCut = settings.value.topCut || lastTopCut
    settings.value.topCut = 0
  }
}
</script>

<style scoped>
.tag-picker__more { padding: 6px 10px; color: var(--ui-text-muted); font-size: 12px; text-align: center; }
.section-title {
  font: 400 22px/1.05 var(--f-display);
  letter-spacing: .04em;
  text-transform: uppercase;
  color: var(--dark);
  border-bottom: 2px solid var(--lilas);
  padding-bottom: 8px;
}
</style>
