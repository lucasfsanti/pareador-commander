<template>
  <UContainer class="py-8 space-y-8">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-3xl font-bold">Torneios</h1>
      <div class="flex gap-2">
        <label class="cursor-pointer">
          <input type="file" accept="application/json,.json" class="hidden" @change="importFile">
          <UButton as="span" variant="outline" icon="ic:round-restore" label="Restaurar backup" />
        </label>
        <UModal v-model:open="creating" title="Novo torneio" :ui="{ content: 'sm:max-w-xl' }">
          <UButton icon="ic:round-add" label="Novo torneio" />
          <template #body>
            <TournamentSettingsForm v-model="draft" />
          </template>
          <template #footer>
            <div class="flex w-full justify-end gap-2">
              <UButton variant="ghost" label="Cancelar" @click="() => { creating = false }" />
              <UButton label="Criar" icon="ic:round-check" :disabled="!draft.name.trim()" @click="createAndOpen" />
            </div>
          </template>
        </UModal>
      </div>
    </div>

    <p v-if="!tournaments.length" class="opacity-70">
      Nenhum torneio ainda. Crie um novo para inscrever jogadores, parear mesas de 4 e rodar o timer do Time Walk.
    </p>

    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <NuxtLink v-for="t in tournaments" :key="t.id" :to="`/torneio/${t.id}`">
        <UCard class="h-full transition hover:ring-2 hover:ring-primary" :ui="{ root: 'max-w-none mx-0' }">
          <div class="space-y-1">
            <div class="flex items-start justify-between gap-2">
              <h2 class="text-lg font-bold">{{ t.settings.name }}</h2>
              <UBadge :label="STATUS_LABEL[t.status]" variant="subtle" />
            </div>
            <p class="text-sm opacity-70">{{ formatDate(t.settings.date) }} · {{ t.players.length }} jogadores</p>
            <p v-if="t.championId" class="text-sm">
              <UIcon name="ic:round-emoji-events" class="align-middle text-warning" />
              {{ t.players.find(p => p.id === t.championId)?.name }}
            </p>
          </div>
        </UCard>
      </NuxtLink>
    </div>

    <p class="text-xs opacity-60">
      Os dados ficam salvos apenas neste navegador (localStorage). Use “Exportar backup” dentro do torneio para guardar ou levar para outro computador.
    </p>
  </UContainer>
</template>

<script setup lang="ts">
import { DEFAULT_SETTINGS } from '~/domain/tournament'
import type { TournamentSettings } from '~/domain/types'

const { tournaments, create, importBackup } = useTournaments()
const toast = useToast()

const creating = ref(false)
const draft = ref<TournamentSettings>(freshDraft())

function freshDraft(): TournamentSettings {
  return { ...DEFAULT_SETTINGS, date: new Date().toISOString().slice(0, 10), points: { ...DEFAULT_SETTINGS.points } }
}

function createAndOpen() {
  const t = create(draft.value)
  creating.value = false
  draft.value = freshDraft()
  navigateTo(`/torneio/${t.id}`)
}

async function importFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    const t = importBackup(await file.text())
    toast.add({ title: 'Backup restaurado', description: t.settings.name, color: 'success' })
  }
  catch (e) {
    toast.add({ title: 'Não foi possível restaurar', description: (e as Error).message, color: 'error' })
  }
}
</script>
