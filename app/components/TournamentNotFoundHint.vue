<template>
  <div class="hint">
    <p v-if="cloud.enabled.value" class="cg-muted">
      Ele não está neste navegador e não foi possível baixá-lo do histórico online — sem internet, ou o torneio foi excluído.
    </p>
    <div class="hint__acts">
      <UButton to="/eventos" label="Voltar aos eventos" />
      <UButton v-if="cloud.enabled.value" :to="`/eventos/${id}?publico=1`" variant="outline" icon="ic:round-public" label="Ver página pública" />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ id: string }>()
const cloud = useCloudSync()
</script>

<style scoped>
.hint { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
.hint__acts { display: flex; flex-wrap: wrap; gap: 8px; }
</style>
