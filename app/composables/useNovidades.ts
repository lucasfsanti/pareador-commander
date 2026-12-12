import { MAX_NOVIDADES, NOVIDADES, type Novidade } from '~/domain/novidades'

/** Estado da janela de novidades (aberta sozinha pelo `NovidadesModal` ou pelo link do rodapé). */
export function useNovidades() {
  const open = useState('novidades:aberta', () => false)
  const avisos = useState<Novidade[]>('novidades:avisos', () => [])
  /** Reabre a janela com os avisos mais recentes. */
  function mostrar() {
    avisos.value = NOVIDADES.slice(0, MAX_NOVIDADES)
    if (avisos.value.length) open.value = true
  }
  return { open, avisos, mostrar }
}
