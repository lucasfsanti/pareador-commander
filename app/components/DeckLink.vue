<template>
  <p v-if="href" class="deck-link">
    <span class="cg-kicker">Link do deck</span>
    <a :href="href" target="_blank" rel="noopener noreferrer">{{ href }}</a>
  </p>
</template>

<script setup lang="ts">
import { normalizeDeckUrl } from '~/domain/deckUrl'

/** Link do deck (Moxfield, Archidekt, LigaMagic…) como texto, na janela da lista; some se não houver link válido. */
const props = defineProps<{ url?: string | null }>()

// Só http(s): o link vem de dados digitados por outras pessoas.
const href = computed(() => normalizeDeckUrl(props.url))
</script>

<style scoped>
.deck-link { display: flex; flex-direction: column; gap: 4px; margin: 0 0 16px; padding: 12px 16px; border-radius: 16px; background: var(--nevoa); }
.deck-link a { font: 500 14px/1.35 var(--f-sans); text-decoration: underline; overflow-wrap: anywhere; }
</style>
