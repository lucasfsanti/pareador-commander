<template>
  <div class="picker">
    <UInputMenu
      v-model:search-term="search"
      :model-value="selected"
      :items="items"
      :loading="loading"
      ignore-filter
      open-on-focus
      :create-item="canCreate && allowCreate ? 'always' : false"
      icon="ic:round-person-search"
      :placeholder="placeholder"
      class="w-full"
      @update:model-value="pick"
      @create="useTyped"
    >
      <template #empty>
        <span class="picker__msg">{{ emptyText }}</span>
      </template>
      <template #create-item-label="{ item }">
        <template v-if="offline">Usar “{{ item }}” sem cadastro (sem conexão)</template>
        <template v-else>Não achou? Criar login para “{{ item }}”</template>
      </template>
    </UInputMenu>
    <PlayerLoginModal v-model:open="creatingLogin" :initial="typed" @created="pickNew" />
  </div>
</template>

<script setup lang="ts">
/**
 * Seletor de um jogador cadastrado no site, buscando por nome ou e-mail (só
 * organizadores leem `players` e `player_contacts`). Escolhido, vem com o id do
 * cadastro (a inscrição fica ligada à conta) e o e-mail. Não achou: o
 * organizador cria o login do jogador ali mesmo (`PlayerLoginModal`). Sem
 * conexão, dá para usar o nome digitado, sem cadastro.
 */
import { contactEmail, ilikeTerm, mergePlayerResults, type RegisteredPlayer } from '~/domain/playerSearch'
import type { RosterEntry } from '~/domain/playoffs'

const props = withDefaults(defineProps<{
  /** Jogadores já escolhidos em outras linhas (não aparecem na busca). */
  exclude?: string[]
  placeholder?: string
  /** Oferece "Criar login" (ou, sem conexão, o nome digitado). Desligado, só escolhe quem já tem cadastro. */
  allowCreate?: boolean
}>(), { exclude: () => [], placeholder: 'Buscar jogador por nome ou e-mail', allowCreate: true })
const entry = defineModel<RosterEntry>({ required: true })

type Item = { label: string; description?: string; player: RegisteredPlayer }

const search = ref('')
const results = ref<RegisteredPlayer[]>([])
const loading = ref(false)
/** A última busca falhou (sem internet): libera o nome digitado. */
const offline = ref(false)
/** Criando o login de um jogador novo (o que foi digitado vai para o formulário). */
const creatingLogin = ref(false)
const typed = ref('')
/** Sem conexão: usa o nome digitado. Com conexão, depois da busca: oferece criar o login. */
const canCreate = computed(() => !!search.value.trim() && (offline.value || (search.value.trim().length >= 2 && !loading.value)))

const toItem = (p: RegisteredPlayer): Item => ({ label: p.name, description: p.email ?? 'sem e-mail', player: p })
const selected = computed<Item | undefined>(() => {
  const e = entry.value
  if (!e.name) return undefined
  return { label: e.name, description: e.playerId ? e.email || 'sem e-mail' : 'sem cadastro', player: { playerId: e.playerId ?? '', name: e.name, email: e.email || undefined } }
})
const items = computed(() => results.value.map(toItem))
const emptyText = computed(() => {
  if (offline.value) return 'Sem conexão para buscar os cadastros.'
  if (search.value.trim().length < 2) return 'Digite pelo menos 2 letras do nome ou do e-mail.'
  return loading.value ? 'Buscando…' : `Nenhum jogador cadastrado com “${search.value.trim()}”.`
})

let timer: ReturnType<typeof setTimeout> | undefined
let ticket = 0
watch(search, (value) => {
  clearTimeout(timer)
  if (value.trim().length < 2) {
    results.value = []
    return
  }
  timer = setTimeout(() => void runSearch(value), 250)
})
onBeforeUnmount(() => clearTimeout(timer))

async function runSearch(value: string) {
  const sb = useSupabase()
  if (!sb || !navigator.onLine) {
    offline.value = true
    return
  }
  const mine = ++ticket
  loading.value = true
  try {
    const term = ilikeTerm(value)
    const [byName, byEmail] = await Promise.all([
      sb.from('players').select('id, name, player_contacts(email)').ilike('name', term).order('name').limit(12).retry(false),
      sb.from('player_contacts').select('email, players(id, name)').ilike('email', term).limit(12).retry(false),
    ])
    if (mine !== ticket) return
    // Sem novas tentativas: na busca, melhor avisar logo e liberar o nome digitado.
    if (byName.error || byEmail.error) throw byName.error ?? byEmail.error
    type NameRow = { id: string; name: string; player_contacts: Parameters<typeof contactEmail>[0] }
    type EmailRow = { email: string | null; players: { id: string; name: string } | null }
    const a = ((byName.data ?? []) as unknown as NameRow[]).map(r => ({ playerId: r.id, name: r.name, email: contactEmail(r.player_contacts) }))
    const b = ((byEmail.data ?? []) as unknown as EmailRow[])
      .filter(r => r.players)
      .map(r => ({ playerId: r.players!.id, name: r.players!.name, email: r.email ?? undefined }))
    results.value = mergePlayerResults(value, [a, b], props.exclude)
    offline.value = false
  }
  catch {
    if (mine === ticket) {
      results.value = []
      offline.value = true
    }
  }
  finally {
    if (mine === ticket) loading.value = false
  }
}

function pick(item: Item | undefined) {
  if (!item) {
    entry.value = { name: '', email: '' }
    return
  }
  entry.value = { name: item.player.name, email: item.player.email ?? '', playerId: item.player.playerId || undefined }
  search.value = ''
}

function useTyped(name: string) {
  if (!offline.value) {
    typed.value = name
    creatingLogin.value = true
    return
  }
  entry.value = { name: name.trim(), email: '' }
  search.value = ''
}

/** Login criado: o jogador novo já entra na vaga, ligado à conta. */
function pickNew(player: RegisteredPlayer) {
  entry.value = { name: player.name, email: player.email ?? '', playerId: player.playerId }
  search.value = ''
}
</script>

<style scoped>
.picker { min-width: 0; }
.picker__msg { display: block; padding: 6px 10px; font-size: 13px; color: var(--ui-text-muted); }
</style>
