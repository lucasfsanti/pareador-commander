import type { TournamentStatus } from '~/domain/types'

export const STATUS_LABEL: Record<TournamentStatus, string> = {
  registration: 'Inscrições',
  swiss: 'Suíço',
  top: 'Top cut',
  finished: 'Encerrado',
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-')
  return y && m && d ? `${d}/${m}/${y}` : iso
}

export function downloadFile(filename: string, content: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function slugify(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

function csvCell(value: string | number | undefined): string {
  const s = String(value ?? '')
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: (string | number | undefined)[][]): string {
  return '\uFEFF' + rows.map(r => r.map(csvCell).join(';')).join('\n')
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** "2026-12-04" → "04 dezembro 26" (título vazado do cabeçalho, no estilo da Liga). */
export function formatDateTitle(iso: string): string {
  const [y, m, d] = iso.split('-')
  const month = MONTHS[Number(m) - 1]
  return y && month && d ? `${d} ${month} ${y.slice(-2)}` : iso
}
