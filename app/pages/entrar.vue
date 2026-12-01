<template>
  <div class="cg-inner">
    <section class="cg-hero">
      <div class="cg-hero__main">
        <div class="cg-hero__chips">
          <span class="cg-chip cg-chip--y">Histórico online</span>
        </div>
        <h1 class="cg-h1">{{ cloud.session.value ? 'Sincronização' : 'Entrar' }}</h1>
        <p class="cg-lede cg-hero__lede">
          Organizadores logados têm os torneios salvos automaticamente no histórico online — com jogadores,
          listas, mesas e resultados. Sem internet, tudo continua salvo neste navegador e é enviado quando a conexão voltar.
        </p>
      </div>
    </section>

    <div v-if="!cloud.enabled.value" class="cg-block cg-block__body box">
      <p class="cg-h3">Histórico online não configurado</p>
      <p class="cg-muted">
        Este site foi gerado sem as variáveis <code>NUXT_PUBLIC_SUPABASE_URL</code> e <code>NUXT_PUBLIC_SUPABASE_KEY</code>.
        Os torneios ficam só neste navegador. Veja <code>docs/SUPABASE.md</code> no repositório.
      </p>
    </div>

    <section v-else-if="!cloud.session.value" class="cg-block box">
      <form class="cg-block__body login" @submit.prevent="submit">
        <UFormField label="E-mail" class="w-full">
          <UInput v-model="email" type="email" autocomplete="username" required class="w-full" />
        </UFormField>
        <UFormField label="Senha" class="w-full">
          <UInput v-model="password" type="password" autocomplete="current-password" required class="w-full" />
        </UFormField>
        <UButton type="submit" size="lg" icon="ic:round-login" label="Entrar" :loading="busy" :disabled="!email || !password" />
      </form>
      <p class="cg-block__foot">
        Contas de organizador são criadas pelo administrador no Supabase. Não precisa entrar para ver o histórico público.
      </p>
    </section>

    <section v-else class="cg-block box">
      <div class="cg-block__head">
        <div>
          <p class="cg-h3">{{ cloud.session.value.user.email }}</p>
          <p class="cg-muted">{{ cloud.isOrganizer.value ? 'Organizador' : 'Esta conta não tem permissão de organizador.' }}</p>
        </div>
        <UButton variant="outline" icon="ic:round-logout" label="Sair" @click="cloud.signOut()" />
      </div>
      <div v-if="cloud.isOrganizer.value" class="cg-block__body status">
        <p class="cg-muted">
          <template v-if="cloud.status.value === 'synced'">Todos os torneios deste navegador estão no histórico online.</template>
          <template v-else-if="cloud.status.value === 'syncing'">Enviando…</template>
          <template v-else-if="cloud.status.value === 'offline'">Sem internet. {{ pendingText }} quando a conexão voltar.</template>
          <template v-else>{{ pendingText }}.</template>
        </p>
        <p v-if="cloud.lastError.value && cloud.pendingCount.value" class="error">Último erro: {{ cloud.lastError.value }}</p>
        <div class="flex flex-wrap gap-2">
          <UButton
            icon="ic:round-cloud-upload" label="Enviar agora"
            :disabled="!cloud.pendingCount.value || cloud.status.value === 'syncing' || cloud.status.value === 'offline'"
            @click="cloud.syncNow()"
          />
          <UButton to="/historico" variant="outline" icon="ic:round-history" label="Ver histórico" />
        </div>
      </div>
      <p v-else class="cg-block__body cg-muted">
        Peça ao administrador para cadastrar esta conta como organizadora (veja <code>docs/SUPABASE.md</code>).
      </p>
    </section>
  </div>
</template>

<script setup lang="ts">
const cloud = useCloudSync()
const toast = useToast()

const email = ref('')
const password = ref('')
const busy = ref(false)

const pendingText = computed(() => {
  const n = cloud.pendingCount.value
  return `${n} ${n === 1 ? 'torneio com mudanças' : 'torneios com mudanças'} a enviar`
})

async function submit() {
  busy.value = true
  try {
    await cloud.signIn(email.value.trim(), password.value)
    password.value = ''
    toast.add({ title: 'Você entrou', color: 'success' })
  }
  catch (e) {
    toast.add({ title: 'Não foi possível entrar', description: (e as Error).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
</script>

<style scoped>
.box { max-width: 640px; }
.box.cg-block__body { display: flex; flex-direction: column; gap: 10px; }
.login { display: flex; flex-direction: column; align-items: flex-start; gap: 16px; }
.status { display: flex; flex-direction: column; gap: 14px; }
.error { font: 500 14px/1.4 var(--f-sans); color: var(--vermelho); }
code { font-size: .9em; }
</style>
