<template>
  <div v-if="t" class="cg-inner">
    <section class="cg-hero">
      <div class="cg-hero__main">
        <div class="cg-hero__chips">
          <NuxtLink :to="`/torneio/${t.id}`" class="cg-chip cg-chip--ghost back"><UIcon name="ic:round-arrow-back" />{{ t.settings.name }}</NuxtLink>
          <span class="cg-chip cg-chip--y">{{ canRegister ? 'Inscrições abertas' : 'Inscrições encerradas' }}</span>
        </div>
        <h1 class="cg-h1">Inscrição</h1>
        <p class="cg-lede cg-hero__lede">
          {{ formatDate(t.settings.date) }} · {{ t.players.length }}{{ isPlayoffs(t) ? ` de ${PLAYOFFS_PLAYERS}` : '' }} inscritos · {{ withDeck }} {{ listsHidden ? 'mandaram a lista' : 'com lista' }}{{ commandersHidden ? ` · ${withCommander} com comandante` : '' }}
        </p>
      </div>
      <div class="cg-hero__acts">
        <UButton v-if="cloud.isInCloud(t.id)" variant="outline" icon="ic:round-share" label="Link da inscrição" @click="sharePublic" />
        <EventLinkExportModal :players="activePlayersList" :file-base="fileBase" />
        <UButton v-if="!listsHidden && !commandersHidden" variant="outline" icon="ic:round-description" label="Baixar listas (.txt)" :disabled="!withDeck" @click="downloadDecklists" />
        <UButton :to="`/torneio/${t.id}`" size="lg" icon="ic:round-table-restaurant" label="Ir para as rodadas" />
      </div>
    </section>

    <UAlert
      v-if="commandersHidden"
      color="info"
      variant="subtle"
      icon="ic:round-visibility-off"
      title="Comandantes secretos até o sorteio da 1ª rodada"
      description="Até a rodada 1 ser pareada, ninguém vê o comandante dos outros, nem o organizador: aqui aparece só o seu. Como a lista mostra o comandante, as listas dos outros também ficam fechadas até lá. Numa inscrição nova você digita o comandante e a lista normalmente; ao salvar, eles somem da tela."
    />
    <UAlert
      v-if="listsHidden"
      color="info"
      variant="subtle"
      icon="ic:round-lock"
      title="Playoffs: listas secretas até o fim"
      description="Cada jogador manda a própria lista pela página do evento, entrando com a conta do e-mail informado aqui, até a rodada 1 ser pareada. Ninguém vê as listas antes do fim do torneio, nem o organizador: aqui aparece só quem já mandou."
    />
    <UAlert
      v-else-if="cloud.enabled.value && t.status === 'registration'"
      color="info"
      variant="subtle"
      icon="ic:round-phone-iphone"
      title="Inscrição pelo celular"
      :description="cloud.isInCloud(t.id)
        ? 'Os jogadores podem se inscrever sozinhos pela página pública do evento (botão “Link da inscrição”), com a própria conta: nome e e-mail vêm do cadastro deles. As inscrições aparecem aqui automaticamente. Use o formulário abaixo para quem não tem conta.'
        : 'Entre como organizador (canto superior direito) para publicar o evento e abrir a inscrição pelo celular.'"
    />

    <UAlert
      v-if="!canRegister"
      color="warning"
      variant="subtle"
      icon="ic:round-lock"
      title="Inscrições encerradas"
      :description="`${t.status === 'finished' ? 'O torneio terminou' : t.status === 'top' ? 'O torneio já está no top cut' : 'O Playoffs já começou'}. Ainda é possível corrigir nome, e-mail e lista dos inscritos.`"
    />

    <div class="reg">
      <!-- Formulário -->
      <section class="cg-block">
        <div class="cg-block__head">
          <h2 class="cg-h2">{{ editingId ? 'Editar inscrição' : selfRegistering ? 'Sua inscrição' : 'Nova inscrição' }}</h2>
          <UButton
            v-if="canSelfRegister && !editingId && !selfRegistering"
            variant="outline"
            icon="ic:round-how-to-reg"
            label="Inscrever-me"
            @click="startSelfRegistration"
          />
        </div>
        <form class="cg-block__body space-y-4" @submit.prevent="save">
          <p v-if="selfRegistering" class="cg-muted">
            Você vai jogar este torneio, com o nome e o e-mail do seu cadastro, como qualquer jogador.
            <NuxtLink to="/conta" class="underline">Alterar nome</NuxtLink>
          </p>
          <p v-else-if="editingLinked" class="cg-muted">
            Inscrito pela conta no site: nome e e-mail vêm do cadastro do jogador e só ele pode alterá-los.
          </p>
          <!-- Com o site: escolhe um jogador cadastrado (ou cria o login dele), como na criação do Playoffs. -->
          <UFormField
            v-if="usePicker"
            label="Jogador"
            required
            help="Busque pelo nome ou pelo e-mail entre os jogadores cadastrados no site. Não achou? “Criar login” cadastra o jogador ali mesmo, com a senha temporária."
          >
            <PlayerPicker v-model="picked" :exclude="enrolledIds" />
            <p v-if="picked.name" class="picked-mail">{{ picked.playerId ? picked.email || 'sem e-mail no cadastro' : 'sem cadastro (sem conexão)' }}</p>
          </UFormField>
          <template v-else>
          <UFormField label="Nome" required>
            <UInput ref="nameInput" v-model="form.name" size="lg" class="w-full" placeholder="Nome do jogador" autocomplete="off" :disabled="nameLocked" />
          </UFormField>
          <UFormField
            :label="listsHidden ? 'E-mail' : 'E-mail (Wizards Account)'"
            :help="listsHidden
              ? 'Use o e-mail da conta do jogador no site: é com ela que ele manda a lista pela página do evento.'
              : 'Use o e-mail da conta Wizards para o jogador ser reconhecido no EventLink.'"
          >
            <UInput v-model="form.email" size="lg" type="email" class="w-full" placeholder="jogador@email.com" autocomplete="off" :disabled="nameLocked" />
          </UFormField>
          </template>
          <p v-if="formSecret" class="cg-muted">
            O comandante, a lista e o link de {{ form.name || 'quem você está editando' }} ficam escondidos até o sorteio da 1ª rodada e continuam como estão.
          </p>
          <template v-if="!formDeckHidden">
          <DeckUrlField
            ref="deckUrlField"
            v-model="form.deckUrl"
            help="Opcional: o endereço do deck no site onde ele está cadastrado (Moxfield, Archidekt, LigaMagic…), para quem quiser ver o deck com as cartas. Do Moxfield e do Archidekt, “Importar lista” preenche a lista abaixo."
            @imported="form.decklist = $event"
          />

          <UFormField label="Lista do deck (MTG Arena ou texto simples)" :required="needs('decklist')">
            <template #help>
              <b v-if="needs('decklist')" class="req">* {{ REQUIRED_HINTS.decklist }}</b>
              Importe pelo link acima (Moxfield, Archidekt) ou cole a lista exportada: no Moxfield/Archidekt, Export → MTG Arena ou texto simples; na LigaMagic, abra o deck, clique em Exportar → Magic Arena (MTGA) e copie o texto. Uma carta por linha (“1 Sol Ring”), com o nome em português ou inglês; inclua a seção “Commander”. Exatamente 100 cartas contando o(s) comandante(s), ou 101 com companion.<template v-if="!needs('decklist')"> Em branco: sem lista.</template>
            </template>
            <template #hint>
              <CgPasteButton empty-hint="Copie a lista no site do deck e tente de novo." @paste="pasteDecklist" />
            </template>
            <DeckTextarea v-model="form.decklist" :issues="deck?.lineIssues" :placeholder="DECK_PLACEHOLDER" />
          </UFormField>

          <DeckCheck v-if="deck" :deck="deck" />
          </template>


          <UFormField v-if="!deck?.commanders.length && !formSecret" label="Comandante" :required="needs('commander')">
            <template #help>
              <b v-if="needs('commander')" class="req">* {{ REQUIRED_HINTS.commander }}</b>
              {{ needs('commander') ? 'Quando' : 'Opcional quando' }} a lista não identifica o comandante. Busque e escolha na lista do Scryfall; para partner ou Background, escolha os dois.
            </template>
            <CommanderPicker v-model="form.commander" />
          </UFormField>

          <div v-if="previewCommander || form.name.trim()" class="preview">
            <PlayerName :name="form.name.trim() || 'Nome do jogador'" :commander="previewCommander" />
          </div>
          <ArtFocusEditor v-if="previewCommander && !formSecret" :commander="previewCommander" @change="rememberFocus" />

          <p v-if="formMissing.length && !checkingNames && form.name.trim()" class="missing" role="status">{{ missingSentence(formMissing) }}</p>
          <div class="flex justify-end gap-2 pt-2">
            <UButton v-if="editingId || selfRegistering" variant="outline" :label="editingId ? 'Cancelar edição' : 'Cancelar'" @click="resetForm" />
            <UButton
              :loading="saving"
              type="submit"
              size="lg"
              :icon="editingId ? 'ic:round-save' : 'ic:round-person-add'"
              :label="editingId ? 'Salvar alterações' : selfRegistering ? 'Inscrever-me' : 'Inscrever'"
              :disabled="!form.name.trim() || !!deck?.errors.length || checkingNames || !deckUrlCheck.ok || (!editingId && !canRegister) || !!formMissing.length"
            />
          </div>
        </form>
      </section>

      <!-- Inscritos -->
      <section class="cg-block">
        <div class="cg-block__head">
          <h2 class="cg-h2">Inscritos · {{ t.players.length }}</h2>
          <UInput v-model="search" icon="ic:round-search" placeholder="Buscar" />
        </div>
        <p v-if="!t.players.length" class="cg-block__body cg-muted">Ninguém inscrito ainda.</p>
        <div
          v-for="p in filteredPlayers"
          :key="p.id"
          class="urow"
          :class="{ 'urow--drop': p.droppedAfterRound !== undefined, 'urow--editing': p.id === editingId }"
        >
          <PlayerName :player="visible(p)" :sub="[p.email || 'sem e-mail', showsCommander(t, p, myPlayerId) ? commanderLabel(p.commander) : ''].filter(Boolean).join(' · ')">
            <template #tags>
              <span v-if="p.source === 'online'" class="cg-tag cg-tag--mana">online</span>
              <span v-if="seesDeck(p) && deckStatus(p).kind === 'ok'" class="cg-tag cg-tag--dark">lista ok</span>
              <span v-else-if="seesDeck(p) && deckStatus(p).kind === 'warn'" class="cg-tag cg-tag--warn">{{ deckStatus(p).count }} aviso(s)</span>
            </template>
            <!-- Antes do sorteio: só se o jogador já cadastrou o comandante e a lista, sem mostrar o conteúdo. -->
            <template v-if="commandersHidden" #end>
              <SecretEntryTags :player="p" />
            </template>
          </PlayerName>
          <div class="urow__acts">
            <DeckListButton :available="!!(p.decklist || p.deckUrl)" :secret="!seesDeck(p)" :secret-until="listsHidden ? undefined : 'o sorteio da 1ª rodada'" @open="viewing = p" />
            <UButton size="xs" variant="outline" icon="ic:round-edit" label="Editar" @click="edit(p)" />
            <UButton
              v-if="!hasPlayed(p.id)"
              size="xs" variant="outline" color="error" icon="ic:round-delete" aria-label="Remover"
              @click="remove(p)"
            />
          </div>
        </div>
      </section>
    </div>

    <DeckListModal
      :open="!!viewing"
      :title="viewing ? `${viewing.name} — ${viewing.commander ?? 'lista'}` : ''"
      :decklist="viewing?.decklist"
      :deck-url="viewing?.deckUrl"
      @update:open="v => { if (!v) viewing = null }"
    />
  </div>

  <div v-else class="cg-inner">
    <div class="cg-block cg-block__body">
      <p class="cg-h3">Torneio não encontrado</p>
      <TournamentNotFoundHint :id="String(route.params.id)" class="mt-4" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { canonicalCommander } from '~/composables/useScryfallCommanders'
import { commanderLabel, splitCommanders } from '~/domain/commanders'
import { parseArenaDecklist } from '~/domain/decklist'
import { useDeckNameCheck } from '~/composables/useCardNames'
import { checkDeckUrl, looksLikeDeckUrl, normalizeDeckUrl } from '~/domain/deckUrl'
import { importableLink, parseDeckLink } from '~~/supabase/functions/_shared/importar-deck'
import { decklistsText } from '~/domain/exporters'
import { isPlayoffs, listsHiddenFromOrganizer, PLAYOFFS_PLAYERS, type RosterEntry } from '~/domain/playoffs'
import { missingRequirements, missingSentence, REQUIRED_HINTS, requirementsOf, type Requirement } from '~/domain/requirements'
import { commandersArePublic, organizerSeesDeck, showsCommander, withVisibleCommander } from '~/domain/secrecy'
import { activePlayers, addPlayer, findDuplicate, removePlayer } from '~/domain/tournament'
import type { Player } from '~/domain/types'

const DECK_PLACEHOLDER = 'Commander\n1 Kinnan, Bonder Prodigy (IKO) 192\n\nDeck\n1 Arcane Signet (ELD) 331\n1 Sol Ring (C21) 263\n…'

definePageMeta({ middleware: 'organizador' })

const route = useRoute()
const toast = useToast()
const { useTournament } = useTournaments()
const t = useTournament(() => String(route.params.id))
const cloud = useCloudSync()

const form = reactive({ name: '', email: '', decklist: '', deckUrl: '', commander: '' })
const editingId = ref<string | null>(null)
const viewing = ref<Player | null>(null)
const search = ref('')
const nameInput = ref<{ inputRef?: HTMLInputElement } | null>(null)

const parsedDeck = computed(() => (form.decklist.trim() ? parseArenaDecklist(form.decklist) : null))
// A lista com os nomes das cartas conferidos no Scryfall (português ou inglês).
const { deck, checking: checkingNames } = useDeckNameCheck(parsedDeck)
const deckUrlCheck = computed(() => checkDeckUrl(form.deckUrl))
/** Playoffs antes do fim: nem o organizador vê ou edita as listas (o jogador manda a dele pelo site). */
const listsHidden = computed(() => (t.value ? listsHiddenFromOrganizer(t.value) : false))
/** Antes do sorteio da 1ª rodada: o organizador também só vê o próprio comandante (e a própria lista). */
const commandersHidden = computed(() => (t.value ? !commandersArePublic(t.value) : false))
const myPlayerId = computed(() => cloud.profile.value?.id)
const visible = (p: Player) => withVisibleCommander(t.value!, p, myPlayerId.value)
const seesDeck = (p: Player) => organizerSeesDeck(t.value!, p, myPlayerId.value)
const editingPlayer = computed(() => (editingId.value ? t.value?.players.find(p => p.id === editingId.value) : undefined))
/** Editando a inscrição de outro jogador antes do sorteio: o formulário não mostra o comandante, a lista nem o link. */
const formSecret = computed(() => !!editingPlayer.value && !!t.value && !showsCommander(t.value, editingPlayer.value, myPlayerId.value))
/** O formulário sem os campos da lista: Playoffs antes do fim, ou a inscrição de outro jogador antes do sorteio. */
const formDeckHidden = computed(() => listsHidden.value || formSecret.value)
/**
 * Comandante/lista obrigatórios (regras do torneio): o que falta no formulário. Só conta o que o
 * formulário mostra: no Playoffs a lista vem do jogador, e a inscrição secreta de outro fica como está.
 */
/** O que o formulário pede como obrigatório (o mesmo critério de `formMissing`). */
const formRequired = computed(() => {
  if (!t.value || formSecret.value) return []
  const list = requirementsOf(t.value.settings)
  return formDeckHidden.value ? list.filter(r => r !== 'decklist') : list
})
const needs = (r: Requirement) => formRequired.value.includes(r)
const formMissing = computed(() => {
  if (!t.value || formSecret.value) return []
  const missing = missingRequirements(t.value.settings, {
    commander: commanderFromForm(),
    decklist: form.decklist,
    deckUrl: deckUrlCheck.value.ok ? deckUrlCheck.value.url : undefined,
  })
  return formDeckHidden.value ? missing.filter(r => r !== 'decklist') : missing
})
const canRegister = computed(() => t.value?.status === 'registration' || (t.value?.status === 'swiss' && !isPlayoffs(t.value)))
const activePlayersList = computed(() => (t.value ? activePlayers(t.value) : []))
const withDeck = computed(() => t.value?.players.filter(p => p.decklist || p.deckUrl).length ?? 0)
const withCommander = computed(() => t.value?.players.filter(p => p.commander?.trim()).length ?? 0)
const fileBase = computed(() => `${slugify(t.value?.settings.name ?? 'torneio')}-${t.value?.settings.date}`)

const filteredPlayers = computed(() => {
  const q = search.value.trim().toLowerCase()
  const list = t.value?.players ?? []
  // O comandante secreto não entra na busca (achar pelo nome dele revelaria quem joga com ele).
  return q ? list.filter(p => [p.name, p.email, visible(p).commander].some(v => v?.toLowerCase().includes(q))) : list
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

const previewCommander = computed(() => commanderFromForm())
const editingLinked = computed(() => !!t.value?.players.find(p => p.id === editingId.value)?.playerId)

// ---------- jogador escolhido no cadastro do site ----------
/** Nova inscrição com o site: o jogador vem do cadastro (busca por nome/e-mail ou login criado na hora). */
const usePicker = computed(() => cloud.enabled.value && !editingId.value && !selfRegistering.value)
const picked = ref<RosterEntry>({ name: '', email: '' })
/** Contas já inscritas neste torneio (não aparecem na busca). */
const enrolledIds = computed(() => t.value?.players.flatMap(p => (p.playerId ? [p.playerId] : [])) ?? [])
watch(picked, (entry) => {
  if (!usePicker.value) return
  form.name = entry.name
  form.email = entry.email
})

// ---------- organizador se inscreve ----------
/** O organizador preenchendo a própria inscrição (ligada à conta dele no site). */
const selfRegistering = ref(false)
const nameLocked = computed(() => editingLinked.value || selfRegistering.value)
/** Logado, com cadastro, inscrições abertas e ainda fora do torneio. */
const canSelfRegister = computed(() => {
  const me = cloud.profile.value?.id
  return !!me && !!t.value && canRegister.value && !t.value.players.some(p => p.playerId === me)
})

function startSelfRegistration() {
  resetForm()
  selfRegistering.value = true
  form.name = cloud.profile.value?.name ?? ''
  form.email = cloud.session.value?.user.email ?? ''
}

async function sharePublic() {
  const url = cloud.publicUrl(t.value!.id)
  if (navigator.share) {
    try {
      await navigator.share({ title: t.value!.settings.name, text: 'Inscrição e rodadas pelo celular', url })
      return
    }
    catch { /* cancelado: copia */ }
  }
  await navigator.clipboard.writeText(url)
  toast.add({ title: 'Link copiado', description: url, color: 'success' })
}

/** Guarda no torneio o foco ajustado à mão, para ir junto no backup. */
function rememberFocus(key: string, focus: { fx: number; fy: number } | undefined) {
  const tournament = t.value!
  const next = Object.fromEntries(Object.entries(tournament.artFocus ?? {}).filter(([k]) => k !== key))
  if (focus) next[key] = focus
  tournament.artFocus = Object.keys(next).length ? next : undefined
}

// "Editar" vindo da aba Jogadores do torneio.
onMounted(() => {
  const id = route.query.editar
  const player = typeof id === 'string' ? t.value?.players.find(p => p.id === id) : undefined
  if (player) edit(player)
})

const deckUrlField = ref<{ importDeck: (url?: string) => Promise<void> } | null>(null)

/**
 * Botão "Colar" da lista: põe no campo o que está na área de transferência. Um
 * link vai para o campo do link e, se for de um deck do Moxfield ou do
 * Archidekt, a lista é importada.
 */
function pasteDecklist(text: string) {
  if (looksLikeDeckUrl(text)) {
    const url = normalizeDeckUrl(text) ?? ''
    form.deckUrl = url
    if (useSupabase() && importableLink(parseDeckLink(url))) {
      deckUrlField.value?.importDeck(url)
      return
    }
    toast.add({ title: 'Link do deck colado', description: 'O texto copiado era um link: ele foi para o campo “Link do deck”.', color: 'info' })
    return
  }
  form.decklist = text
}

function commanderFromForm(): string | undefined {
  return deck.value?.commanders.length ? deck.value.commanders.join(' + ') : form.commander.trim() || undefined
}

const saving = ref(false)

async function save() {
  const tournament = t.value!
  saving.value = true
  try {
    const editing = editingId.value ? tournament.players.find(p => p.id === editingId.value) : undefined
    const data = {
      name: form.name.trim(),
      email: form.email.trim() || undefined,
      // Listas secretas (Playoffs, ou de outro jogador antes do sorteio): o formulário não as mostra, então a lista e o link ficam como estão.
      decklist: formDeckHidden.value ? editing?.decklist : form.decklist.trim() || undefined,
      deckUrl: formDeckHidden.value ? editing?.deckUrl : deckUrlCheck.value.ok ? deckUrlCheck.value.url : undefined,
      // Só nomes que o Scryfall reconhece como comandante, gravados com o nome oficial. Comandante secreto: fica como está.
      commander: formSecret.value
        ? editing?.commander
        : await canonicalCommander(deck.value?.commanders.length ? deck.value.commanders : splitCommanders(form.commander)),
    }
    if (editingId.value) {
      const player = tournament.players.find(p => p.id === editingId.value)!
      const clash = findDuplicate(tournament, data)
      if (clash && clash.id !== player.id) throw new Error(`Já existe uma inscrição com esses dados: ${clash.name}.`)
      Object.assign(player, data)
      toast.add({ title: 'Inscrição atualizada', description: player.name, color: 'success' })
    }
    else {
      // Na inscrição do próprio organizador, a ligação com a conta (como a de quem se inscreve pelo celular).
      // Escolhido no cadastro: a inscrição fica ligada à conta do jogador.
      const playerId = selfRegistering.value ? cloud.profile.value?.id : usePicker.value ? picked.value.playerId : undefined
      const added = addPlayer(tournament, { ...data, source: 'manual', playerId })
      if (!added) throw new Error('Jogador já inscrito (mesmo e-mail ou nome).')
      toast.add({ title: 'Inscrito!', description: `${added.name}${added.commander && showsCommander(tournament, added, myPlayerId.value) ? ` — ${added.commander}` : ''}`, color: 'success' })
    }
    resetForm()
  }
  catch (e) {
    toast.add({ title: (e as Error).message, color: 'error' })
  }
  finally {
    saving.value = false
  }
}

function resetForm() {
  editingId.value = null
  selfRegistering.value = false
  form.name = ''
  form.email = ''
  form.decklist = ''
  form.deckUrl = ''
  form.commander = ''
  picked.value = { name: '', email: '' }
  nextTick(() => nameInput.value?.inputRef?.focus())
}

function edit(p: Player) {
  selfRegistering.value = false
  editingId.value = p.id
  form.name = p.name
  form.email = p.email ?? ''
  // Listas secretas (Playoffs): o formulário não recebe a lista nem o link; o comandante (público) pode ser corrigido.
  // Antes do sorteio, a inscrição de outro jogador não traz nem o comandante.
  const secret = !showsCommander(t.value!, p, myPlayerId.value)
  const deckHidden = listsHidden.value || secret
  form.decklist = deckHidden ? '' : p.decklist ?? ''
  form.deckUrl = deckHidden ? '' : p.deckUrl ?? ''
  form.commander = secret || (p.decklist && !deckHidden) ? '' : p.commander ?? ''
}

function hasPlayed(id: string) {
  return t.value!.rounds.some(r => r.pods.some(p => p.playerIds.includes(id)))
}

async function remove(p: Player) {
  if (!confirm(`Remover a inscrição de ${p.name}?`)) return
  try {
    // Inscrito pela conta: cancela também a inscrição online, senão ela volta na próxima sincronização.
    if (p.playerId && cloud.isInCloud(t.value!.id)) await cloud.removeRegistration(t.value!.id, p.playerId)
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

</script>

<style scoped>
.back:hover { border-color: var(--amarelo); }
.reg { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 24px; align-items: start; }
@media (max-width: 1000px) { .reg { grid-template-columns: minmax(0, 1fr); } }
.preview { display: flex; margin: 4px -24px 0; border-top: 2px solid var(--lilas); }
.picked-mail { margin-top: 6px; font-size: 14px; color: var(--tinta-2); }
.urow { display: flex; flex-wrap: wrap; align-items: stretch; border-bottom: 2px solid var(--lilas); }
.urow:last-child { border-bottom: 0; }
.urow > :deep(.pn) { flex: 1 1 320px; }
.urow--drop { opacity: .55; }
.urow--editing { background: var(--nevoa); }
.urow__acts { display: flex; align-items: center; gap: 6px; padding: 8px 16px; margin-left: auto; }
.cg-tag--warn { background: #FFF3C4; color: #6B4B00; }
.req { display: block; color: var(--tinta); }
.missing { margin: 0; padding: 10px 14px; border-radius: 12px; background: #FFF3C4; color: #6B4B00; font-size: 14px; }
</style>
