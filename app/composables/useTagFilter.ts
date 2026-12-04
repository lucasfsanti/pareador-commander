import type { RouteLocationRaw } from 'vue-router'

/**
 * Tipo de torneio escolhido no filtro. Fica na URL (`?tipo=cEDH`) para valer
 * ao abrir um jogador ou comandante e ao voltar para os eventos.
 */
export function useTagFilter() {
  const route = useRoute()
  const router = useRouter()
  const tag = computed<string | undefined>({
    get: () => (typeof route.query.tipo === 'string' && route.query.tipo.trim()) || undefined,
    set: (value) => { void router.replace({ query: { ...route.query, tipo: value || undefined } }) },
  })
  /** Link que leva o filtro junto. */
  const withTag = (path: string, query: Record<string, string | undefined> = {}): RouteLocationRaw =>
    ({ path, query: { ...query, tipo: tag.value } })
  return { tag, withTag }
}
