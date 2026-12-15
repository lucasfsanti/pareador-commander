<template>
  <CgArtFocusEditor :arts="editable" help="Arraste o ponto amarelo (ou use as setas) se o recorte não pegar o rosto. Vale para todas as telas e fica salvo para esta carta." @change="apply" />
</template>

<script setup lang="ts">
import { cardKey, splitCommanders } from '~/domain/commanders'

/**
 * Ajuste do foco das artes dos comandantes, sobre o `CgArtFocusEditor` do
 * `@countergamehouse/components`. O foco fica salvo para a carta
 * (`setManualFocus`) e vale em todas as telas.
 */
const props = defineProps<{ commander?: string }>()
const emit = defineEmits<{ change: [key: string, focus: { fx: number; fy: number } | undefined] }>()

const arts = useCommanderArt(() => splitCommanders(props.commander))
const editable = computed(() => arts.value
  .filter(a => a.info?.artUrl)
  .map(a => ({ key: a.key, name: a.name, url: a.info!.artUrl!, focus: a.focus })))

function apply(key: string, focus: { fx: number; fy: number } | undefined) {
  const art = arts.value.find(a => a.key === key)
  if (!art) return
  setManualFocus(art.name, focus)
  emit('change', cardKey(art.name), focus)
}
</script>
