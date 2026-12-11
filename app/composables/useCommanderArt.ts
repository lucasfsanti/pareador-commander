import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { cardKey, DEFAULT_FOCUS, focusFromFaces, type ArtFocus } from '~/domain/commanders'

/**
 * Arte e identidade de cor dos comandantes, vindas do Scryfall.
 *
 * - Os nomes são resolvidos em lote (POST /cards/collection, até 75 por vez);
 *   o que não for achado pelo nome exato tenta a busca aproximada (fuzzy).
 * - Cada arte é analisada uma vez para achar o ponto de interesse: primeiro um
 *   detector de rostos (SSD MobileNet v1, modelo em /models, roda no navegador);
 *   sem rosto confiável, o recorte inteligente (smartcrop).
 * - Tudo fica em cache no localStorage; o foco ajustado à mão tem prioridade.
 * - Sem internet as artes simplesmente não aparecem.
 */

export interface CardInfo {
  /** Nome oficial da carta. */
  name: string
  artUrl?: string
  /** Identidade de cor (ex.: "WUB"). */
  identity: string
  focus?: ArtFocus
  /** Foco ajustado pelo organizador (prioridade sobre a análise). */
  manual?: { fx: number; fy: number }
  /** Nome não encontrado no Scryfall. */
  missing?: boolean
  fetchedAt: number
}

export interface CommanderArt {
  key: string
  name: string
  info?: CardInfo
  /** Foco a usar agora (manual > análise > padrão). */
  focus: ArtFocus
}

const STORAGE_KEY = 'commander:cards:v1'
const SCRYFALL = 'https://api.scryfall.com'
const MISSING_RETRY_MS = 24 * 60 * 60 * 1000

function loadCache(): Record<string, CardInfo> {
  if (typeof localStorage === 'undefined') return {}
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, CardInfo>
  }
  catch {
    return {}
  }
}

const cache = ref<Record<string, CardInfo>>(loadCache())
let saving = false

function persist() {
  if (typeof localStorage === 'undefined') return
  saving = true
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cache.value)) }
  catch { /* cota cheia: segue só em memória */ }
  saving = false
}

if (typeof window !== 'undefined') {
  // Telão e janela do organizador compartilham o mesmo cache.
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY && !saving && event.newValue) cache.value = JSON.parse(event.newValue)
  })
}

// ---------------------------------------------------------------- Scryfall

interface ScryfallCard {
  name: string
  color_identity?: string[]
  image_uris?: { art_crop?: string }
  card_faces?: { image_uris?: { art_crop?: string } }[]
}

function toInfo(card: ScryfallCard): CardInfo {
  return {
    name: card.name,
    artUrl: card.image_uris?.art_crop ?? card.card_faces?.find(f => f.image_uris?.art_crop)?.image_uris?.art_crop,
    identity: (card.color_identity ?? []).join(''),
    fetchedAt: Date.now(),
  }
}

const pending = new Map<string, string>() // key -> nome digitado
const inFlight = new Set<string>()
let flushTimer: ReturnType<typeof setTimeout> | undefined

function needsFetch(key: string): boolean {
  const info = cache.value[key]
  if (inFlight.has(key)) return false
  if (!info) return true
  if (info.missing) return Date.now() - info.fetchedAt > MISSING_RETRY_MS
  // Entrada criada só com o foco manual (vinda de um backup): ainda falta buscar a carta.
  return !info.artUrl && !info.fetchedAt
}

function request(name: string) {
  const key = cardKey(name)
  if (!key || !needsFetch(key) || typeof window === 'undefined') return
  pending.set(key, name)
  clearTimeout(flushTimer)
  flushTimer = setTimeout(flush, 60)
}

function store(key: string, info: CardInfo) {
  const previous = cache.value[key]
  cache.value[key] = { ...info, manual: previous?.manual, focus: previous?.artUrl === info.artUrl ? previous?.focus : undefined }
  // O nome oficial também vira chave (ex.: digitado "kinnan" → "Kinnan, Bonder Prodigy").
  const official = cardKey(info.name)
  if (official !== key && !cache.value[official]) cache.value[official] = cache.value[key]!
}

async function flush() {
  const batch = [...pending.entries()].slice(0, 75)
  for (const [key] of batch) { pending.delete(key); inFlight.add(key) }
  if (pending.size) flushTimer = setTimeout(flush, 120)
  if (!batch.length) return
  try {
    const res = await fetch(`${SCRYFALL}/cards/collection`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ identifiers: batch.map(([, name]) => ({ name })) }),
    })
    if (!res.ok) throw new Error(`Scryfall ${res.status}`)
    const data = await res.json() as { data: ScryfallCard[]; not_found?: { name: string }[] }
    const byKey = new Map(data.data.map(c => [cardKey(c.name), c]))
    const notFound: [string, string][] = []
    for (const [key, name] of batch) {
      // Cartas de duas faces voltam como "Frente // Verso".
      const card = byKey.get(key) ?? data.data.find(c => cardKey(c.name).startsWith(`${key} //`))
      if (card) store(key, toInfo(card))
      else notFound.push([key, name])
    }
    for (const [key, name] of notFound) await fuzzy(key, name)
    persist()
  }
  catch {
    // Sem internet ou Scryfall fora: tenta de novo na próxima vez que o nome aparecer.
  }
  finally {
    for (const [key] of batch) inFlight.delete(key)
  }
}

async function fuzzy(key: string, name: string) {
  await new Promise(resolve => setTimeout(resolve, 100)) // respeita o limite de requisições do Scryfall
  try {
    const res = await fetch(`${SCRYFALL}/cards/named?fuzzy=${encodeURIComponent(name)}`, { headers: { Accept: 'application/json' } })
    if (res.ok) store(key, toInfo(await res.json() as ScryfallCard))
    else if (res.status === 404) cache.value[key] = { name, identity: '', missing: true, fetchedAt: Date.now(), manual: cache.value[key]?.manual }
  }
  catch { /* tenta de novo depois */ }
}

// ---------------------------------------------------------------- análise da arte

const analysisQueue: string[] = []
let baseURL = '/'
let analysing = false
type FaceApi = typeof import('@vladmandic/face-api')
let faceApi: Promise<FaceApi | null> | null = null

function loadFaceApi(): Promise<FaceApi | null> {
  faceApi ??= (async () => {
    try {
      const api = await import('@vladmandic/face-api')
      // Os tipos do face-api não expõem tf.ready(), mas ele existe e escolhe o backend (WebGL ou CPU).
      await (api.tf as unknown as { ready: () => Promise<void> }).ready()
      await api.nets.ssdMobilenetv1.loadFromUri(`${baseURL}models`)
      return api
    }
    catch (e) {
      console.warn('[Commander] Detector de rostos indisponível; usando só o recorte inteligente.', e)
      return null
    }
  })()
  return faceApi
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`Falha ao carregar ${url}`))
    img.src = url
  })
}

async function analyse(url: string): Promise<ArtFocus> {
  const img = await loadImage(url)
  const api = await loadFaceApi()
  if (api) {
    try {
      const detections = await api.detectAllFaces(img, new api.SsdMobilenetv1Options({ minConfidence: 0.2, maxResults: 10 }))
      const focus = focusFromFaces(detections.map(d => ({ x: d.box.x, y: d.box.y, width: d.box.width, height: d.box.height, score: d.score })), img.naturalWidth, img.naturalHeight)
      if (focus) return focus
    }
    catch (e) {
      console.warn('[Commander] Falha na detecção de rostos.', e)
    }
  }
  const smartcrop = (await import('smartcrop')).default
  const { topCrop: c } = await smartcrop.crop(img, { width: 240, height: 120, minScale: 0.45 })
  return { fx: (c.x + c.width / 2) / img.naturalWidth, fy: (c.y + c.height / 2) / img.naturalHeight, source: 'smart' }
}

function enqueueAnalysis(key: string) {
  if (typeof window === 'undefined' || analysisQueue.includes(key)) return
  analysisQueue.push(key)
  if (!analysing) void runAnalysis()
}

async function runAnalysis() {
  analysing = true
  while (analysisQueue.length) {
    const key = analysisQueue.shift()!
    const info = cache.value[key]
    if (!info?.artUrl || info.focus) continue
    try {
      const focus = await analyse(info.artUrl)
      for (const k of Object.keys(cache.value)) {
        if (cache.value[k]!.artUrl === info.artUrl) cache.value[k] = { ...cache.value[k]!, focus }
      }
      persist()
    }
    catch {
      // Sem internet: fica com o foco padrão e tenta de novo numa próxima visita.
    }
  }
  analysing = false
}

// ---------------------------------------------------------------- API

function artFor(name: string): CommanderArt {
  const key = cardKey(name)
  const info = cache.value[key]
  const focus: ArtFocus = info?.manual
    ? { ...info.manual, source: 'manual' }
    : info?.focus ?? DEFAULT_FOCUS
  return { key, name: info?.name ?? name, info, focus }
}

/** Artes dos comandantes (um ou dois nomes), reativas ao cache. */
export function useCommanderArt(names: MaybeRefOrGetter<string[]>) {
  baseURL = useRuntimeConfig().app.baseURL
  const arts = computed(() => toValue(names).map(artFor))

  watch(arts, (list) => {
    for (const a of list) {
      request(a.name)
      if (a.info?.artUrl && !a.info.focus) enqueueAnalysis(a.key)
    }
  }, { immediate: true })

  return arts
}

/**
 * Arte de um comandante como está agora no cache (sem pedir ao Scryfall). Reativa dentro de `computed`.
 * Use junto com `useCommanderArt` quando precisar que as cartas que faltam sejam buscadas.
 */
export function commanderArtFor(name: string): CommanderArt {
  return artFor(name)
}

/** Ajuste manual do foco de uma carta (vale para todas as telas e torneios). */
export function setManualFocus(name: string, focus: { fx: number; fy: number } | undefined) {
  const key = cardKey(name)
  const info = cache.value[key]
  if (!info) return
  for (const k of Object.keys(cache.value)) {
    if (k === key || (info.artUrl && cache.value[k]!.artUrl === info.artUrl)) cache.value[k] = { ...cache.value[k]!, manual: focus }
  }
  persist()
}

/** Focos manuais vindos de um backup (chave = cardKey). */
export function importManualFocus(focus: Record<string, { fx: number; fy: number }> | undefined) {
  if (!focus) return
  for (const [key, value] of Object.entries(focus)) {
    cache.value[key] = cache.value[key]
      ? { ...cache.value[key]!, manual: value }
      : { name: key, identity: '', fetchedAt: 0, manual: value }
  }
  persist()
}

/** Focos manuais das cartas usadas pelos nomes dados (para guardar no backup). */
export function manualFocusFor(names: string[]): Record<string, { fx: number; fy: number }> {
  const out: Record<string, { fx: number; fy: number }> = {}
  for (const name of names) {
    const key = cardKey(name)
    const manual = cache.value[key]?.manual
    if (manual) out[key] = manual
  }
  return out
}
