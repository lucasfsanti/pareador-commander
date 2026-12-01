<template>
  <UContainer class="py-8 max-w-4xl space-y-6">
    <div class="flex items-center gap-3">
      <UButton to="/" variant="ghost" icon="ic:round-arrow-back" aria-label="Voltar" />
      <h1 class="text-3xl font-bold">Novo torneio</h1>
    </div>
    <p class="opacity-80">
      Defina as regras agora; elas podem ser ajustadas depois em <strong>Configurações</strong>
      (só o tipo de pontuação fica travado quando já houver resultados).
    </p>

    <TournamentSettingsForm v-model="draft" />

    <div class="flex justify-end gap-2 border-t border-default pt-4">
      <UButton to="/" variant="ghost" label="Cancelar" />
      <UButton icon="ic:round-check" label="Criar e abrir inscrições" :disabled="!draft.name.trim()" @click="createAndOpen" />
    </div>
  </UContainer>
</template>

<script setup lang="ts">
import { normalizeSettings } from '~/domain/settings'
import type { TournamentSettings } from '~/domain/types'

const { create } = useTournaments()
const draft = ref<TournamentSettings>(normalizeSettings({ date: new Date().toISOString().slice(0, 10) }))

function createAndOpen() {
  const t = create(draft.value)
  navigateTo(`/torneio/${t.id}/inscricao`)
}
</script>
