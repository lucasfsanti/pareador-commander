/**
 * O que já foi enviado ao histórico online, por torneio, e o que falta
 * (exclusões e backups restaurados). Fica no localStorage, dividido entre as
 * abas, para o app saber o que falta enviar mesmo depois de fechar o navegador
 * sem internet. A parte comum vem de `@countergamehouse/libs/nuvem/syncLedger`;
 * aqui ficam as chaves do pareador (as de sempre, para os dados que já existem).
 */
import { createIdListStore, createSyncStateStore, type SyncEntry } from '@countergamehouse/libs/nuvem/syncLedger'

export type { SyncEntry }

/** Impressão digital do conteúdo enviado e `updated_at` gravado no banco. */
export const syncStateStore = createSyncStateStore('pareador-commander:sync:v1')

/**
 * Torneios restaurados de um backup neste navegador e ainda não enviados. Se
 * o torneio tinha sido excluído do site, o envio o traz de volta (em vez de a
 * sincronização apagar a cópia local).
 */
export const pendingRestoreStore = createIdListStore('pareador-commander:restore:v1')

/**
 * Torneios excluídos aqui cuja exclusão ainda não chegou ao histórico online
 * (sem internet, sem organizador logado ou erro). A sincronização tenta de
 * novo a cada envio, como as mudanças pendentes.
 */
export const pendingDeleteStore = createIdListStore('pareador-commander:delete:v1')

export const readSyncState = (): Record<string, SyncEntry> => syncStateStore.read()
export const writeSyncState = (id: string, entry: SyncEntry) => syncStateStore.write(id, entry)
export const forgetSyncState = (id: string) => syncStateStore.forget(id)
export const SYNC_STORAGE_KEY = syncStateStore.key

export const readPendingRestores = (): string[] => pendingRestoreStore.read()
export const markPendingRestore = (id: string) => pendingRestoreStore.add(id)
export const forgetPendingRestore = (id: string) => pendingRestoreStore.remove(id)

export const readPendingDeletes = (): string[] => pendingDeleteStore.read()
export const markPendingDelete = (id: string) => pendingDeleteStore.add(id)
export const forgetPendingDelete = (id: string) => pendingDeleteStore.remove(id)
export const DELETE_STORAGE_KEY = pendingDeleteStore.key
