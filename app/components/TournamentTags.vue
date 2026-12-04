<template>
  <span v-if="tags?.length" class="ttags">
    <span v-for="t in tags" :key="t" :class="ghost ? 'cg-chip cg-chip--ghost ttags__chip' : 'cg-tag cg-tag--line ttags__tag'">{{ t }}</span>
  </span>
</template>

<script setup lang="ts">
/** Tags (tipo) do torneio. `ghost`: chips do cabeçalho, sobre o roxo; sem ele, etiquetas pequenas para os cartões. */
defineProps<{ tags?: string[] | null; ghost?: boolean }>()
</script>

<style scoped>
.ttags { display: inline-flex; flex-wrap: wrap; gap: 6px; }
.ttags__tag, .ttags__chip { text-transform: none; letter-spacing: .04em; }
</style>
