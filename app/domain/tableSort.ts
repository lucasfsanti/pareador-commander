/**
 * Ordenação das tabelas de estatísticas pelo cabeçalho (sem Vue, para testar).
 *
 * Cada coluna diz como tirar o valor de uma linha. O primeiro clique numa coluna
 * ordena no sentido mais útil dela (números do maior para o menor, nomes de A a Z)
 * e o clique seguinte inverte. Linhas sem valor (ex.: "—" no aproveitamento de
 * quem não jogou) ficam sempre no fim, nos dois sentidos.
 */

export type SortDir = 'asc' | 'desc'

export interface SortState<K extends string = string> {
  key: K
  dir: SortDir
}

/** Valor de uma célula para ordenar. `null`/`undefined` = sem valor. */
export type SortValue = number | string | null | undefined

export interface SortColumn<T> {
  /**
   * Valor da linha nesta coluna. Uma lista desempata pelo valor seguinte, no
   * mesmo sentido (ex.: aproveitamento e depois mesas jogadas).
   */
  value: (row: T) => SortValue | SortValue[]
  /** Sentido do primeiro clique. Padrão: `desc` (números). Use `asc` em nomes. */
  firstDir?: SortDir
  /**
   * Desempates em sentido fixo, que não mudam quando o clique inverte a coluna
   * (ex.: mais mesas primeiro tanto no maior quanto no menor aproveitamento).
   */
  then?: { value: (row: T) => SortValue; dir: SortDir }[]
}

export type SortColumns<T, K extends string> = Record<K, SortColumn<T>>

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })

const isEmpty = (v: SortValue) => v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v))

function compareValues(a: SortValue, b: SortValue): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return collator.compare(String(a), String(b))
}

/** Compara duas células no sentido `sign`; sem valor vai para o fim, nos dois sentidos. */
function compareCells(a: SortValue, b: SortValue, sign: number): number {
  const ea = isEmpty(a)
  const eb = isEmpty(b)
  if (ea && eb) return 0
  if (ea) return 1
  if (eb) return -1
  return compareValues(a, b) * sign
}

/** Próximo estado ao clicar no cabeçalho `key`. */
export function nextSort<K extends string>(current: SortState<K>, key: K, firstDir: SortDir = 'desc'): SortState<K> {
  if (current.key !== key) return { key, dir: firstDir }
  return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
}

/**
 * Cópia ordenada de `rows`. `tiebreak` decide os empates de vez (normalmente o
 * nome, de A a Z, qualquer que seja o sentido); sem ele, os empatados mantêm a
 * ordem original.
 */
export function sortRows<T, K extends string>(
  rows: readonly T[],
  columns: SortColumns<T, K>,
  sort: SortState<K>,
  tiebreak?: (a: T, b: T) => number,
): T[] {
  const column = columns[sort.key]
  if (!column) return [...rows]
  const sign = sort.dir === 'asc' ? 1 : -1
  const then = column.then ?? []
  const keyed = rows.map((row, index) => {
    const v = column.value(row)
    return { row, index, values: Array.isArray(v) ? v : [v], fixed: then.map(t => t.value(row)) }
  })
  keyed.sort((a, b) => {
    const n = Math.max(a.values.length, b.values.length)
    for (let i = 0; i < n; i++) {
      const c = compareCells(a.values[i], b.values[i], sign)
      if (c !== 0) return c
    }
    for (let i = 0; i < then.length; i++) {
      const c = compareCells(a.fixed[i], b.fixed[i], then[i]!.dir === 'asc' ? 1 : -1)
      if (c !== 0) return c
    }
    return (tiebreak ? tiebreak(a.row, b.row) : 0) || a.index - b.index
  })
  return keyed.map(k => k.row)
}

/** Compara textos como as tabelas mostram (sem diferenciar maiúsculas e acentos). */
export function compareText(a: string, b: string): number {
  return collator.compare(a, b)
}

/** Aproveitamento (vitórias / mesas), ou `null` para quem não jogou. */
export function winRate(wins: number, matches: number): number | null {
  return matches ? wins / matches : null
}
