<template>
  <div class="cg-inner">
    <section class="cg-hero">
      <div class="cg-hero__main">
        <div class="cg-hero__chips">
          <NuxtLink to="/eventos" class="cg-chip cg-chip--ghost"><UIcon name="ic:round-arrow-back" />Eventos</NuxtLink>
        </div>
        <h1 class="cg-h1">Novo torneio</h1>
        <p class="cg-lede cg-hero__lede">
          Defina as regras agora; elas podem ser ajustadas depois em <strong>Regras</strong>
          (só o tipo de pontuação fica travado quando já houver resultados).
        </p>
      </div>
    </section>

    <section v-if="needsLogin" class="cg-block cg-block--yellow login">
      <UIcon name="ic:round-lock" class="login__icon" />
      <div class="login__txt">
        <p class="cg-h3">Entre como organizador para criar torneios</p>
        <p>Os torneios são salvos no site assim que são criados — para isso é preciso estar logado com uma conta de organizador.</p>
      </div>
      <UButton to="/conta?voltar=/novo" size="lg" color="neutral" icon="ic:round-login" :label="cloud.session.value ? 'Minha conta' : 'Entrar'" />
    </section>

    <section class="cg-block form">
      <div class="cg-block__body">
        <TournamentSettingsForm v-model="draft" />
      </div>
      <div class="form__acts">
        <UButton to="/eventos" variant="outline" label="Cancelar" />
        <UButton
          size="lg"
          icon="ic:round-check"
          label="Criar e abrir inscrições"
          :loading="saving"
          :disabled="!draft.name.trim() || needsLogin || (cloud.enabled.value && !cloud.ready.value)"
          @click="createAndOpen"
        />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { normalizeSettings } from '~/domain/settings'
import type { TournamentSettings } from '~/domain/types'

const { create } = useTournaments()
const cloud = useCloudSync()
const toast = useToast()
const draft = ref<TournamentSettings>(normalizeSettings({ date: new Date().toISOString().slice(0, 10) }))
const saving = ref(false)

/** Com o site online configurado, só organizadores criam torneios (para que sejam salvos no site). */
const needsLogin = computed(() => cloud.enabled.value && cloud.ready.value && !cloud.isOrganizer.value)

async function createAndOpen() {
  saving.value = true
  try {
    const t = create(draft.value)
    if (cloud.enabled.value) {
      // Salva no site já na criação; sem internet, fica no navegador e vai quando a conexão voltar.
      if (await cloud.saveNow(t.id)) {
        toast.add({ title: 'Torneio criado e salvo no site', description: t.settings.name, color: 'success' })
      }
      else {
        toast.add({
          title: 'Torneio salvo neste navegador',
          description: cloud.lastError.value
            ? `Ainda não foi salvo no site (${cloud.lastError.value}). O app tenta de novo sozinho.`
            : 'Sem internet agora: ele será salvo no site assim que a conexão voltar.',
          color: 'warning',
          duration: 10000,
        })
      }
    }
    await navigateTo(`/torneio/${t.id}/inscricao`)
  }
  finally {
    saving.value = false
  }
}
</script>

<style scoped>
.form { max-width: 980px; }
.login { max-width: 980px; display: flex; flex-wrap: wrap; align-items: center; gap: 14px 20px; padding: 20px 24px; }
.login__icon { width: 36px; height: 36px; flex: none; }
.login__txt { flex: 1 1 320px; display: flex; flex-direction: column; gap: 6px; font: 500 15px/1.45 var(--f-sans); }
.form__acts { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; padding: 16px 24px; background: var(--nevoa); border-top: 2px solid var(--lilas); }
</style>
