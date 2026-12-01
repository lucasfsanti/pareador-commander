<template>
  <UApp>
    <UHeader v-if="!isDisplay" to="/" title="Pareador Commander">
      <template #title>
        <img :src="logo" alt="Counter Game House" class="h-12 w-auto">
        <span class="text-xl font-bold">Pareador Commander</span>
      </template>
      <template #right>
        <UColorModeButton color="primary" variant="solid" />
      </template>
    </UHeader>

    <UMain>
      <NuxtPage />
    </UMain>

    <UFooter v-if="!isDisplay">
      <div class="text-xs text-neutral-400">
        Pareador Commander v{{ config.public.version }} · timer por
        <a class="font-semibold hover:text-white" href="https://github.com/lucasfsanti/Counter-Time-Walk" target="_blank" rel="noopener">Time Walk</a>
      </div>
    </UFooter>
  </UApp>
</template>

<script setup lang="ts">
import logo from '#layers/time-walk/app/assets/img/Counter_Just_Logo.png'

const config = useRuntimeConfig()
const route = useRoute()
const isDisplay = computed(() => route.meta.display === true)

useHead({
  meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
  link: [{ rel: 'icon', type: 'image/png', href: `${config.app.baseURL}favicon.png` }],
})
</script>
