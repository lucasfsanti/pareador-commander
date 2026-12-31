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

    <!-- Inscrição -->
    <section class="space-y-4">
      <h3 class="section-title">Inscrição</h3>
      <UFormField label="O que é obrigatório" help="A lista conta com o texto ou só com o link do deck. Quem já se inscreveu continua inscrito: ao parear a rodada 1, o app avisa quem não cumpre.">
        <URadioGroup
          v-model="deckRequirement"
          :items="DECK_REQUIREMENT_OPTIONS"
          variant="card"
          orientation="horizontal"
          class="w-full"
          :ui="{ ...radioUi, fieldset: 'grid gap-2 sm:grid-cols-3 w-full' }"
        />
      </UFormField>
    </section>

    <!-- Rodadas e tempo -->
    <section class="space-y-4">
      <h3 class="section-title">Rodadas e tempo</h3>
      <div class="grid gap-4 sm:grid-cols-3">
        <UFormField v-if="!playoffs" label="Rodadas" :help="playerCount ? `Sugestão para ${playerCount} jogadores: ${suggested}` : undefined">
          <UInputNumber v-model="settings.swissRounds" :min="1" :max="15" class="w-full" />
        </UFormField>
        <UFormField v-if="!isUntimed(settings, 'rounds')" label="Tempo da rodada (min)">
          <UInputNumber v-model="settings.roundMinutes" :min="10" :max="240" :step="5" class="w-full" />
        </UFormField>
        <UFormField v-if="topStages.length && !topStages.every(s => isUntimed(settings, s))" :label="playoffs ? 'Tempo das finais (min)' : 'Tempo do top cut (min)'">
          <UInputNumber v-model="settings.topCutMinutes" :min="10" :max="240" :step="5" class="w-full" />
        </UFormField>
      </div>
      <UFormField
        label="Sem limite de tempo"
        :help="`O timer começa em 00:00 e conta para cima, sem acabar. Escolha o torneio todo ou só as etapas que não têm tempo.${roundStarted ? ' Vale na hora para a rodada em andamento, nos dois sentidos: o timer guarda o tempo já jogado (sem limite, continua contando dele; com tempo, mostra o que falta).' : ''}`"
      >
        <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Etapas sem limite de tempo">
          <UButton
            v-for="option in untimedOptions"
            :key="option.key"
            size="sm"
            :variant="option.active ? 'solid' : 'outline'"
            :icon="option.active ? 'ic:round-check' : 'ic:round-all-inclusive'"
            :aria-pressed="option.active"
            :label="option.label"
            @click="option.toggle"
          />
        </div>
      </UFormField>
    </section>

    <!-- Pareamento -->
    <section class="space-y-4">
      <h3 class="section-title">Pareamento</h3>
      <UFormField label="Tipo de pareamento" :help="methodHelp">
        <URadioGroup
          v-model="settings.pairing.method"
          :items="methodOptions"
          :disabled="started && playoffs"
          variant="card"
          orientation="horizontal"
          class="w-full"
          :ui="{ ...radioUi, fieldset: 'grid gap-2 sm:grid-cols-3 w-full' }"
        />
      </UFormField>
      <div v-if="playoffs" class="playoffs-steps">
        <p><b>Rodada 1</b> · duas mesas de 4, sorteadas (dá para trocar jogadores de mesa antes do resultado). O vencedor de cada mesa vai para a final.</p>
        <p><b>Rodada 2</b> · os 6 que não venceram jogam duas mesas de 3, com o mínimo de reencontros. O vencedor de cada mesa também vai para a final.</p>
        <p><b>Finais</b> · a Final, com os 4 classificados, vale o título; a mesa de Consolação, com os outros 4, vale o prêmio extra.</p>
        <p class="cg-muted">Em empate, avança quem está melhor na classificação (pontos → OW% → vitórias → sorteio).</p>
      </div>
      <UFormField v-if="!playoffs" label="Quando sobram jogadores (total não múltiplo de 4)">
        <URadioGroup v-model="settings.pairing.incompletePods" :items="INCOMPLETE_POD_OPTIONS" variant="card" orientation="horizontal" class="w-full" :ui="radioUi" />
      </UFormField>
      <UFormField label="Ordem de assento">
        <URadioGroup v-model="settings.pairing.seating" :items="SEATING_OPTIONS" variant="card" orientation="horizontal" class="w-full" :ui="radioUi" />
      </UFormField>
      <USwitch v-if="!playoffs" v-model="settings.pairing.avoidRematches" label="Evitar reencontros" description="Minimiza jogadores que já dividiram mesa no torneio." />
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
        <UFormField v-if="usesByes" label="Bye"><UInputNumber v-model="settings.scoring.bye" :min="0" class="w-full" /></UFormField>
      </div>
      <div v-else class="grid gap-4 grid-cols-2 sm:grid-cols-5">
        <UFormField v-for="(_, i) in 4" :key="i" :label="`${i + 1}º lugar`">
          <UInputNumber v-model="settings.scoring.placement[i]" :min="0" class="w-full" />
        </UFormField>
        <UFormField v-if="usesByes" label="Bye"><UInputNumber v-model="settings.scoring.bye" :min="0" class="w-full" /></UFormField>
      </div>
      <p class="text-sm text-tinta">
        <template v-if="settings.scoring.type === 'wdl'">
          Empate: os jogadores ainda vivos no fim do tempo empatam; quem foi eliminado antes leva derrota.
        </template>
        <template v-else>
          Na mesa, marque os jogadores na ordem de colocação (1º = último sobrevivente). Mesas de 3 usam os pontos de 1º a 3º.
          {{ playoffs ? 'Nas finais' : 'No top cut' }}, vale apenas quem vence a mesa.
        </template>
        Desempates: pontos → OW% → vitórias → sorteio.
      </p>
    </section>

    <!-- Top cut (o Playoffs já termina com a final) -->
    <section v-if="!playoffs" class="space-y-4">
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
import { PLAYOFFS_PLAYERS } from '~/domain/playoffs'
import { DECK_REQUIREMENT_OPTIONS } from '~/domain/requirements'
import { suggestedSwissRounds } from '~/domain/pods'
import { normalizeTag, normalizeTags } from '@countergamehouse/libs/evento/tags'
import {
  defaultPairDownGap, INCOMPLETE_POD_OPTIONS, isFullyUntimed, isTopCutUntimed, isUntimed, matchingPreset, PAIRING_METHOD_OPTIONS,
  SCORING_PRESETS, SCORING_TYPE_OPTIONS, SEATING_OPTIONS, setFullyUntimed, setTopCutUntimed, setUntimed, timeStagesOf, TOP_CUT_OPTIONS,
} from '~/domain/settings'
import type { DeckRequirement, ScoringConfig, TimeStage, TopCutSize, TournamentSettings } from '~/domain/types'

const props = defineProps<{
  playerCount?: number
  lockScoringType?: boolean
  /** Torneio já pareado: não dá para entrar no Playoffs nem sair dele. */
  started?: boolean
  /** Rodada atual com o timer já iniciado: mudar o tempo vale na hora para ela. */
  roundStarted?: boolean
}>()
const settings = defineModel<TournamentSettings>({ required: true })
const playoffs = computed(() => settings.value.pairing.method === 'playoffs')
const usesByes = computed(() => !playoffs.value && settings.value.pairing.incompletePods === 'byes')
/** Comandante/lista obrigatórios: ausente nas regras = Livre. */
const deckRequirement = computed({
  get: () => settings.value.deckRequirement ?? 'none',
  set: (value: DeckRequirement) => { settings.value.deckRequirement = value },
})
const methodOptions = computed(() => PAIRING_METHOD_OPTIONS.map(o => ({
  ...o,
  disabled: !!props.started && !playoffs.value && o.value === 'playoffs',
})))
const methodHelp = computed(() => {
  if (props.started) return playoffs.value ? 'O Playoffs já começou: o tipo de pareamento não muda mais.' : 'O Playoffs só pode ser escolhido antes da rodada 1.'
  if (playoffs.value && props.playerCount !== undefined && props.playerCount !== PLAYOFFS_PLAYERS) {
    return `O Playoffs precisa de exatamente ${PLAYOFFS_PLAYERS} jogadores (agora: ${props.playerCount}).`
  }
  return undefined
})

// Sem limite de tempo: o torneio todo ou só algumas etapas (rodadas, semifinais, final).
const stages = computed(() => timeStagesOf(settings.value))
const topStages = computed(() => stages.value.filter(s => s !== 'rounds'))
function stageLabel(stage: TimeStage): string {
  if (stage === 'rounds') return playoffs.value ? 'Rodadas 1 e 2' : 'Rodadas'
  if (stage === 'semifinal') return 'Semifinais'
  return playoffs.value ? 'Finais' : 'Final'
}
const untimedOptions = computed(() => {
  const all = isFullyUntimed(settings.value)
  const options = [{ key: 'all', label: 'Torneio todo', active: all, toggle: () => setFullyUntimed(settings.value, !all) }]
  if (stages.value.length < 2) return options
  for (const stage of stages.value) {
    // Com semifinais e final, um botão liga as duas de uma vez (no Top 4, "Final" já é o top cut todo).
    if (stage === 'semifinal') {
      const top = isTopCutUntimed(settings.value)
      options.push({ key: 'top', label: 'Todo o top cut', active: top, toggle: () => setTopCutUntimed(settings.value, !top) })
    }
    const active = isUntimed(settings.value, stage)
    options.push({ key: stage, label: stageLabel(stage), active, toggle: () => setUntimed(settings.value, stage, !active) })
  }
  return options
})
// Entrar no Playoffs ou sair dele volta ao padrão do formato (Playoffs: tudo sem limite; os outros: com tempo).
watch(playoffs, () => { delete settings.value.untimedStages })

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
.playoffs-steps { display: grid; gap: 6px; padding: 12px 16px; border: 2px solid var(--lilas); border-radius: 12px; background: var(--nevoa); font-size: 14px; line-height: 1.45; }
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
