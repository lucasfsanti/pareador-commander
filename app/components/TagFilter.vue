<template>
  <nav v-if="options.length" class="tagf" aria-label="Filtrar por tipo de torneio">
    <span class="tagf__label"><UIcon name="ic:round-filter-list" />Tipo</span>
    <button type="button" class="cg-chip tagf__chip" :class="model ? 'cg-chip--ghost' : 'cg-chip--y'" :aria-pressed="!model" @click="model = undefined">
      Todos
    </button>
    <button
      v-for="t in options"
      :key="t"
      type="button"
      class="cg-chip tagf__chip"
      :class="isOn(t) ? 'cg-chip--y' : 'cg-chip--ghost'"
      :aria-pressed="isOn(t)"
      @click="model = isOn(t) ? undefined : t"
    >
      {{ t }}
    </button>
  </nav>
</template>

<script setup lang="ts">
import { tagKey } from '~/domain/tags'

/**
 * Filtro por tipo de torneio (tags), para o fundo roxo das páginas. Some
 * quando não há tags. Um tipo por vez; clicar de novo volta para "Todos".
 */
const props = defineProps<{ tags: string[] }>()
const model = defineModel<string | undefined>()

const isOn = (t: string) => !!model.value && tagKey(model.value) === tagKey(t)
/** Tipos disponíveis, mais o escolhido se ele não estiver entre eles (ex.: link antigo). */
const options = computed(() => (model.value && !props.tags.some(isOn) ? [...props.tags, model.value] : props.tags))
</script>

<style scoped>
.tagf { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.tagf__label { display: inline-flex; align-items: center; gap: 6px; margin-right: 4px; color: var(--branco); font: 600 12px/1 var(--f-sans); letter-spacing: .15em; text-transform: uppercase; }
.tagf__chip { cursor: pointer; text-transform: none; letter-spacing: .04em; font-size: 13px; }
.tagf__chip.cg-chip--ghost:hover { border-color: var(--branco); }
</style>
