import type { RouteLocationRaw } from 'vue-router'

/** Parâmetro da URL com a tag escolhida (`tipo`: nome antigo, de links já compartilhados). */
const PARAM = 'tag'
const LEGACY_PARAM = 'tipo'

const queryText = (value: unknown) => (typeof value === 'string' && value.trim()) || undefined

/**
 * Tag escolhida no filtro. Fica na URL (`?tag=cEDH`) para valer ao abrir um
 * jogador ou comandante e ao voltar para os eventos.
 */
export function useTagFilter() {
  const route = useRoute()
  const router = useRouter()
  const tag = computed<string | undefined>({
    get: () => queryText(route.query[PARAM]) ?? queryText(route.query[LEGACY_PARAM]),
    set: (value) => { void router.replace({ query: { ...route.query, [LEGACY_PARAM]: undefined, [PARAM]: value || undefined } }) },
  })
  /** Link que leva o filtro junto. */
  const withTag = (path: string, query: Record<string, string | undefined> = {}): RouteLocationRaw =>
    ({ path, query: { ...query, [PARAM]: tag.value } })
  return { tag, withTag }
}
