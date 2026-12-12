/**
 * Avisos de novidades para os organizadores.
 *
 * Cada aviso entra aqui junto da mudança que ele anuncia, com os itens que o
 * Lucas escolheu. A janela abre sozinha para o organizador na primeira visita
 * depois de publicado um aviso novo; publicar sem aviso novo não abre nada.
 */

export interface ItemNovidade {
  /** Começo do item, em destaque. */
  titulo: string
  /** O resto da frase. */
  texto: string
}

export interface Novidade {
  /** Identificador que dá a ordem: `AAAA-MM-DD`, com sufixo (`-b`) para um segundo aviso no mesmo dia. */
  id: string
  /** Título da janela. */
  titulo: string
  itens: ItemNovidade[]
}

/** Avisos publicados, do mais recente para o mais antigo. */
export const NOVIDADES: Novidade[] = [
  {
    id: '2026-12-12',
    titulo: 'Novidades do Pareador',
    itens: [
      { titulo: 'Jogadores lançam o resultado da mesa', texto: 'pela página do evento. O resultado vale na hora; você só decide as mesas contestadas, e o que você lança é a palavra final.' },
      { titulo: 'Telão com a classificação final', texto: 'quando o torneio acaba.' },
      { titulo: 'Exportar para a Liga:', texto: 'copia o resultado para colar no site da Liga da loja.' },
      { titulo: 'Link do deck na inscrição', texto: 'e importação da lista pelo link do Moxfield ou do Archidekt.' },
      { titulo: 'Listas conferidas no Scryfall:', texto: 'nomes em português ou inglês, mais formatos de exportação aceitos e a linha com problema marcada no campo.' },
    ],
  },
]

/** Quantos avisos a janela mostra de uma vez (quem ficou muito tempo sem abrir vê só os mais recentes). */
export const MAX_NOVIDADES = 3

/**
 * Avisos que a janela deve abrir sozinha, do mais recente para o mais antigo.
 * `ultimoVisto` é o id do aviso mais recente que este navegador já mostrou;
 * sem ele (primeira visita), só o aviso mais recente.
 */
export function novidadesNaoVistas(lista: readonly Novidade[], ultimoVisto: string | null | undefined, max = MAX_NOVIDADES): Novidade[] {
  const ordenada = [...lista].sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
  if (!ultimoVisto) return ordenada.slice(0, 1)
  return ordenada.filter(n => n.id > ultimoVisto).slice(0, max)
}

/** O id a guardar depois de mostrar a janela: o do aviso mais recente. */
export function ultimaNovidade(lista: readonly Novidade[]): string | undefined {
  return lista.reduce<string | undefined>((max, n) => (!max || n.id > max ? n.id : max), undefined)
}
