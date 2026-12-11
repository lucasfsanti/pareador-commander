<template>
  <div class="space-y-4">
    <UFormField label="Importar pelo link" help="Do Archidekt a lista vem direto. O Moxfield e a LigaMagic não deixam outros sites buscarem a lista: copie o texto exportado e toque em “Colar”.">
      <div class="link">
        <UInput
          v-model="url"
          size="lg"
          type="url"
          inputmode="url"
          class="link__input"
          placeholder="https://archidekt.com/decks/…"
          autocomplete="off"
          @update:model-value="notice = null"
          @keydown.enter.prevent="importDeck"
        />
        <UButton size="lg" variant="outline" icon="ic:round-download" label="Importar" :loading="loading" :disabled="!url.trim()" @click="importDeck" />
      </div>
      <div v-if="notice" class="notice" :class="`notice--${notice.kind}`" role="status">
        <span>{{ notice.text }}</span>
        <a v-if="notice.open" :href="notice.open" target="_blank" rel="noopener">Abrir o deck</a>
      </div>
    </UFormField>

    <UFormField label="Lista do deck (formato MTG Arena)" :help="help">
      <template #hint>
        <UButton size="xs" variant="outline" icon="ic:round-content-paste" label="Colar" @click="pasteFromClipboard" />
      </template>
      <UTextarea v-model="decklist" :rows="10" class="w-full font-mono text-xs" :placeholder="PLACEHOLDER" />
      <p v-if="pasteError" class="notice notice--err" role="status">{{ pasteError }}</p>
    </UFormField>
  </div>
</template>

<script setup lang="ts">
import { EXPORT_STEPS, IMPORTABLE, PLATFORM_NAMES, PLATFORM_SUBJECT, parseDeckLink, type ImportResult } from '~~/supabase/functions/_shared/deckImport'

/**
 * Campo da lista do deck: importar pelo link, colar o que foi copiado ou digitar.
 * Do Archidekt busca a lista pela Edge Function `importar-deck`; do Moxfield e da
 * LigaMagic explica como exportar. Um link colado no campo da lista vira importação.
 */
const props = defineProps<{ /** Frase a mais no fim da ajuda do campo da lista. */ note?: string }>()
const decklist = defineModel<string>({ required: true })

const PLACEHOLDER = 'Commander\n1 Kinnan, Bonder Prodigy (IKO) 192\n\nDeck\n1 Arcane Signet (ELD) 331\n1 Sol Ring (C21) 263\n…'
const help = computed(() => [
  'Use “Colar” depois de copiar a lista exportada. No Moxfield/Archidekt: Export → MTG Arena. Na LigaMagic: abra o deck, clique em Exportar → Magic Arena (MTGA) e copie o texto.',
  'Inclua a seção “Commander”. Exatamente 100 cartas contando o(s) comandante(s), ou 101 com companion. Em branco: sem lista.',
  props.note,
].filter(Boolean).join(' '))

const url = ref('')
const loading = ref(false)
const notice = ref<{ kind: 'ok' | 'err' | 'info'; text: string; open?: string } | null>(null)
const pasteError = ref('')

watch(decklist, (text) => {
  pasteError.value = ''
  // Link colado no campo da lista: em vez de uma lista inválida, importa (ou explica como exportar).
  const trimmed = text.trim()
  if (trimmed && parseDeckLink(trimmed)) {
    decklist.value = ''
    importFrom(trimmed)
  }
})

/** Cola o que foi copiado: um link de deck vai para a importação; o resto, para o campo da lista. */
async function pasteFromClipboard() {
  pasteError.value = ''
  let text: string
  try {
    if (!navigator.clipboard?.readText) throw new Error('sem acesso')
    text = (await navigator.clipboard.readText()).trim()
  }
  catch {
    pasteError.value = 'O navegador não deixou ler o que foi copiado. Toque e segure no campo da lista e escolha “Colar”.'
    return
  }
  if (!text) {
    pasteError.value = 'Não há texto copiado. Copie a lista exportada (ou o link do deck) e toque em “Colar” de novo.'
    return
  }
  if (parseDeckLink(text)) importFrom(text)
  else decklist.value = text
}

function importFrom(link: string) {
  url.value = link
  importDeck()
}

async function importDeck() {
  const link = parseDeckLink(url.value)
  if (!link) {
    notice.value = { kind: 'err', text: 'Link não reconhecido. Use o link de um deck do Archidekt, Moxfield ou LigaMagic.' }
    return
  }
  const site = PLATFORM_NAMES[link.platform]
  if (!IMPORTABLE.includes(link.platform)) {
    notice.value = { kind: 'info', text: `${PLATFORM_SUBJECT[link.platform]} não deixa outros sites buscarem a lista. ${EXPORT_STEPS[link.platform]} Depois toque em “Colar”.`, open: link.url }
    return
  }
  const sb = useSupabase()
  if (!sb) {
    notice.value = { kind: 'info', text: `Este site não busca listas pelo link. ${EXPORT_STEPS[link.platform]} Depois toque em “Colar”.`, open: link.url }
    return
  }

  loading.value = true
  notice.value = null
  try {
    const { data, error } = await sb.functions.invoke<ImportResult['body']>('importar-deck', { body: { url: link.url } })
    if (error) {
      // Erros da função vêm com a mensagem em português no corpo da resposta (sem internet, não há resposta).
      const context = (error as { context?: unknown }).context
      const body = context instanceof Response ? await context.json().catch(() => null) as ImportResult['body'] | null : null
      throw new Error(body?.error ?? `Não foi possível buscar a lista no ${site}. Verifique a internet ou cole a lista exportada.`)
    }
    if (!data?.decklist) throw new Error(`O deck do ${site} está vazio.`)
    decklist.value = data.decklist
    notice.value = { kind: 'ok', text: `Lista importada do ${site}${data.name ? `: “${data.name}”` : ''}. Confira abaixo.` }
  }
  catch (e) {
    notice.value = { kind: 'err', text: (e as Error).message, open: link.url }
  }
  finally {
    loading.value = false
  }
}
</script>

<style scoped>
.link { display: flex; gap: 8px; }
.link__input { flex: 1; min-width: 0; }
.notice { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin-top: 8px; padding: 8px 12px; border-radius: 12px; font: 500 14px/1.35 var(--f-sans); }
.notice a { font-weight: 600; text-decoration: underline; text-underline-offset: 2px; white-space: nowrap; }
.notice--ok { background: #E2F3E9; color: var(--verde); }
.notice--err { background: #FBE4E2; color: var(--vermelho); }
.notice--info { background: #FFF3C4; color: #6B4B00; }
</style>
