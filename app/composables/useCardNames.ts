/**
 * Conferência dos nomes das cartas no Scryfall (em inglês ou em português),
 * com as regras de `domain/cardNames.ts`.
 *
 * Os nomes já achados ficam guardados no navegador (`localStorage`), então a
 * mesma lista (ou outra com as mesmas cartas) não é conferida de novo. Os não
 * achados ficam só na memória da página, para uma correção no Scryfall valer
 * na próxima visita.
 */
import { computed, onScopeDispose, ref, watch, type Ref } from 'vue'
import {
  chunk, collectionBody, collectionNotFound, COLLECTION_BATCH, deckCardNames, nameKey,
  portugueseNotFound, portugueseQueries, withNameCheck, type NameCheck, type PrintedCard,
} from '~/domain/cardNames'
import type { ParsedDeck } from '~/domain/decklist'
import { throttle } from '~/composables/useScryfallCommanders'

const SCRYFALL = 'https://api.scryfall.com'
const STORAGE_KEY = 'counter-commander:cartas-conferidas'

let known: Set<string> | undefined
const unknownInPage = new Set<string>()

function knownNames(): Set<string> {
  if (!known) {
    try {
      known = new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as string[])
    }
    catch {
      known = new Set()
    }
  }
  return known
}

function remember(names: string[]) {
  const set = knownNames()
  for (const name of names) set.add(nameKey(name))
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...set]))
  }
  catch { /* sem espaço: só não guarda */ }
}

async function notFoundInEnglish(names: string[], signal?: AbortSignal): Promise<string[]> {
  const missing: string[] = []
  for (const batch of chunk(names, COLLECTION_BATCH)) {
    await throttle()
    const res = await fetch(`${SCRYFALL}/cards/collection`, {
      method: 'POST',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(collectionBody(batch)),
      signal,
    })
    if (!res.ok) throw new Error(`Scryfall respondeu ${res.status}`)
    missing.push(...collectionNotFound(batch, await res.json() as { not_found?: { name?: string }[] }))
  }
  return missing
}

async function notFoundInPortuguese(names: string[], signal?: AbortSignal): Promise<string[]> {
  const missing: string[] = []
  for (const { query, names: batch } of portugueseQueries(names)) {
    await throttle()
    const res = await fetch(`${SCRYFALL}/cards/search?q=${encodeURIComponent(query)}&unique=cards`, {
      headers: { Accept: 'application/json' },
      signal,
    })
    if (res.status === 404) {
      missing.push(...batch)
      continue
    }
    if (!res.ok) throw new Error(`Scryfall respondeu ${res.status}`)
    const cards = ((await res.json()) as { data?: PrintedCard[] }).data ?? []
    missing.push(...portugueseNotFound(batch, cards))
  }
  return missing
}

/** Nomes que o Scryfall não conhece nem em inglês nem em português. Lança erro se o Scryfall não responder. */
export async function unknownCardNames(names: string[], signal?: AbortSignal): Promise<string[]> {
  const known = knownNames()
  const pending = names.filter(name => !known.has(nameKey(name)) && !unknownInPage.has(nameKey(name)))
  if (pending.length) {
    const notEnglish = await notFoundInEnglish(pending, signal)
    const notFound = notEnglish.length ? await notFoundInPortuguese(notEnglish, signal) : []
    const missing = new Set(notFound.map(nameKey))
    remember(pending.filter(name => !missing.has(nameKey(name))))
    for (const key of missing) unknownInPage.add(key)
  }
  return names.filter(name => unknownInPage.has(nameKey(name)))
}

/**
 * Confere os nomes da lista do formulário (um pouco depois de parar de
 * digitar) e devolve a lista com o resultado: `deck` com os erros e avisos dos
 * nomes, e `checking` enquanto a conferência não termina.
 */
export function useDeckNameCheck(deck: Ref<ParsedDeck | null>) {
  const check = ref<NameCheck>({ status: 'idle' })
  let timer: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined

  const names = computed(() => (deck.value ? deckCardNames(deck.value) : []))

  watch(() => names.value.join('\n'), () => {
    clearTimeout(timer)
    controller?.abort()
    const list = names.value
    if (!list.length) {
      check.value = { status: 'idle' }
      return
    }
    check.value = { status: 'checking' }
    timer = setTimeout(async () => {
      const current = new AbortController()
      controller = current
      try {
        const unknown = await unknownCardNames(list, current.signal)
        if (!current.signal.aborted) check.value = { status: 'done', unknown }
      }
      catch {
        if (!current.signal.aborted) check.value = { status: 'failed' }
      }
    }, 600)
  }, { immediate: true })

  onScopeDispose(() => {
    clearTimeout(timer)
    controller?.abort()
  })

  return {
    deck: computed(() => (deck.value ? withNameCheck(deck.value, check.value) : null)),
    checking: computed(() => check.value.status === 'checking'),
  }
}
