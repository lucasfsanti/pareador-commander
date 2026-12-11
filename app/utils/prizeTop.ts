/**
 * Premiados de torneios sem top cut (quantos jogadores premiam), lembrados por
 * torneio neste navegador. Definidos na imagem de resultado; o telão usa o mesmo
 * número para a linha "Top N" da classificação final.
 */
const PRIZE_KEY = 'pareador-commander:premiados:v1'

function readPrizes(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(PRIZE_KEY) ?? '{}') as Record<string, number> }
  catch { return {} }
}

export function readPrizeTop(tournamentId: string): number {
  return readPrizes()[tournamentId] ?? 0
}

export function writePrizeTop(tournamentId: string, n: number) {
  const all = Object.fromEntries(Object.entries(readPrizes()).filter(([k]) => k !== tournamentId))
  if (n) all[tournamentId] = n
  try { localStorage.setItem(PRIZE_KEY, JSON.stringify(all)) }
  catch { /* sem espaço: vale só nesta visita */ }
}
