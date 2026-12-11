<template>
  <UFormField label="Link do deck" :help="help" :error="error">
    <div class="link">
      <UInput
        v-model="model"
        size="lg"
        type="url"
        inputmode="url"
        class="link__input"
        placeholder="https://moxfield.com/decks/…"
        autocomplete="off"
        @focus="focused = true"
        @blur="tidy"
        @keydown.enter.prevent="canImport && importDeck()"
      />
      <UButton
        v-if="canImport"
        size="lg"
        variant="outline"
        icon="ic:round-download"
        label="Importar lista"
        :loading="loading"
        @click="importDeck()"
      />
    </div>
    <div v-if="message" class="notice" :class="`notice--${message.kind}`" role="status">
      <span>{{ message.text }}</span>
      <button v-if="message.refresh" type="button" class="notice__action" :disabled="loading" @click="importDeck(undefined, true)">
        Buscar de novo
      </button>
      <a v-if="message.open" :href="message.open" target="_blank" rel="noopener">Abrir o deck</a>
    </div>
  </UFormField>
</template>

<script setup lang="ts">
import { checkDeckUrl } from '~/domain/deckUrl'
import {
  EXPORT_STEPS, IMPORT_FUNCTIONS, PLATFORM_NAMES, PLATFORM_SUBJECT, importableLink, parseDeckLink,
  type ImportBody,
} from '~~/supabase/functions/_shared/importar-deck'

/**
 * Campo do link do deck (Moxfield, Archidekt, LigaMagic…). O erro só aparece
 * fora do campo (não enquanto se digita); ao sair, completa o endereço
 * (ex.: põe o https://). Quem salva confere de novo com `checkDeckUrl`.
 *
 * Com o link de um deck do Moxfield ou do Archidekt, "Importar lista" busca a
 * lista pela Edge Function da plataforma (`importar-moxfield`,
 * `importar-archidekt`) e a entrega em `imported`. Do link da LigaMagic, e sem
 * o Supabase configurado, explica como exportar a lista.
 */
defineProps<{ help?: string }>()
const model = defineModel<string>({ required: true })
const emit = defineEmits<{ imported: [decklist: string] }>()

const sb = useSupabase()
const focused = ref(false)
const check = computed(() => checkDeckUrl(model.value))
const error = computed(() => (!focused.value && !check.value.ok ? check.value.error : undefined))
const link = computed(() => parseDeckLink(model.value))
const canImport = computed(() => !!sb && importableLink(link.value))

const loading = ref(false)
type Notice = { kind: 'ok' | 'err' | 'info'; text: string; open?: string; refresh?: boolean }
const result = ref<(Notice & { url: string }) | null>(null)

/** Aviso do último pedido (enquanto o link não muda) ou, sem ele, como exportar a lista dos sites sem importação. */
const message = computed<Notice | null>(() => {
  if (result.value && result.value.url === link.value?.url) return result.value
  const l = link.value
  if (!l || canImport.value) return null
  return { kind: 'info', text: `${PLATFORM_SUBJECT[l.platform]} não deixa outros sites buscarem a lista. ${EXPORT_STEPS[l.platform]} Depois toque em “Colar” na lista.`, open: l.url }
})

function tidy() {
  focused.value = false
  if (check.value.ok) model.value = check.value.url ?? ''
}

/** "Buscada há 3 min", pelo horário em que a função buscou a lista. */
function fetchedAgo(iso?: string): string {
  const minutes = iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 60_000) : 0
  return minutes >= 1 ? `buscada há ${minutes} min` : 'buscada há pouco'
}

/**
 * Importa a lista do link (`url`, quando o link acabou de ser posto no campo e
 * o modelo ainda não chegou aqui). `refresh` ignora o cache da função.
 */
async function importDeck(url?: string, refresh = false) {
  const l = parseDeckLink(url ?? model.value)
  if (!sb || !importableLink(l) || loading.value) return
  const site = PLATFORM_NAMES[l.platform]
  loading.value = true
  result.value = null
  try {
    const { data, error } = await sb.functions.invoke<ImportBody>(IMPORT_FUNCTIONS[l.platform], { body: { url: l.url, refresh } })
    if (error) {
      // Erros da função vêm com a mensagem em português no corpo da resposta (sem internet, não há resposta).
      const context = (error as { context?: unknown }).context
      const body = context instanceof Response ? await context.json().catch(() => null) as ImportBody | null : null
      throw new Error(body?.error ?? `Não foi possível buscar a lista no ${site}. Verifique a internet ou cole a lista exportada.`)
    }
    if (!data?.decklist) throw new Error(`O deck do ${site} está vazio.`)
    emit('imported', data.decklist)
    const what = `Lista importada do ${site}${data.name ? `: “${data.name}”` : ''}`
    result.value = data.cached
      ? { kind: 'ok', url: l.url, text: `${what}, ${fetchedAgo(data.fetchedAt)}. Mudou o deck?`, refresh: true }
      : { kind: 'ok', url: l.url, text: `${what}. Confira a lista.` }
  }
  catch (e) {
    result.value = { kind: 'err', url: l.url, text: (e as Error).message, open: l.url }
  }
  finally {
    loading.value = false
  }
}

defineExpose({ importDeck })
</script>

<style scoped>
.link { display: flex; flex-wrap: wrap; gap: 8px; }
.link__input { flex: 1 1 260px; min-width: 0; }
.notice { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin-top: 8px; padding: 8px 12px; border-radius: 12px; font: 500 14px/1.35 var(--f-sans); }
.notice a, .notice__action { font-weight: 600; text-decoration: underline; text-underline-offset: 2px; white-space: nowrap; }
.notice__action:disabled { opacity: .5; }
.notice--ok { background: #E2F3E9; color: var(--verde); }
.notice--err { background: #FBE4E2; color: var(--vermelho); }
.notice--info { background: #FFF3C4; color: #6B4B00; }
</style>
