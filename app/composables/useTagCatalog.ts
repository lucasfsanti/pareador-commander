import { computed, onScopeDispose, ref, watch, type Ref } from 'vue'
import { collectTags, pickTags, TAG_PAGE_SIZE, TAG_SUGGESTIONS, tagKey } from '~/domain/tags'
import { useTournaments } from './useTournaments'

/**
 * Catálogo de tipos de torneio (tags): todo tipo já usado num torneio, mesmo
 * que os torneios dele tenham sido excluídos. Alimenta as sugestões do
 * formulário e as opções dos filtros.
 *
 * Junta duas fontes, e nenhuma delas esquece um tipo:
 * - a do navegador (`localStorage`): os tipos dos torneios deste computador,
 *   guardados assim que aparecem num torneio — vale sem internet e antes de
 *   o torneio ser enviado;
 * - a do banco (`tournament_tags`): os tipos de todos os torneios enviados,
 *   de qualquer computador (lida uma vez por visita; sem o banco configurado,
 *   ou antes da migração, fica só a do navegador).
 */

const STORAGE_KEY = 'pareador-commander:tags:v1'

function load(): string[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(raw) ? collectTags([raw.filter((t): t is string => typeof t === 'string')]) : []
  }
  catch {
    return []
  }
}

const localTags = ref<string[]>(load())
const cloudTags = ref<string[]>([])
let cloudRequested = false

/** Acrescenta tipos ao catálogo do navegador (os que já estão ficam como estão). */
function remember(tags: Iterable<readonly string[] | null | undefined>) {
  const next = collectTags([localTags.value, ...tags])
  if (next.length === localTags.value.length) return
  localTags.value = next
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
}

if (typeof window !== 'undefined') {
  const { tournaments } = useTournaments()
  // Inclui os tipos dos torneios que já estavam salvos antes do catálogo existir.
  watch(() => tournaments.value.map(t => t.settings.tags), lists => remember(lists), { immediate: true })

  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) localTags.value = load()
  })
}

export function useTagCatalog() {
  const sb = useSupabase()
  if (sb && !cloudRequested && typeof window !== 'undefined') {
    cloudRequested = true
    void Promise.resolve(sb.from('tournament_tags').select('name').order('name')).then(({ data }) => {
      if (data) cloudTags.value = collectTags([data.map(r => r.name as string)])
    }, () => { cloudRequested = false })
  }

  /** Tipos já usados (no navegador ou no banco), sem repetidos, as sugestões primeiro. */
  const tags = computed(() => collectTags([localTags.value, cloudTags.value]))
  /** Para o formulário: as sugestões e todos os tipos já usados. */
  const suggestions = computed(() => collectTags([[...TAG_SUGGESTIONS], tags.value]))

  return { tags, suggestions }
}

/** Escapa `%`, `_` e `\\` para usar o texto dentro de um padrão `like`. */
const likeEscape = (text: string) => text.replace(/[\\%_]/g, c => `\\${c}`)

/**
 * Seletor de tipos com carregamento sob demanda: mostra 25 por vez e, ao
 * rolar até o fim (`more()`), mais 25. Do banco, busca só o necessário, em
 * páginas de 25 em ordem de chave e já filtradas pela busca; os tipos do
 * navegador entram na mesma ordem. Só começa a buscar quando `active` (o menu
 * aberto); mudar a busca recomeça do início.
 */
export function useTagPicker(search: Ref<string>, active: Ref<boolean>) {
  const sb = useSupabase()
  const limit = ref(TAG_PAGE_SIZE)
  const cloud = ref<string[]>([])
  const cursor = ref<string>()
  const done = ref(!sb)
  const loading = ref(false)
  let generation = 0

  const view = computed(() => pickTags({
    local: localTags.value,
    cloud: cloud.value,
    cloudCursor: cursor.value,
    cloudDone: done.value,
    search: search.value,
    limit: limit.value,
  }))

  async function fetchPage() {
    if (!sb || done.value || loading.value) return
    const mine = generation
    loading.value = true
    let query = sb.from('tournament_tags').select('key, name').order('key').limit(TAG_PAGE_SIZE)
    if (cursor.value !== undefined) query = query.gt('key', cursor.value)
    const q = tagKey(search.value)
    if (q) query = query.like('key', `%${likeEscape(q)}%`)
    const { data, error } = await query
    if (mine !== generation) return
    loading.value = false
    // Sem a tabela (migração não aplicada) ou sem conexão: fica só o que o navegador conhece.
    if (error || !data) {
      done.value = true
      return
    }
    cloud.value = [...cloud.value, ...data.map(r => String(r.name))]
    if (data.length) cursor.value = String(data[data.length - 1]!.key)
    if (data.length < TAG_PAGE_SIZE) done.value = true
  }

  /** Esperando a digitação parar antes de ir ao banco. */
  const typing = ref(false)

  // Busca páginas do banco até ter o bastante para a página pedida.
  watch([active, () => view.value.needsCloud, loading, typing], () => {
    if (active.value && view.value.needsCloud && !loading.value && !typing.value) void fetchPage()
  }, { immediate: true })

  let timer: ReturnType<typeof setTimeout> | undefined
  watch(search, () => {
    generation++
    limit.value = TAG_PAGE_SIZE
    loading.value = false
    cloud.value = []
    cursor.value = undefined
    done.value = !sb
    if (!sb) return
    typing.value = true
    clearTimeout(timer)
    timer = setTimeout(() => { typing.value = false }, 250)
  })
  onScopeDispose(() => clearTimeout(timer))

  /** Mais uma página (ao rolar até o fim). */
  function more() {
    if (view.value.hasMore && !view.value.needsCloud) limit.value += TAG_PAGE_SIZE
  }

  return {
    items: computed(() => view.value.items),
    hasMore: computed(() => view.value.hasMore),
    loading,
    more,
  }
}
