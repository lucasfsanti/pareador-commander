/**
 * Página pública do evento (`/eventos/:id`): o organizador (ou quem tem o
 * torneio neste navegador) vai sempre para a página de organizador. Para ver
 * o evento como os jogadores veem, `?publico=1`.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  if (to.query.publico) return
  const id = String(to.params.id)
  const { tournaments } = useTournaments()
  if (tournaments.value.some(t => t.id === id)) return navigateTo(`/torneio/${id}`, { replace: true })
  const cloud = useCloudSync()
  if (!cloud.enabled.value) return
  await cloud.whenReady()
  if (cloud.isOrganizer.value) return navigateTo(`/torneio/${id}`, { replace: true })
})
