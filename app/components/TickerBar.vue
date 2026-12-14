<template>
  <div class="cg-ticker" role="marquee" :aria-label="items.join(' · ')">
    <div class="cg-ticker__run" :style="{ '--run': `${Math.max(24, items.length * 7)}s` }">
      <template v-for="copy in 2" :key="copy">
        <template v-for="(item, i) in items" :key="`${copy}-${i}`">
          <span v-if="i === 0 && label" class="cg-ticker__label">{{ label }}</span>
          <span>{{ item }}</span>
          <img :src="iconeC" alt="">
        </template>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import iconeC from '@countergamehouse/components/app/assets/img/brand/icone-c.png'

defineProps<{ items: string[]; label?: string }>()
</script>

<style scoped>
.cg-ticker__label { padding: 6px 12px; border-radius: 999px; background: var(--dark); color: var(--branco); font-size: 15px !important; }
</style>
