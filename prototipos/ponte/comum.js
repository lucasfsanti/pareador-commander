// Peças comuns do protótipo (no app real: counter-libs, módulo telao).
export const STORAGE_KEY = 'prototipo:torneios'
export const CANAL = 'prototipo:telao'
/** Endereços que podem abrir a ponte. No app real, uma lista fixa no counter-libs. */
export const TELAO_PERMITIDOS = [/^https?:\/\/telao\.countergamehouse\.com\.br(:\d+)?$/, /^http:\/\/localhost(:\d+)?$/]

export function lerTorneios() {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
}
export function salvarTorneios(lista) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(lista))
}
/** O "pareador" aplica um comando com as regras dele (aqui, regras de brinquedo). */
export function aplicarComando(lista, cmd) {
  const t = lista.find(x => x.id === cmd.eventId)
  if (!t) return { ok: false, message: 'Torneio não encontrado' }
  if (cmd.type === 'timer' && cmd.action === 'toggle') t.timer.running = !t.timer.running
  else if (cmd.type === 'result') {
    if (!t.mesas.includes(cmd.matchId)) return { ok: false, message: 'Mesa não existe nesta rodada' }
    t.resultados[cmd.matchId] = cmd.value
  }
  else if (cmd.type === 'action' && cmd.id === 'pair-next') {
    if (Object.keys(t.resultados).length < t.mesas.length) return { ok: false, message: `Faltam ${t.mesas.length - Object.keys(t.resultados).length} resultados` }
    t.rodada++; t.resultados = {}
  }
  else return { ok: false, message: 'Comando desconhecido' }
  t.atualizado = Date.now()
  return { ok: true }
}
/** Torneio → feed (no app real: app/domain/telaoFeed.ts de cada pareador). */
export function paraFeed(t, origem) {
  return { v: 1, source: { app: origem }, event: { id: t.id, name: t.nome }, stage: { label: `Rodada ${t.rodada}` }, timer: t.timer, resultados: t.resultados, updatedAt: t.atualizado }
}
