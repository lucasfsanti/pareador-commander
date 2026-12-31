<template>
  <span class="set" :aria-label="label">
    <span class="cg-tag" :class="hasCommander ? 'cg-tag--dark' : 'cg-tag--line set--off'">
      <UIcon :name="hasCommander ? 'ic:round-check' : 'ic:round-close'" class="set__ic" />Comandante
    </span>
    <span class="cg-tag" :class="hasDeck ? 'cg-tag--dark' : 'cg-tag--line set--off'">
      <UIcon :name="hasDeck ? 'ic:round-check' : 'ic:round-close'" class="set__ic" />Lista
    </span>
  </span>
</template>

<script setup lang="ts">
import type { Player } from '~/domain/types'

/**
 * Antes do sorteio da 1ª rodada, o comandante e a lista dos outros jogadores
 * ficam secretos (`domain/secrecy.ts`), mas o organizador precisa saber quem
 * já cadastrou cada um: estas etiquetas dizem só se existem, sem mostrar o
 * conteúdo. A lista conta com o texto ou só com o link do deck.
 */
const props = defineProps<{ player: Pick<Player, 'commander' | 'decklist' | 'deckUrl'> }>()
const hasCommander = computed(() => !!props.player.commander?.trim())
const hasDeck = computed(() => !!(props.player.decklist?.trim() || props.player.deckUrl?.trim()))
const label = computed(() => `${hasCommander.value ? 'Com comandante' : 'Sem comandante'}, ${hasDeck.value ? 'com lista' : 'sem lista'}`)
</script>

<style scoped>
.set { display: inline-flex; gap: 6px; }
.set__ic { width: 12px; height: 12px; margin-right: 3px; }
.set--off { opacity: .45; }
</style>
