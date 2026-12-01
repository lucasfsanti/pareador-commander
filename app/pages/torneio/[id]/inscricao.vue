<template>
  <UContainer v-if="t" class="py-6 space-y-6">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div class="flex items-center gap-2">
          <UButton :to="`/torneio/${t.id}`" variant="ghost" icon="ic:round-arrow-back" aria-label="Voltar ao torneio" />
          <h1 class="text-3xl font-bold">Inscrição</h1>
        </div>
        <p class="opacity-70">{{ t.settings.name }} · {{ formatDate(t.settings.date) }} · {{ t.players.length }} inscritos · {{ withDeck }} com lista</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <EventLinkExportModal :players="activePlayersList" :file-base="fileBase" />
        <UButton variant="outline" icon="ic:round-description" label="Baixar listas (.txt)" :disabled="!withDeck" @click="downloadDecklists" />
        <UButton :to="`/torneio/${t.id}`" icon="ic:round-table-restaurant" label="Ir para as rodadas" />
      </div>
    </div>

    <UAlert
      v-if="!canRegister"
      color="warning"
      variant="subtle"
      icon="ic:round-lock"
      title="Inscrições encerradas"
      description="O torneio já está no top cut ou terminou. Ainda é possível corrigir nome, e-mail e lista dos inscritos."
    />

    <div class="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <!-- Formulário -->
      <UCard :ui="{ root: 'max-w-none mx-0 w-full' }">
        <template #header>
          <h2 class="text-lg font-bold">{{ editingId ? 'Editar inscrição' : 'Nova inscrição' }}</h2>
        </template>
        <form class="space-y-4" @submit.prevent="save">
          <UFormField label="Nome" required>
            <UInput ref="nameInput" v-model="form.name" class="w-full" placeholder="Nome do jogador" autocomplete="off" />
          </UFormField>
          <UFormField label="E-mail" help="Use o e-mail da conta Wizards para o jogador ser reconhecido no EventLink.">
            <UInput v-model="form.email" type="email" class="w-full" placeholder="jogador@email.com" autocomplete="off" />
          </UFormField>
          <UFormField label="Lista do deck (formato MTG Arena)" help="No Moxfield/Archidekt: Export → MTG Arena. Inclua a seção “Commander”.">
            <UTextarea v-model="form.decklist" :rows="12" class="w-full font-mono text-xs" :placeholder="DECK_PLACEHOLDER" />
          </UFormField>

          <div v-if="deck" class="space-y-1 text-sm">
            <p v-if="deck.commanders.length">
              <UIcon name="ic:round-shield" class="align-middle" />
              <strong>{{ deck.commanders.join(' + ') }}</strong>
              <span class="opacity-70"> · {{ deck.mainCount }} cartas</span>
              <span v-if="deck.name" class="opacity-70"> · “{{ deck.name }}”</span>
            </p>
            <p v-for="e in deck.errors" :key="e" class="text-error">✕ {{ e }}</p>
            <p v-for="w in deck.warnings" :key="w" class="text-warning">⚠ {{ w }}</p>
            <p v-if="!deck.errors.length && !deck.warnings.length" class="text-success">✓ Lista válida.</p>
          </div>

          <UFormField v-if="!deck?.commanders.length" label="Comandante" help="Opcional quando a lista não identifica o comandante.">
            <UInput v-model="form.commander" class="w-full" />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton v-if="editingId" variant="ghost" label="Cancelar edição" @click="resetForm" />
            <UButton
              type="submit"
              :icon="editingId ? 'ic:round-save' : 'ic:round-person-add'"
              :label="editingId ? 'Salvar alterações' : 'Inscrever'"
              :disabled="!form.name.trim() || !!deck?.errors.length || (!editingId && !canRegister)"
            />
          </div>
        </form>
      </UCard>

      <!-- Inscritos -->
      <div class="space-y-3">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-lg font-bold">Inscritos ({{ t.players.length }})</h2>
          <UInput v-model="search" icon="ic:round-search" placeholder="Buscar" size="sm" />
        </div>
        <p v-if="!t.players.length" class="opacity-70">Ninguém inscrito ainda.</p>
        <ul class="divide-y divide-default">
          <li v-for="p in filteredPlayers" :key="p.id" class="flex items-center gap-3 py-2" :class="{ 'opacity-50': p.droppedAfterRound !== undefined, 'bg-elevated/30': p.id === editingId }">
            <div class="min-w-0 flex-1">
              <p class="font-semibold truncate">{{ p.name }}</p>
              <p class="text-xs opacity-70 truncate">
                {{ p.email || 'sem e-mail' }}<template v-if="p.commander"> · {{ p.commander }}</template>
              </p>
            </div>
            <UBadge v-if="deckStatus(p).kind === 'ok'" color="success" variant="subtle" size="sm" label="lista ok" />
            <UBadge v-else-if="deckStatus(p).kind === 'warn'" color="warning" variant="subtle" size="sm" :label="`${deckStatus(p).count} aviso(s)`" />
            <UBadge v-else color="neutral" variant="outline" size="sm" label="sem lista" />
            <UButton v-if="p.decklist" size="xs" variant="ghost" icon="ic:round-visibility" aria-label="Ver lista" @click="() => { viewing = p }" />
            <UButton size="xs" variant="ghost" icon="ic:round-edit" aria-label="Editar" @click="edit(p)" />
            <UButton
              v-if="!hasPlayed(p.id)"
              size="xs" variant="ghost" color="error" icon="ic:round-delete" aria-label="Remover"
              @click="remove(p)"
            />
          </li>
        </ul>
      </div>
    </div>

    <UModal :open="!!viewing" :title="viewing ? `${viewing.name} — ${viewing.commander ?? 'lista'}` : ''" @update:open="v => { if (!v) viewing = null }">
      <template #body>
        <pre class="whitespace-pre-wrap text-xs font-mono">{{ viewing?.decklist }}</pre>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton variant="outline" icon="ic:round-content-copy" label="Copiar" @click="copyDeck" />
          <UButton label="Fechar" @click="() => { viewing = null }" />
        </div>
      </template>
    </UModal>
  </UContainer>

  <UContainer v-else class="py-10">
    <p>Torneio não encontrado.</p>
    <UButton to="/" class="mt-4" label="Voltar" />
  </UContainer>
</template>

<script setup lang="ts">
import { parseArenaDecklist } from '~/domain/decklist'
import { decklistsText } from '~/domain/exporters'
import { activePlayers, addPlayer, findDuplicate, removePlayer } from '~/domain/tournament'
import type { Player } from '~/domain/types'

const DECK_PLACEHOLDER = 'Commander\n1 Kinnan, Bonder Prodigy (IKO) 192\n\nDeck\n1 Arcane Signet (ELD) 331\n1 Sol Ring (C21) 263\n…'

const route = useRoute()
const toast = useToast()
const { useTournament } = useTournaments()
const t = useTournament(() => String(route.params.id))

const form = reactive({ name: '', email: '', decklist: '', commander: '' })
const editingId = ref<string | null>(null)
const viewing = ref<Player | null>(null)
const search = ref('')
const nameInput = ref<{ inputRef?: HTMLInputElement } | null>(null)

const deck = computed(() => (form.decklist.trim() ? parseArenaDecklist(form.decklist) : null))
const canRegister = computed(() => t.value?.status === 'registration' || t.value?.status === 'swiss')
const activePlayersList = computed(() => (t.value ? activePlayers(t.value) : []))
const withDeck = computed(() => t.value?.players.filter(p => p.decklist).length ?? 0)
const fileBase = computed(() => `${slugify(t.value?.settings.name ?? 'torneio')}-${t.value?.settings.date}`)

const filteredPlayers = computed(() => {
  const q = search.value.trim().toLowerCase()
  const list = t.value?.players ?? []
  return q ? list.filter(p => [p.name, p.email, p.commander].some(v => v?.toLowerCase().includes(q))) : list
})

const deckCache = new Map<string, ReturnType<typeof parseArenaDecklist>>()
function deckStatus(p: Player): { kind: 'ok' | 'warn' | 'none'; count: number } {
  if (!p.decklist) return { kind: 'none', count: 0 }
  let parsed = deckCache.get(p.decklist)
  if (!parsed) {
    parsed = parseArenaDecklist(p.decklist)
    deckCache.set(p.decklist, parsed)
  }
  const count = parsed.errors.length + parsed.warnings.length
  return { kind: count ? 'warn' : 'ok', count }
}

function commanderFromForm(): string | undefined {
  return deck.value?.commanders.length ? deck.value.commanders.join(' + ') : form.commander.trim() || undefined
}

function save() {
  const tournament = t.value!
  const data = {
    name: form.name.trim(),
    email: form.email.trim() || undefined,
    decklist: form.decklist.trim() || undefined,
    commander: commanderFromForm(),
  }
  try {
    if (editingId.value) {
      const player = tournament.players.find(p => p.id === editingId.value)!
      const clash = findDuplicate(tournament, data)
      if (clash && clash.id !== player.id) throw new Error(`Já existe uma inscrição com esses dados: ${clash.name}.`)
      Object.assign(player, data)
      toast.add({ title: 'Inscrição atualizada', description: player.name, color: 'success' })
    }
    else {
      const added = addPlayer(tournament, { ...data, source: 'manual' })
      if (!added) throw new Error('Jogador já inscrito (mesmo e-mail ou nome).')
      toast.add({ title: 'Inscrito!', description: `${added.name}${added.commander ? ` — ${added.commander}` : ''}`, color: 'success' })
    }
    resetForm()
  }
  catch (e) {
    toast.add({ title: (e as Error).message, color: 'error' })
  }
}

function resetForm() {
  editingId.value = null
  form.name = ''
  form.email = ''
  form.decklist = ''
  form.commander = ''
  nextTick(() => nameInput.value?.inputRef?.focus())
}

function edit(p: Player) {
  editingId.value = p.id
  form.name = p.name
  form.email = p.email ?? ''
  form.decklist = p.decklist ?? ''
  form.commander = p.decklist ? '' : p.commander ?? ''
}

function hasPlayed(id: string) {
  return t.value!.rounds.some(r => r.pods.some(p => p.playerIds.includes(id)))
}

function remove(p: Player) {
  if (!confirm(`Remover a inscrição de ${p.name}?`)) return
  try {
    removePlayer(t.value!, p.id)
    if (editingId.value === p.id) resetForm()
  }
  catch (e) {
    toast.add({ title: (e as Error).message, color: 'error' })
  }
}

function downloadDecklists() {
  downloadFile(`${fileBase.value}-listas.txt`, decklistsText(t.value!.players), 'text/plain')
}

async function copyDeck() {
  if (viewing.value?.decklist) await navigator.clipboard.writeText(viewing.value.decklist)
  toast.add({ title: 'Lista copiada', color: 'success' })
}
</script>
