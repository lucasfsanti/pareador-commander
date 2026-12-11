import { computed } from 'vue'
import { ligaImportJson } from '~/domain/exporters'
import type { Tournament } from '~/domain/types'

/**
 * Exportação do torneio encerrado para a Liga (formato da extensão Counter Liga).
 *
 * Só organizadores veem o botão: com o histórico online, quem tem o papel de
 * organizador; sem ele, o app é só do organizador (mesma regra dos premiados).
 * Copia o JSON para colar na liga ("Lançar resultados → Colar resultados");
 * se o navegador não deixar copiar, baixa o mesmo JSON num arquivo.
 */
export function useLigaExport() {
  const toast = useToast()
  const cloud = useCloudSync()
  const canExportToLiga = computed(() => !cloud.enabled.value || cloud.isOrganizer.value)

  async function exportToLiga(t: Tournament) {
    let text: string
    try {
      text = ligaImportJson(t)
    }
    catch (e) {
      toast.add({ title: (e as Error).message, color: 'error' })
      return
    }
    try {
      await navigator.clipboard.writeText(text)
      toast.add({ title: 'Resultado copiado para a Liga', description: 'Na liga: Lançar resultados → Colar resultados.', color: 'success' })
    }
    catch {
      downloadFile(`${slugify(t.settings.name)}-${t.settings.date}-liga.json`, text)
      toast.add({ title: 'O navegador não deixou copiar', description: 'Baixei o arquivo: abra, copie o conteúdo e cole na liga em Lançar resultados → Colar resultados.', color: 'warning' })
    }
  }

  return { canExportToLiga, exportToLiga }
}
