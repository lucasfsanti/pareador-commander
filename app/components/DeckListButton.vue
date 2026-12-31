<template>
  <UTooltip v-if="secret" :text="available ? `O jogador mandou a lista. Ela fica secreta até ${secretUntil ?? 'o fim do torneio'}.` : 'O jogador ainda não mandou a lista.'">
    <UButton size="xs" variant="outline" :label="available ? 'Enviada' : 'Sem lista'" class="w-20 justify-center px-1 whitespace-nowrap" disabled />
  </UTooltip>
  <UButton v-else-if="available" size="xs" variant="outline" icon="ic:round-visibility" label="Lista" class="w-20 justify-center" @click="emit('open')" />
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
 * a página não mostra o botão: "Sem lista" ali seria falso. No Playoffs, nem o
 * organizador vê as listas antes do fim (`secret`): "Enviada" ou "Sem lista", desativados.
 * Antes do sorteio da 1ª rodada, o mesmo vale em qualquer torneio (a lista revela o comandante).
 */
defineProps<{
  available: boolean
  /** Lista secreta também para quem vê a página (Playoffs antes do fim; qualquer torneio antes do sorteio da 1ª rodada): diz só se foi enviada. */
  secret?: boolean
  /** Até quando a lista fica secreta, para a dica (padrão: "o fim do torneio"). */
  secretUntil?: string
}>()
const emit = defineEmits<{ open: [] }>()
</script>

