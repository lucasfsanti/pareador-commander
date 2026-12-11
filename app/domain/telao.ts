/** Regras de layout do telão. */

/** Até quantos jogadores o telão mostra a classificação final numa coluna só (com o campeão em destaque ao lado). */
export const TV_SINGLE_COLUMN_MAX = 10

/** Colunas da classificação final no telão: uma com poucos jogadores, duas acima disso. */
export function tvColumns(players: number): 1 | 2 {
  return players > TV_SINGLE_COLUMN_MAX ? 2 : 1
}
