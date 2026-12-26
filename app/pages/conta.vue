<template>
  <div class="cg-inner">
    <section class="cg-hero">
      <div class="cg-hero__main">
        <div class="cg-hero__chips">
          <span class="cg-chip cg-chip--y">{{ cloud.isOrganizer.value ? 'Organizador' : 'Jogador' }}</span>
        </div>
        <h1 class="cg-h1">{{ cloud.session.value ? (cloud.profile.value?.name ?? 'Minha conta') : 'Entrar' }}</h1>
        <p class="cg-lede cg-hero__lede">
          <template v-if="cloud.session.value">Seu cadastro, suas inscrições e seu histórico.</template>
          <template v-else>
            Com uma conta você se inscreve nos torneios pelo celular, acompanha sua mesa a cada rodada e tem seu histórico
            de torneios, comandantes e listas.
          </template>
        </p>
      </div>
    </section>

    <div v-if="!cloud.enabled.value" class="cg-block cg-block__body box">
      <p class="cg-h3">Contas não configuradas</p>
      <p class="cg-muted">
        Este site foi gerado sem as variáveis <code>NUXT_PUBLIC_SUPABASE_URL</code> e <code>NUXT_PUBLIC_SUPABASE_KEY</code>.
        Veja <code>docs/SUPABASE.md</code> no repositório.
      </p>
    </div>

    <!-- Entrar / criar conta -->
    <section v-else-if="!cloud.session.value" class="cg-block box">
      <nav class="cg-block__head modes" aria-label="Entrar ou criar conta">
        <button v-for="m in MODES" :key="m.value" type="button" :class="{ on: mode === m.value }" @click="mode = m.value">{{ m.label }}</button>
      </nav>

      <div v-if="sentTo" class="cg-block__body form">
        <p class="cg-h3">Confira seu e-mail</p>
        <p class="cg-muted">
          Enviamos um link para <strong>{{ sentTo }}</strong>. Abra o link para confirmar a conta e depois entre aqui.
        </p>
        <UButton variant="outline" label="Voltar" @click="() => { sentTo = '' }" />
      </div>

      <form v-else class="cg-block__body form" @submit.prevent="submit">
        <UFormField v-if="mode === 'signup'" label="Nome" class="w-full" help="Como vai aparecer nas mesas e na classificação.">
          <UInput v-model="name" autocomplete="name" required maxlength="60" class="w-full" />
        </UFormField>
        <UFormField label="E-mail" class="w-full" :help="mode === 'signup' ? 'De preferência o da sua Wizards Account (EventLink).' : undefined">
          <UInput v-model="email" type="email" autocomplete="username" required class="w-full" />
        </UFormField>
        <UFormField label="Senha" class="w-full" :help="mode === 'signup' ? 'Pelo menos 6 caracteres.' : undefined">
          <UInput v-model="password" type="password" :autocomplete="mode === 'signup' ? 'new-password' : 'current-password'" required class="w-full" />
        </UFormField>
        <UButton type="submit" size="lg" :icon="MODES.find(m => m.value === mode)!.icon" :label="MODES.find(m => m.value === mode)!.action" :loading="busy" :disabled="!canSubmit" />
      </form>
      <p class="cg-block__foot">
        Já jogou aqui antes? Crie a conta com o mesmo e-mail da inscrição: seu histórico vem junto.
        Esqueceu a senha? Fale com o organizador.
      </p>
    </section>

    <!-- Logado -->
    <template v-else>
      <section class="cg-block box">
        <div class="cg-block__head">
          <h2 class="cg-h2">Cadastro</h2>
          <UButton variant="outline" icon="ic:round-logout" label="Sair" @click="cloud.signOut()" />
        </div>
        <form class="cg-block__body form" @submit.prevent="run(() => cloud.updateProfile(profileName), 'Nome atualizado')">
          <UFormField label="Nome" class="w-full" help="Aparece nas mesas, na classificação e no histórico.">
            <UInput v-model="profileName" maxlength="60" required class="w-full" />
          </UFormField>
          <p class="cg-muted">E-mail: <strong>{{ cloud.session.value.user.email }}</strong></p>
          <div class="flex flex-wrap gap-2">
            <UButton type="submit" icon="ic:round-save" label="Salvar nome" :loading="busy" :disabled="!profileName.trim() || profileName.trim() === cloud.profile.value?.name" />
            <UButton v-if="cloud.profile.value" :to="`/jogador/${cloud.profile.value.id}`" variant="outline" icon="ic:round-insights" label="Meu histórico" />
          </div>
        </form>
      </section>

      <section class="cg-block box">
        <div class="cg-block__head"><h2 class="cg-h2">Alterar senha</h2></div>
        <form class="cg-block__body form" @submit.prevent="changePassword">
          <UFormField label="Senha atual" class="w-full">
            <UInput v-model="pw.current" type="password" autocomplete="current-password" required class="w-full" />
          </UFormField>
          <UFormField label="Nova senha" class="w-full" help="Pelo menos 6 caracteres.">
            <UInput v-model="pw.next" type="password" autocomplete="new-password" required class="w-full" />
          </UFormField>
          <UFormField label="Repita a nova senha" class="w-full" :error="pwMismatch ? 'As senhas não são iguais.' : undefined">
            <UInput v-model="pw.repeat" type="password" autocomplete="new-password" required class="w-full" />
          </UFormField>
          <UButton
            type="submit" icon="ic:round-lock-reset" label="Alterar senha" :loading="busy"
            :disabled="!pw.current || pw.next.length < 6 || pw.next !== pw.repeat"
          />
        </form>
      </section>

      <section class="cg-block box">
        <div class="cg-block__head">
          <h2 class="cg-h2">Minhas inscrições</h2>
          <UButton to="/eventos" variant="outline" icon="ic:round-event" label="Ver eventos" />
        </div>
        <p v-if="!myEvents.length" class="cg-block__body cg-muted">Nenhuma inscrição em torneios abertos ou em andamento.</p>
        <NuxtLink v-for="e in eventPager.pageItems" :key="e.id" :to="`/eventos/${e.id}`" class="event">
          <span class="cg-muted cg-num">{{ e.date ? formatDate(e.date) : '' }}</span>
          <b>{{ e.name }}</b>
          <span class="cg-chip" :class="e.status === 'registration' ? 'cg-chip--line' : 'cg-chip--y'">
            <i v-if="e.status !== 'registration'" class="cg-live" />{{ e.status === 'registration' ? 'Inscrito' : 'Acontecendo agora' }}
          </span>
        </NuxtLink>
        <CgPager v-model:page="eventPager.page" :total="eventPager.total" :page-size="eventPager.pageSize" />
      </section>

      <section v-if="cloud.isOrganizer.value" class="cg-block box">
        <div class="cg-block__head"><h2 class="cg-h2">Senha de jogador</h2></div>
        <div class="cg-block__body form">
          <p class="cg-muted">
            Jogador esqueceu a senha? Redefina para a senha temporária e passe a ele. No próximo acesso, o
            site pede para ele escolher uma senha nova.
          </p>
          <PlayerPicker v-model="resetTarget" :allow-create="false" placeholder="Buscar jogador por nome ou e-mail" />
          <div class="flex flex-wrap gap-2">
            <UButton icon="ic:round-lock-reset" label="Redefinir senha" :disabled="!resetTarget.playerId" @click="resetOpen = true" />
          </div>
        </div>
        <RedefinirSenhaModal
          v-if="resetTarget.playerId" v-model:open="resetOpen"
          :player="{ playerId: resetTarget.playerId, name: resetTarget.name, email: resetTarget.email || undefined }"
        />
      </section>

      <section v-if="cloud.isOrganizer.value" class="cg-block box">
        <div class="cg-block__head"><h2 class="cg-h2">Sincronização</h2></div>
        <div class="cg-block__body status">
          <p class="cg-muted">
            Seus torneios são salvos neste navegador e enviados ao site automaticamente.
            <template v-if="cloud.status.value === 'synced'">Tudo enviado.</template>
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
            <UButton to="/eventos" variant="outline" icon="ic:round-emoji-events" label="Eventos" />
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { TournamentStatus } from '~/domain/types'
import type { RosterEntry } from '~/domain/playoffs'

const MODES = [
  { value: 'signin', label: 'Entrar', action: 'Entrar', icon: 'ic:round-login' },
  { value: 'signup', label: 'Criar conta', action: 'Criar conta', icon: 'ic:round-person-add' },
] as const
type Mode = (typeof MODES)[number]['value']

const cloud = useCloudSync()
const sb = useSupabase()
const toast = useToast()
const route = useRoute()

const mode = ref<Mode>('signin')
const name = ref('')
const email = ref('')
const password = ref('')
const busy = ref(false)
const sentTo = ref('')
const profileName = ref('')
const pw = reactive({ current: '', next: '', repeat: '' })
const pwMismatch = computed(() => !!pw.repeat && pw.next !== pw.repeat)
/** Organizador: jogador escolhido para redefinir a senha. */
const resetTarget = ref<RosterEntry>({ name: '', email: '' })
const resetOpen = ref(false)

async function changePassword() {
  if (await run(() => cloud.changePassword(pw.current, pw.next), 'Senha alterada')) {
    pw.current = ''
    pw.next = ''
    pw.repeat = ''
  }
}

watch(() => cloud.profile.value?.name, (n) => { profileName.value = n ?? '' }, { immediate: true })

const canSubmit = computed(() => {
  if (!email.value.trim()) return false
  if (mode.value === 'signup') return !!name.value.trim() && password.value.length >= 6
  return !!password.value
})

const pendingText = computed(() => {
  const n = cloud.pendingCount.value
  return `${n} ${n === 1 ? 'torneio com mudanças' : 'torneios com mudanças'} a enviar`
})

/** Volta para a página que pediu o login (ex.: inscrição num evento). */
function goBack() {
  const to = route.query.voltar
  if (typeof to === 'string' && to.startsWith('/')) navigateTo(to)
}

async function run(action: () => Promise<unknown>, success: string) {
  busy.value = true
  try {
    await action()
    toast.add({ title: success, color: 'success' })
    return true
  }
  catch (e) {
    toast.add({ title: (e as Error).message, color: 'error' })
    return false
  }
  finally {
    busy.value = false
  }
}

async function submit() {
  const mail = email.value.trim()
  if (mode.value === 'signin') {
    if (await run(() => cloud.signIn(mail, password.value), 'Você entrou')) {
      password.value = ''
      goBack()
    }
  }
  else {
    let loggedIn = false
    if (await run(async () => { loggedIn = await cloud.signUp(name.value, mail, password.value) }, 'Conta criada')) {
      password.value = ''
      // Sem confirmação de e-mail (configuração atual) a conta já entra; com ela, o jogador confirma pelo link.
      if (loggedIn) goBack()
      else sentTo.value = mail
    }
  }
}

// Torneios abertos ou em andamento em que estou inscrito (online ou já no torneio).
interface MyEvent { id: string; name: string; date: string | null; status: TournamentStatus }
const { data: myEventsData } = useAsyncData(
  'minhas-inscricoes',
  async () => {
    const pid = cloud.profile.value?.id
    if (!sb || !pid) return []
    const [regs, entries] = await Promise.all([
      sb.from('registrations').select('tournaments(id, name, date, status)').eq('player_id', pid),
      sb.from('tournament_entries').select('tournaments(id, name, date, status)').eq('player_id', pid),
    ])
    const rows = [...(regs.data ?? []), ...(entries.data ?? [])] as unknown as { tournaments: MyEvent | null }[]
    const map = new Map<string, MyEvent>()
    for (const r of rows) if (r.tournaments && r.tournaments.status !== 'finished') map.set(r.tournaments.id, r.tournaments)
    return [...map.values()].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
  },
  { server: false, watch: [() => cloud.profile.value?.id] },
)
const myEvents = computed(() => myEventsData.value ?? [])
const eventPager = reactive(usePaged(myEvents, 10))
</script>

<style scoped>
.box { max-width: 680px; }
.box.cg-block__body { display: flex; flex-direction: column; gap: 10px; }
.form { display: flex; flex-direction: column; align-items: flex-start; gap: 16px; }
.status { display: flex; flex-direction: column; gap: 14px; }
.error { font: 500 14px/1.4 var(--f-sans); color: var(--vermelho); }
.modes { justify-content: flex-start; gap: 4px; padding: 10px; }
.modes button { min-height: 40px; padding: 0 16px; border-radius: 999px; font: 600 13px/1 var(--f-sans); letter-spacing: .06em; text-transform: uppercase; }
.modes button:hover { background: var(--nevoa); }
.modes button.on { background: var(--dark); color: var(--amarelo); }
.event { display: grid; grid-template-columns: 96px minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 12px 24px; border-bottom: 2px solid var(--lilas); }
.event:last-child { border-bottom: 0; }
.event:hover b { text-decoration: underline; }
.event b { font: 600 16px/1.2 var(--f-sans); }
code { font-size: .9em; }
</style>
