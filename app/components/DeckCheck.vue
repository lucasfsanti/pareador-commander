<template>
  <div class="deck">
    <p v-if="deck.commanders.length" class="deck__ok">
      <UIcon name="ic:round-shield" />
      <span><strong>{{ deck.commanders.join(' + ') }}</strong> · {{ deck.mainCount + deck.companionCount }} cartas<template v-if="deck.companionCount"> com companion</template><template v-if="deck.name"> · “{{ deck.name }}”</template></span>
    </p>
    <p v-for="e in deck.errors" :key="e" class="deck__err">✕ {{ e }}</p>
    <p v-for="w in deck.warnings" :key="w" class="deck__warn">⚠ {{ w }}</p>
    <p v-if="!deck.errors.length && !deck.warnings.length" class="deck__ok">✓ Lista válida.</p>
  </div>
</template>

<script setup lang="ts">
import type { ParsedDeck } from '~/domain/decklist'

/** Resultado da validação de uma lista no formato MTG Arena (comandante, avisos e erros). */
defineProps<{ deck: ParsedDeck }>()
</script>

<style scoped>
.deck { display: flex; flex-direction: column; gap: 6px; font: 500 14px/1.35 var(--f-sans); }
.deck p { display: flex; align-items: center; gap: 8px; margin: 0; padding: 8px 12px; border-radius: 12px; }
.deck__ok { background: #E2F3E9; color: var(--verde); }
.deck__err { background: #FBE4E2; color: var(--vermelho); }
.deck__warn { background: #FFF3C4; color: #6B4B00; }
</style>
