<template>
  <UApp :toaster="{ position: 'bottom-center' }">
    <div class="cg-app">
      <CgAppHeader v-if="!isDisplay" class="no-print" to="/eventos" kicker="Magic: The Gathering" title="Commander" brand-label="Counter Game House — torneios">
        <template #nav>
          <NuxtLink to="/eventos" :class="{ on: eventsActive }">Eventos</NuxtLink>
          <NuxtLink v-if="showOrganizerNav" to="/novo" :class="{ on: route.path === '/novo' }">Novo torneio</NuxtLink>
        </template>
        <!-- Dois botões: o envio ao histórico online (só organizador) e a conta. No celular, só os ícones. -->
        <template v-if="cloud.enabled.value" #actions>
          <button
            v-if="syncStatus"
            type="button"
            class="cg-top__btn cg-top__sync"
            :class="`cg-top__sync--${cloud.status.value}`"
            :title="syncStatus.title"
            :aria-label="`${syncStatus.label}: ${syncStatus.title}`"
            :disabled="cloud.status.value === 'syncing'"
            @click="saveOnline"
          >
            <UIcon :name="syncStatus.icon" class="size-5" />
            <span class="cg-top__label">{{ syncStatus.label }}</span>
          </button>
          <NuxtLink to="/conta" class="cg-top__btn" :class="{ on: route.path === '/conta' }" :title="account.title" :aria-label="account.title">
            <UIcon :name="account.icon" class="size-5" />
            <span class="cg-top__label">{{ account.label }}</span>
          </NuxtLink>
        </template>
      </CgAppHeader>

      <main>
        <!-- Abrir um torneio que não está neste navegador espera o download. -->
        <NuxtLoadingIndicator color="var(--amarelo)" />
        <NuxtPage />
      </main>

      <!-- Abre sozinha para o organizador quando há um aviso de novidades que ele ainda não viu. -->
      <NovidadesModal />
      <!-- Conta criada pelo organizador: troca a senha temporária no primeiro acesso. -->
      <TrocarSenhaModal v-if="cloud.enabled.value" />

      <CgAppFooter v-if="!isDisplay" class="no-print" app="Commander" :version="config.public.version">
        <template v-if="showOrganizerNav" #extra>
          · <button type="button" class="cg-foot__link" @click="novidades.mostrar()">Novidades</button>
        </template>
        <span>
          timer por
          <a href="https://github.com/lucasfsanti/Counter-Time-Walk" target="_blank" rel="noopener">Time Walk</a>
          · artes e dados das cartas: <a href="https://scryfall.com" target="_blank" rel="noopener">Scryfall</a>
        </span>
      </CgAppFooter>
    </div>
  </UApp>
</template>

<script setup lang="ts">
import iconeC from '@countergamehouse/components/app/assets/img/brand/icone-c.png'

const config = useRuntimeConfig()
const route = useRoute()
const isDisplay = computed(() => route.meta.display === true)

const cloud = useCloudSync()
const { tournaments } = useTournaments()
// Sem histórico online, o app é só do organizador. Com ele, jogadores veem só os eventos e a própria conta.
const showOrganizerNav = computed(() => !cloud.enabled.value || cloud.isOrganizer.value || tournaments.value.length > 0)
const eventsActive = computed(() => ['/eventos', '/torneio', '/jogador', '/comandante'].some(p => route.path.startsWith(p)))
/** Botão do envio ao histórico online: só para organizadores (jogadores não salvam torneios). */
const syncStatus = computed(() => {
  const n = cloud.pendingCount.value
  const pending = `${n} ${n === 1 ? 'torneio' : 'torneios'} a enviar`
  switch (cloud.status.value) {
    case 'disabled':
    case 'signed-out':
    case 'player': return undefined
    case 'syncing': return { icon: 'ic:round-cloud-sync', label: 'Salvando…', title: 'Enviando ao histórico online' }
    case 'offline': return { icon: 'ic:round-cloud-off', label: 'Offline', title: `Sem internet: ${pending} quando a conexão voltar` }
    case 'error': return { icon: 'ic:round-error-outline', label: 'Erro ao salvar', title: `${cloud.lastError.value ?? 'Erro ao salvar'} · toque para tentar de novo` }
    case 'pending': return { icon: 'ic:round-cloud-upload', label: 'Salvar online', title: `${pending} · toque para enviar agora` }
    default: return { icon: 'ic:round-cloud-done', label: 'Salvo online', title: 'Todos os torneios deste navegador estão no histórico online' }
  }
})
/** Botão da conta: entrar, ou o menu do usuário (`/conta`). */
const account = computed(() => (cloud.session.value
  ? { icon: 'ic:round-account-circle', label: cloud.profile.value?.name ?? 'Minha conta', title: 'Minha conta' }
  : { icon: 'ic:round-login', label: 'Entrar', title: 'Entre ou crie sua conta para se inscrever nos torneios' }))

const novidades = useNovidades()

const toast = useToast()
/** Envia agora o que estiver pendente (sem esperar os segundos depois da última mudança). */
async function saveOnline() {
  if (cloud.status.value === 'offline') {
    toast.add({ title: 'Sem internet', description: 'Os torneios vão para o histórico online quando a conexão voltar.', color: 'warning', icon: 'ic:round-cloud-off' })
    return
  }
  await cloud.syncNow()
  if (cloud.status.value === 'error') toast.add({ title: 'Não foi possível salvar online', description: cloud.lastError.value, color: 'error' })
  else if (cloud.status.value === 'synced') toast.add({ title: 'Tudo salvo online', color: 'success', icon: 'ic:round-cloud-done' })
}

useHead({
  meta: [
    { name: 'viewport', content: 'width=device-width, initial-scale=1' },
    { name: 'theme-color', content: '#1E172D' },
  ],
  link: [{ rel: 'icon', type: 'image/png', href: iconeC }],
})
</script>

<style scoped>
.cg-app { min-height: 100vh; display: flex; flex-direction: column; }
.cg-app > main { flex: 1; }
/* Cabeçalho e rodapé vêm do @countergamehouse/components; aqui só o botão de envio. */
.cg-top__sync:disabled { cursor: progress; }
.cg-top__sync--synced { color: var(--claro-2); }
.cg-top__sync--error, .cg-top__sync--offline, .cg-top__sync--pending { border-color: var(--amarelo); color: var(--amarelo); }
</style>
