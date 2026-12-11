<template>
  <UButton
    v-if="href"
    :to="href"
    target="_blank"
    rel="noopener noreferrer"
    external
    :size="size"
    variant="outline"
    icon="ic:round-open-in-new"
    :label="label || site"
    :title="`Abrir o deck (${site}) numa nova aba`"
  />
</template>

<script setup lang="ts">
import { deckSiteName, normalizeDeckUrl } from '~/domain/deckUrl'

/** Abre o link do deck (Moxfield, Archidekt, LigaMagic…) numa nova aba; some se não houver link válido. */
const props = withDefaults(defineProps<{
  url?: string | null
  size?: 'xs' | 'sm' | 'md' | 'lg'
  /** Texto do botão; sem ele, o nome do site ("Moxfield", "LigaMagic"…). Para colunas estreitas, ex.: "Deck". */
  label?: string
}>(), { url: undefined, size: 'xs', label: '' })

// Só http(s): o link vem de dados digitados por outras pessoas.
const href = computed(() => normalizeDeckUrl(props.url))
const site = computed(() => (href.value ? deckSiteName(href.value) : ''))
</script>
