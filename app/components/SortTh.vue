<template>
  <th class="sortable" :class="{ num }" :aria-sort="ariaSort" :title="title">
    <button type="button" class="sort" :class="{ on: active }" @click="sort = nextSort(sort, sortKey, firstDir)">
      <span>{{ label }}</span>
      <UIcon
        :name="!active ? 'ic:round-unfold-more' : sort.dir === 'asc' ? 'ic:round-arrow-upward' : 'ic:round-arrow-downward'"
        class="sort__icon" aria-hidden="true"
      />
    </button>
  </th>
</template>

<script setup lang="ts">
/** Cabeçalho de tabela que ordena pela coluna ao clicar (o estado fica com a página, em `v-model:sort`). */
import { nextSort, type SortDir, type SortState } from '~/domain/tableSort'

const props = withDefaults(defineProps<{
  label: string
  sortKey: string
  /** Sentido do primeiro clique: `desc` para números, `asc` para nomes. */
  firstDir?: SortDir
  num?: boolean
  title?: string
}>(), { firstDir: 'desc', num: false, title: undefined })

const sort = defineModel<SortState>('sort', { required: true })
const active = computed(() => sort.value.key === props.sortKey)
const ariaSort = computed(() => (active.value ? (sort.value.dir === 'asc' ? 'ascending' : 'descending') : 'none'))
</script>

<style scoped>
/* O espaço fica no botão (área de clique inteira); tabelas compactas mudam com --th-pad. */
.cg-table th.sortable { padding: 0; }
.cg-table th.sortable.num { text-align: right; }
.sort {
  display: inline-flex; align-items: center; gap: 4px; height: 46px; padding: 0 var(--th-pad, 14px);
  font: inherit; letter-spacing: inherit; text-transform: inherit; color: inherit;
  cursor: pointer; white-space: nowrap;
}
.num .sort { flex-direction: row-reverse; }
.sort:hover { color: var(--branco); }
.sort.on { color: var(--amarelo); }
.sort__icon { width: 16px; height: 16px; flex: none; opacity: .55; }
.sort.on .sort__icon, .sort:hover .sort__icon { opacity: 1; }
/* No celular, só a coluna escolhida mostra o ícone (as tabelas compactas não cabem com todos). */
@media (max-width: 560px) { .sort:not(.on) .sort__icon { display: none; } }
</style>
