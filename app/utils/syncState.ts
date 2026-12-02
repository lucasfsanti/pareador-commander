/**
 * O que já foi enviado ao histórico online, por torneio: a impressão digital
 * do conteúdo enviado e o `updated_at` gravado no banco. Fica no localStorage
 * (compartilhado entre as abas) para o app saber o que falta enviar, mesmo
 * depois de fechar o navegador sem internet.
 */
const SYNC_KEY = 'pareador-commander:sync:v1'

export interface SyncEntry {
  hash: string
  at: string
}

export function readSyncState(): Record<string, SyncEntry> {
  if (typeof localStorage === 'undefined') return {}
  try {
    return JSON.parse(localStorage.getItem(SYNC_KEY) ?? '{}') as Record<string, SyncEntry>
  }
  catch {
    return {}
  }
}

export function writeSyncState(id: string, entry: SyncEntry) {
  localStorage.setItem(SYNC_KEY, JSON.stringify({ ...readSyncState(), [id]: entry }))
}

export function forgetSyncState(id: string) {
  if (typeof localStorage === 'undefined') return
  const { [id]: _removed, ...rest } = readSyncState()
  localStorage.setItem(SYNC_KEY, JSON.stringify(rest))
}

export const SYNC_STORAGE_KEY = SYNC_KEY
