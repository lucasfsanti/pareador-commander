<template>
  <div class="grid gap-4 sm:grid-cols-2">
    <UFormField label="Nome do torneio" class="sm:col-span-2">
      <UInput v-model="settings.name" class="w-full" />
    </UFormField>
    <UFormField label="Data">
      <UInput v-model="settings.date" type="date" class="w-full" />
    </UFormField>
    <UFormField label="Duração da rodada (min)" help="Usada no timer do Time Walk">
      <UInputNumber v-model="settings.roundMinutes" :min="10" :max="180" :step="5" class="w-full" />
    </UFormField>
    <UFormField label="Rodadas suíças" :help="playerCount ? `Sugestão para ${playerCount} jogadores: ${suggested}` : undefined">
      <UInputNumber v-model="settings.swissRounds" :min="1" :max="15" class="w-full" />
    </UFormField>
    <UFormField label="Top cut">
      <USelect v-model="settings.topCut" :items="TOP_CUT_OPTIONS" class="w-full" />
    </UFormField>
    <UFormField label="Pontos por vitória">
      <UInputNumber v-model="settings.points.win" :min="1" class="w-full" />
    </UFormField>
    <UFormField label="Pontos por empate">
      <UInputNumber v-model="settings.points.draw" :min="0" class="w-full" />
    </UFormField>
  </div>
</template>

<script setup lang="ts">
import { suggestedSwissRounds } from '~/domain/pods'
import { TOP_CUT_OPTIONS } from '~/domain/topcut'
import type { TournamentSettings } from '~/domain/types'

const props = defineProps<{ playerCount?: number }>()
const settings = defineModel<TournamentSettings>({ required: true })
const suggested = computed(() => suggestedSwissRounds(props.playerCount ?? 0))
</script>
