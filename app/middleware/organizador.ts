/**
 * Páginas do organizador (`/torneio/:id`, inscrição, telão): trabalham com a
 * cópia do torneio guardada neste navegador. Se ela não está aqui, o
 * organizador a baixa do histórico online; quem não organiza vai para a
 * página pública do evento.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  const id = String(to.params.id)
  const { tournaments } = useTournaments()
  const isLocal = () => tournaments.value.some(t => t.id === id)
  if (isLocal()) return
  const cloud = useCloudSync()
  if (!cloud.enabled.value) return
  await cloud.whenReady()
  if (isLocal()) return
  if (!cloud.isOrganizer.value) return navigateTo(`/eventos/${id}`, { replace: true })
  try {
    await cloud.openFromCloud(id)
  }
  catch {
    // Sem internet ou torneio inexistente: a página mostra "Torneio não encontrado".
  }
})
