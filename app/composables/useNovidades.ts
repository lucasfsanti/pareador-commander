import { juntarLidas, lerLidas, type Novidade, novidadesNaoLidas, ordenarNovidades } from '@countergamehouse/libs/evento/novidades'
import { NOVIDADES } from '~/domain/novidades'

/**
 * Avisos de novidades lidos por organizador.
 *
 * Com o histórico online, cada conta de organizador tem os seus lidos na tabela
 * `news_reads` (o que um marca não some para os outros), com uma cópia no
 * navegador para funcionar sem internet: o que foi marcado offline sobe na
 * próxima vez que o site abrir. Sem histórico online, o app é de um organizador
 * só e os lidos ficam no navegador.
 */
const PREFIXO = 'pareador-commander:novidades-lidas'

export function useNovidades() {
  const cloud = useCloudSync()
  const open = useState('novidades:aberta', () => false)
  /** Avisos que a janela está mostrando (fixos enquanto ela está aberta, para o lido não sumir da tela). */
  const avisos = useState<Novidade[]>('novidades:avisos', () => [])
  const lidas = useState<string[]>('novidades:lidas', () => [])

  const userId = computed(() => cloud.session.value?.user.id)
  /** Sem histórico online o app é só do organizador; com ele, só quem tem o papel vê os avisos. */
  const organizador = computed(() => !cloud.enabled.value || (!!userId.value && cloud.isOrganizer.value))
  const chave = computed(() => `${PREFIXO}:${cloud.enabled.value ? userId.value : 'local'}`)
  const naoLidas = computed(() => novidadesNaoLidas(NOVIDADES, lidas.value))

  function guardar() {
    localStorage.setItem(chave.value, JSON.stringify(lidas.value))
  }

  async function enviar(ids: string[]) {
    const sb = useSupabase()
    if (!ids.length || !sb || !cloud.enabled.value || !userId.value) return
    // Sem a migração `novidades_lidas` ou sem internet, falha e fica só no navegador até a próxima vez.
    await sb.from('news_reads').upsert(ids.map(news_id => ({ news_id })), { onConflict: 'user_id,news_id', ignoreDuplicates: true })
  }

  /** Lê os lidos da conta (ou do navegador) e sobe o que foi marcado aqui e ainda não está no banco. */
  async function carregar() {
    const local = lerLidas(localStorage.getItem(chave.value))
    lidas.value = local
    const sb = useSupabase()
    if (!sb || !cloud.enabled.value || !userId.value) return
    const { data, error } = await sb.from('news_reads').select('news_id')
    if (error || !data) return
    const { lidas: todas, aEnviar } = juntarLidas(local, data.map(r => String(r.news_id)))
    lidas.value = todas
    guardar()
    await enviar(aEnviar).catch(() => {})
  }

  function marcarLidas(ids: string[]) {
    const novas = ids.filter(id => !lidas.value.includes(id))
    if (!novas.length) return
    lidas.value = [...lidas.value, ...novas].sort()
    guardar()
    void enviar(novas).catch(() => {})
  }

  /** Abre a janela com os avisos não lidos (sozinha, ao abrir o site). */
  function abrirNaoLidas() {
    avisos.value = naoLidas.value
    if (avisos.value.length) open.value = true
  }

  /** Reabre a janela pelo rodapé: os não lidos primeiro, depois os já lidos. */
  function mostrar() {
    const set = new Set(naoLidas.value.map(n => n.id))
    avisos.value = [...naoLidas.value, ...ordenarNovidades(NOVIDADES).filter(n => !set.has(n.id))]
    if (avisos.value.length) open.value = true
  }

  return {
    open,
    avisos,
    lidas: readonly(lidas),
    naoLidas,
    organizador,
    userId,
    carregar,
    marcarLidas,
    abrirNaoLidas,
    mostrar,
  }
}
