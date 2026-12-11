<template>
  <UButton v-if="available" size="xs" variant="outline" icon="ic:round-visibility" label="Lista" class="w-20 justify-center" @click="emit('open')" />
  <UButton v-else size="xs" variant="outline" label="Sem lista" class="w-20 justify-center px-1 whitespace-nowrap" disabled />
</template>

<script setup lang="ts">
/**
 * Botão da lista do deck nas listagens de jogadores: "Lista" abre a janela da
 * lista (com o link do deck, se houver); sem lista nem link, "Sem lista"
 * desativado. Os dois com a mesma largura (w-20 = 5rem), para as linhas
 * ficarem alinhadas; "Sem lista", sem ícone, com menos margem interna para caber.
 *
 * Onde as listas ainda são secretas (torneio não encerrado, para o público),
 * a página não mostra o botão: "Sem lista" ali seria falso.
 */
defineProps<{ available: boolean }>()
const emit = defineEmits<{ open: [] }>()
</script>

