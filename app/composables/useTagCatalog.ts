import { computed, ref, watch } from 'vue'
import { collectTags, TAG_SUGGESTIONS } from '~/domain/tags'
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
