<template>
  <div class="cg-inner">
    <section class="cg-hero">
      <div class="cg-hero__main">
        <div class="cg-hero__chips">
          <NuxtLink to="/" class="cg-chip cg-chip--ghost"><UIcon name="ic:round-arrow-back" />Torneios</NuxtLink>
        </div>
        <h1 class="cg-h1">Novo torneio</h1>
        <p class="cg-lede cg-hero__lede">
          Defina as regras agora; elas podem ser ajustadas depois em <strong>Regras</strong>
          (só o tipo de pontuação fica travado quando já houver resultados).
        </p>
      </div>
    </section>

    <section class="cg-block form">
      <div class="cg-block__body">
        <TournamentSettingsForm v-model="draft" />
      </div>
      <div class="form__acts">
        <UButton to="/" variant="outline" label="Cancelar" />
        <UButton size="lg" icon="ic:round-check" label="Criar e abrir inscrições" :disabled="!draft.name.trim()" @click="createAndOpen" />
      </div>
    </section>
  </div>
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

<style scoped>
.form { max-width: 980px; }
.form__acts { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; padding: 16px 24px; background: var(--nevoa); border-top: 2px solid var(--lilas); }
</style>
