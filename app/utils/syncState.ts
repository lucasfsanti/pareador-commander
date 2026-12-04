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

/**
 * Torneios restaurados de um backup neste navegador e ainda não enviados. Se
 * o torneio tinha sido excluído do site, o envio o traz de volta (em vez de a
 * sincronização apagar a cópia local).
 */
const RESTORE_KEY = 'pareador-commander:restore:v1'

export function readPendingRestores(): string[] {
  if (typeof localStorage === 'undefined') return []
  try {
    return JSON.parse(localStorage.getItem(RESTORE_KEY) ?? '[]') as string[]
  }
  catch {
    return []
  }
}

export function markPendingRestore(id: string) {
  const ids = readPendingRestores()
  if (!ids.includes(id)) localStorage.setItem(RESTORE_KEY, JSON.stringify([...ids, id]))
}

export function forgetPendingRestore(id: string) {
  if (typeof localStorage === 'undefined') return
  const ids = readPendingRestores()
  if (ids.includes(id)) localStorage.setItem(RESTORE_KEY, JSON.stringify(ids.filter(x => x !== id)))
}

/**
 * Torneios excluídos aqui cuja exclusão ainda não chegou ao histórico online
 * (sem internet, sem organizador logado ou erro). A sincronização tenta de
 * novo a cada envio, como as mudanças pendentes.
 */
const DELETE_KEY = 'pareador-commander:delete:v1'

export function readPendingDeletes(): string[] {
  if (typeof localStorage === 'undefined') return []
  try {
    return JSON.parse(localStorage.getItem(DELETE_KEY) ?? '[]') as string[]
  }
  catch {
    return []
  }
}

export function markPendingDelete(id: string) {
  const ids = readPendingDeletes()
  if (!ids.includes(id)) localStorage.setItem(DELETE_KEY, JSON.stringify([...ids, id]))
}

export const DELETE_STORAGE_KEY = DELETE_KEY

export function forgetPendingDelete(id: string) {
  if (typeof localStorage === 'undefined') return
  const ids = readPendingDeletes()
  if (ids.includes(id)) localStorage.setItem(DELETE_KEY, JSON.stringify(ids.filter(x => x !== id)))
}
