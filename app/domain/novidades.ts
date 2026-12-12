/**
 * Avisos de novidades para os organizadores.
 *
 * Cada aviso entra aqui junto da mudança que ele anuncia, com os itens que o
 * Lucas escolheu. A janela abre sozinha para o organizador sempre que o site é
 * aberto e há avisos que ele ainda não marcou como lidos (os novos junto dos
 * antigos não lidos). Cada organizador marca os seus: o que um leu continua
 * aparecendo para os outros. Publicar sem aviso novo não abre nada.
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

/** Do mais recente para o mais antigo (pelo id). */
export function ordenarNovidades(lista: readonly Novidade[]): Novidade[] {
  return [...lista].sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
}

/** Avisos que a janela deve abrir sozinha: os que ainda não foram marcados como lidos, do mais recente para o mais antigo. */
export function novidadesNaoLidas(lista: readonly Novidade[], lidas: Iterable<string>): Novidade[] {
  const set = new Set(lidas)
  return ordenarNovidades(lista).filter(n => !set.has(n.id))
}

/**
 * Junta os avisos lidos guardados neste navegador com os da conta no banco e
 * diz quais ainda precisam subir (marcados aqui sem internet ou antes da tabela
 * existir).
 */
export function juntarLidas(local: Iterable<string>, remoto: Iterable<string>): { lidas: string[], aEnviar: string[] } {
  const r = new Set(remoto)
  const lidas = [...new Set([...r, ...local])].sort()
  return { lidas, aEnviar: lidas.filter(id => !r.has(id)) }
}

/** Lê a lista de avisos lidos guardada no navegador, ignorando o que não for uma lista de textos. */
export function lerLidas(raw: string | null): string[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]')
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
  }
  catch {
    return []
  }
}
