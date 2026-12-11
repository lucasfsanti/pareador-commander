<template>
  <UFormField label="Importar pelo link" help="Do Archidekt a lista vem direto. O Moxfield e a LigaMagic não deixam outros sites buscarem a lista: cole o texto exportado no campo abaixo.">
    <div class="link">
      <UInput
        v-model="url"
        size="lg"
        type="url"
        inputmode="url"
        class="link__input"
        placeholder="https://archidekt.com/decks/…"
        autocomplete="off"
        @keydown.enter.prevent="importDeck"
      />
      <UButton size="lg" variant="outline" icon="ic:round-download" label="Importar" :loading="loading" :disabled="!url.trim()" @click="importDeck" />
    </div>
    <div v-if="notice" class="notice" :class="`notice--${notice.kind}`" role="status">
      <span>{{ notice.text }}</span>
      <a v-if="notice.open" :href="notice.open" target="_blank" rel="noopener">Abrir o deck</a>
    </div>
  </UFormField>
</template>

<script setup lang="ts">
import { EXPORT_STEPS, IMPORTABLE, PLATFORM_NAMES, PLATFORM_SUBJECT, parseDeckLink, type ImportResult } from '~~/supabase/functions/_shared/deckImport'

/**
 * Campo para importar a lista pelo link do deck. Do Archidekt busca a lista pela
 * Edge Function `importar-deck`; do Moxfield e da LigaMagic explica como exportar.
 */
const emit = defineEmits<{ import: [decklist: string] }>()

const url = ref('')
const loading = ref(false)
const notice = ref<{ kind: 'ok' | 'err' | 'info'; text: string; open?: string } | null>(null)

watch(url, () => { notice.value = null })

async function importDeck() {
  const link = parseDeckLink(url.value)
  if (!link) {
    notice.value = { kind: 'err', text: 'Link não reconhecido. Use o link de um deck do Archidekt, Moxfield ou LigaMagic.' }
    return
  }
  const site = PLATFORM_NAMES[link.platform]
  if (!IMPORTABLE.includes(link.platform)) {
    notice.value = { kind: 'info', text: `${PLATFORM_SUBJECT[link.platform]} não deixa outros sites buscarem a lista. ${EXPORT_STEPS[link.platform]} Depois cole no campo abaixo.`, open: link.url }
    return
  }
  const sb = useSupabase()
  if (!sb) {
    notice.value = { kind: 'info', text: `Este site não busca listas pelo link. ${EXPORT_STEPS[link.platform]} Depois cole no campo abaixo.`, open: link.url }
    return
  }

  loading.value = true
  try {
    const { data, error } = await sb.functions.invoke<ImportResult['body']>('importar-deck', { body: { url: link.url } })
    if (error) {
      // Erros da função vêm com a mensagem em português no corpo da resposta (sem internet, não há resposta).
      const context = (error as { context?: unknown }).context
      const body = context instanceof Response ? await context.json().catch(() => null) as ImportResult['body'] | null : null
      throw new Error(body?.error ?? `Não foi possível buscar a lista no ${site}. Verifique a internet ou cole a lista exportada.`)
    }
    if (!data?.decklist) throw new Error(`O deck do ${site} está vazio.`)
    emit('import', data.decklist)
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
