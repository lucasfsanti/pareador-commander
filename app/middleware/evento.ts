import { publicLinkRedirect } from '~/domain/cloud'

/**
 * Página pública do evento (`/eventos/:id`): organizador também fica nela e
 * pode se inscrever. Só sem o site o torneio deste navegador abre na página de
 * organizador (regra em `publicLinkRedirect`).
 */
export default defineNuxtRouteMiddleware((to) => {
  const { tournaments } = useTournaments()
  const target = publicLinkRedirect(String(to.params.id), {
    cloudEnabled: useCloudSync().enabled.value,
    localIds: tournaments.value.map(t => t.id),
  })
  if (target) return navigateTo(target, { replace: true })
})
