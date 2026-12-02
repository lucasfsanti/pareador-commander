<template>
  <div v-if="total > pageSize" class="pager" :class="{ 'cg-block pager--standalone': standalone }">
    <span class="cg-muted cg-num pager__info">{{ first }}–{{ last }} de {{ total }}</span>
    <UPagination
      v-model:page="page"
      :total="total"
      :items-per-page="pageSize"
      :sibling-count="1"
      show-edges
      size="sm"
      variant="outline"
      active-variant="solid"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * Rodapé de paginação dos blocos (tabelas e listas). Some quando tudo cabe numa
 * página. `standalone`: fora de um bloco (ex.: embaixo de uma grade de cards),
 * vira um bloco branco próprio.
 */
const props = defineProps<{ total: number; pageSize: number; standalone?: boolean }>()
const page = defineModel<number>('page', { required: true })

const first = computed(() => (page.value - 1) * props.pageSize + 1)
const last = computed(() => Math.min(page.value * props.pageSize, props.total))
</script>

<style scoped>
.pager { position: relative; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-top: -2px; padding: 12px 24px; border-top: 2px solid var(--lilas); background: var(--branco); }
.pager__info { font-size: 13px; }
.pager--standalone { margin-top: 0; border-top: 3px solid var(--dark); border-radius: 28px; padding: 10px 22px; }
</style>
