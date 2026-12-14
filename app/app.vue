<template>
  <UApp :toaster="{ position: 'bottom-center' }">
    <div class="cg-app">
      <header v-if="!isDisplay" class="cg-top no-print">
        <div class="cg-top__in">
          <NuxtLink to="/eventos" class="cg-top__brand" aria-label="Counter Game House — torneios">
            <img :src="submarca" alt="Counter Game House">
          </NuxtLink>
          <NuxtLink to="/eventos" class="cg-top__app">
            <img :src="iconeC" alt="">
            <span><small>Magic: The Gathering</small><b>Commander</b></span>
          </NuxtLink>
          <nav class="cg-top__nav">
            <NuxtLink to="/eventos" :class="{ on: eventsActive }">Eventos</NuxtLink>
            <NuxtLink v-if="showOrganizerNav" to="/novo" :class="{ on: route.path === '/novo' }">Novo torneio</NuxtLink>
          </nav>
          <!-- Dois botões: o envio ao histórico online (só organizador) e a conta. No celular, só os ícones. -->
          <div v-if="cloud.enabled.value" class="cg-top__acts">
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
            <NuxtLink to="/conta" class="cg-top__btn cg-top__user" :class="{ on: route.path === '/conta' }" :title="account.title" :aria-label="account.title">
              <UIcon :name="account.icon" class="size-5" />
              <span class="cg-top__label">{{ account.label }}</span>
            </NuxtLink>
          </div>
        </div>
      </header>

      <main>
        <!-- Abrir um torneio que não está neste navegador espera o download. -->
        <NuxtLoadingIndicator color="var(--amarelo)" />
        <NuxtPage />
      </main>

      <!-- Abre sozinha para o organizador quando há um aviso de novidades que ele ainda não viu. -->
      <NovidadesModal />

      <footer v-if="!isDisplay" class="cg-foot no-print">
        <div class="cg-foot__in">
          <span>
            <b>Counter Game House</b> · Commander v{{ config.public.version }}
            <template v-if="showOrganizerNav"> · <button type="button" class="cg-foot__link" @click="novidades.mostrar()">Novidades</button></template>
          </span>
          <span>
            timer por
            <a href="https://github.com/lucasfsanti/Counter-Time-Walk" target="_blank" rel="noopener">Time Walk</a>
            · artes e dados das cartas: <a href="https://scryfall.com" target="_blank" rel="noopener">Scryfall</a>
          </span>
          <span>
            desenvolvido por
            <a href="https://lucasfsanti.dev" target="_blank" rel="noopener">Lucas Santiago</a>
            · <a href="https://github.com/lucasfsanti" target="_blank" rel="noopener">GitHub</a>
          </span>
        </div>
      </footer>
    </div>
  </UApp>
</template>

<script setup lang="ts">
import iconeC from '@countergamehouse/components/app/assets/img/brand/icone-c.png'
import submarca from '@countergamehouse/components/app/assets/img/brand/submarca-escura.png'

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
.cg-top { position: sticky; top: 0; z-index: 30; background: var(--dark); color: var(--branco); }
.cg-top__in { max-width: 1600px; margin: 0 auto; padding: 12px 32px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; }
.cg-top__brand img { height: 42px; width: auto; display: block; }
.cg-top__app { display: inline-flex; align-items: center; gap: 10px; min-height: 48px; padding: 5px 18px 5px 5px; border-radius: 999px;
  border: 2px solid rgba(255, 255, 255, .25); background: rgba(255, 255, 255, .05); color: var(--branco); }
.cg-top__app:hover { border-color: var(--amarelo); }
.cg-top__app img { width: 34px; height: 34px; }
.cg-top__app small { display: block; font: 600 10px/1 var(--f-sans); letter-spacing: .18em; text-transform: uppercase; color: var(--claro-2); margin-bottom: 4px; }
.cg-top__app b { display: block; font: 400 19px/1 var(--f-display); letter-spacing: .04em; text-transform: uppercase; }
.cg-top__nav { display: flex; flex-wrap: wrap; gap: 2px; }
.cg-top__nav a { display: inline-flex; align-items: center; min-height: 44px; padding: 0 14px; border-radius: 999px; color: var(--branco);
  font: 600 13px/1 var(--f-sans); letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; }
.cg-top__nav a:hover { background: rgba(255, 255, 255, .08); }
.cg-top__nav a.on { background: var(--amarelo); color: var(--dark); }
.cg-top__acts { margin-left: auto; display: flex; align-items: center; gap: 8px; min-width: 0; }
.cg-top__btn { display: inline-flex; align-items: center; gap: 8px; min-width: 0; min-height: 40px; padding: 0 14px; border-radius: 999px;
  border: 2px solid rgba(255, 255, 255, .25); color: var(--branco); font: 600 12px/1 var(--f-sans); letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; cursor: pointer; }
.cg-top__btn:hover { border-color: var(--amarelo); }
.cg-top__btn .iconify { flex-shrink: 0; }
.cg-top__label { max-width: 180px; overflow: hidden; text-overflow: ellipsis; }
.cg-top__sync:disabled { cursor: progress; }
.cg-top__sync--synced { color: var(--claro-2); }
.cg-top__sync--error, .cg-top__sync--offline, .cg-top__sync--pending { border-color: var(--amarelo); color: var(--amarelo); }
.cg-top__user.on { border-color: var(--amarelo); }
/* Celular: marca + botões de envio e conta (só ícones) na primeira linha; as abas numa segunda linha só delas, sem quebrar. */
@media (max-width: 720px) {
  /* Ao rolar, a primeira linha (padding 8 + selo 44 + gap 8 = 60px) sai da tela e só as abas ficam presas no topo. */
  .cg-top { top: -60px; }
  .cg-top__in { display: grid; grid-template-columns: max-content minmax(0, 1fr); padding: 8px 12px; gap: 8px 10px; }
  .cg-top__brand { display: none; }
  .cg-top__app { min-height: 44px; gap: 8px; padding: 4px 14px 4px 4px; white-space: nowrap; }
  .cg-top__app img { width: 30px; height: 30px; }
  .cg-top__app small { font-size: 9px; letter-spacing: .12em; margin-bottom: 3px; }
  .cg-top__app b { font-size: 17px; }
  /* Só os ícones, em botões redondos. */
  .cg-top__acts { grid-column: 2; grid-row: 1; justify-self: end; gap: 6px; }
  .cg-top__btn { justify-content: center; width: 44px; min-height: 44px; padding: 0; }
  .cg-top__label { display: none; }
  .cg-top__nav { grid-column: 1 / -1; flex-wrap: nowrap; gap: 4px; overflow-x: auto; scrollbar-width: none; }
  .cg-top__nav::-webkit-scrollbar { display: none; }
  .cg-top__nav:empty { display: none; }
  .cg-top__nav a { flex: 1 0 auto; justify-content: center; min-height: 40px; padding: 0 12px; font-size: 12px; letter-spacing: .04em; }
}
@media (max-width: 400px) { .cg-top__nav a { padding: 0 8px; letter-spacing: .02em; } }
@media (max-width: 360px) { .cg-top__app small { display: none; } .cg-top__nav a { font-size: 11px; } }

.cg-foot { background: var(--dark); color: var(--claro-2); border-top: 3px solid #000; }
.cg-foot__in { max-width: 1360px; margin: 0 auto; padding: 18px 32px; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 24px; font: 500 13px/1.4 var(--f-sans); }
.cg-foot b { color: var(--branco); font-weight: 600; }
.cg-foot a { color: var(--branco); text-decoration: underline; text-underline-offset: 2px; }
.cg-foot a:hover { color: var(--amarelo); }
.cg-foot__link { color: var(--branco); text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
.cg-foot__link:hover { color: var(--amarelo); }
</style>
