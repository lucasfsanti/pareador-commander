/**
 * Sincronização com o histórico online (Supabase), local-first:
 *
 * - o torneio continua sendo salvo no localStorage a cada mudança, com ou sem internet;
 * - com um organizador logado, cada torneio alterado é enviado inteiro para
 *   `save_tournament` alguns segundos depois da última mudança (e de novo
 *   quando a internet volta, se tiver ficado pendente);
 * - ao entrar, torneios deste navegador que foram alterados em outro computador
 *   (e que não têm mudanças locais pendentes) são atualizados a partir do banco.
 *
 * Se o mesmo torneio for alterado em dois computadores ao mesmo tempo, vale o
 * último envio.
 */
import type { Session } from '@supabase/supabase-js'
import { contentHash, toCloudPayload } from '~/domain/cloud'
import { splitCommanders } from '~/domain/commanders'
import type { Tournament } from '~/domain/types'

export type CloudStatus = 'disabled' | 'signed-out' | 'not-organizer' | 'offline' | 'syncing' | 'error' | 'pending' | 'synced'

const session = ref<Session | null>(null)
const isOrganizer = ref(false)
const syncing = ref(false)
const lastError = ref<string>()
const pendingIds = ref<string[]>([])
const online = ref(typeof navigator === 'undefined' ? true : navigator.onLine)
const enabled = ref(false)

let started = false
let flushAgain = false
let flushTimer: ReturnType<typeof setTimeout> | undefined
let pendingTimer: ReturnType<typeof setTimeout> | undefined

const canWrite = computed(() => enabled.value && !!session.value && isOrganizer.value && online.value)

const status = computed<CloudStatus>(() => {
  if (!enabled.value) return 'disabled'
  if (!session.value) return 'signed-out'
  if (!isOrganizer.value) return 'not-organizer'
  if (syncing.value) return 'syncing'
  if (pendingIds.value.length && !online.value) return 'offline'
  if (pendingIds.value.length && lastError.value) return 'error'
  if (pendingIds.value.length) return 'pending'
  return 'synced'
})

function errorMessage(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
  return String(e)
}

function client() {
  const sb = useSupabase()
  if (!sb) throw new Error('Histórico online não configurado.')
  return sb
}

function store() {
  return useTournaments()
}

function dirtyIds(): string[] {
  const state = readSyncState()
  return store().tournaments.value.filter(t => state[t.id]?.hash !== contentHash(t)).map(t => t.id)
}

function updatePending() {
  pendingIds.value = dirtyIds()
}

function schedule(delay = 2500) {
  clearTimeout(flushTimer)
  flushTimer = setTimeout(() => { void flush() }, delay)
}

/** Documento a enviar: o torneio mais o foco das artes ajustado à mão (como no backup). */
function withArtFocus(t: Tournament): Tournament {
  const artFocus = manualFocusFor(t.players.flatMap(p => splitCommanders(p.commander)))
  return Object.keys(artFocus).length ? { ...t, artFocus: { ...t.artFocus, ...artFocus } } : t
}

/** Envia todos os torneios com mudanças ainda não salvas no histórico online. */
async function flush() {
  if (!canWrite.value) return
  if (syncing.value) {
    flushAgain = true
    return
  }
  syncing.value = true
  try {
    for (const id of dirtyIds()) {
      const current = store().tournaments.value.find(t => t.id === id)
      if (!current) continue
      const snapshot = JSON.parse(JSON.stringify(current)) as Tournament
      const hash = contentHash(snapshot)
      const { data, error } = await client().rpc('save_tournament', { payload: toCloudPayload(withArtFocus(snapshot)) })
      if (error) throw error
      writeSyncState(id, { hash, at: String(data) })
    }
    lastError.value = undefined
  }
  catch (e) {
    lastError.value = errorMessage(e)
  }
  finally {
    syncing.value = false
    updatePending()
    if (flushAgain) {
      flushAgain = false
      schedule(0)
    }
  }
}

/** Atualiza a partir do banco os torneios locais que mudaram em outro computador. */
async function pull() {
  const { tournaments } = store()
  const ids = tournaments.value.map(t => t.id)
  if (!ids.length) return
  const { data, error } = await client().from('tournaments').select('id, updated_at').in('id', ids)
  if (error) throw error
  const state = readSyncState()
  for (const row of data ?? []) {
    const local = tournaments.value.find(t => t.id === row.id)
    const synced = state[row.id]
    // Nunca sincronizado daqui, ou com mudanças locais pendentes: vale a cópia local (será enviada).
    if (!local || !synced || synced.hash !== contentHash(local)) continue
    if (Date.parse(row.updated_at) > Date.parse(synced.at)) await download(row.id)
  }
}

async function download(id: string): Promise<Tournament> {
  const { data, error } = await client()
    .from('tournament_docs')
    .select('doc, tournaments(updated_at)')
    .eq('tournament_id', id)
    .single()
  if (error) throw error
  const row = data as unknown as { doc: Tournament; tournaments: { updated_at: string } }
  const saved = store().upsertFromCloud(row.doc)
  writeSyncState(id, { hash: contentHash(saved), at: row.tournaments.updated_at })
  updatePending()
  return saved
}

/** Último usuário confirmado como organizador, para continuar sincronizando quando o app abre sem internet. */
const ROLE_KEY = 'pareador-commander:organizer'

async function refreshRole() {
  const userId = session.value?.user.id
  if (!userId) {
    isOrganizer.value = false
    return
  }
  const { data, error } = await client().rpc('is_organizer')
  if (error) {
    isOrganizer.value = localStorage.getItem(ROLE_KEY) === userId
  }
  else {
    isOrganizer.value = data === true
    if (isOrganizer.value) localStorage.setItem(ROLE_KEY, userId)
    else localStorage.removeItem(ROLE_KEY)
  }
  if (!isOrganizer.value || error) return
  try {
    await pull()
  }
  catch (e) {
    lastError.value = errorMessage(e)
  }
  await flush()
}

/** Liga a sincronização (uma vez, pelo plugin `cloud-sync.client`). */
export function startCloudSync() {
  const sb = useSupabase()
  if (started || !sb) return
  started = true
  enabled.value = true

  sb.auth.onAuthStateChange((event, s) => {
    session.value = s
    // Chamadas ao Supabase dentro deste callback podem travar a autenticação: adia.
    if (event !== 'TOKEN_REFRESHED') setTimeout(() => { void refreshRole() }, 0)
  })

  watch(store().tournaments, () => {
    clearTimeout(pendingTimer)
    pendingTimer = setTimeout(updatePending, 400)
    schedule()
  }, { deep: true, immediate: true })

  window.addEventListener('online', () => {
    online.value = true
    void refreshRole()
  })
  window.addEventListener('offline', () => { online.value = false })
  // Outra aba (ex.: telão) enviou ou baixou um torneio.
  window.addEventListener('storage', (event) => {
    if (event.key === SYNC_STORAGE_KEY) updatePending()
  })
  // Nova tentativa periódica do que ficou pendente (erro de rede, servidor fora do ar...).
  setInterval(() => {
    if (pendingIds.value.length && !syncing.value) void flush()
  }, 60_000)
}

export function useCloudSync() {
  async function signIn(email: string, password: string) {
    const { error } = await client().auth.signInWithPassword({ email, password })
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : error.message)
  }

  async function signOut() {
    await client().auth.signOut()
  }

  /** Baixa um torneio do histórico para este navegador (para continuar ou corrigir). */
  async function openFromCloud(id: string): Promise<Tournament> {
    return download(id)
  }

  /** Exclui o torneio do histórico online e deste navegador. */
  async function deleteFromCloud(id: string) {
    const { error } = await client().rpc('delete_tournament', { tid: id })
    if (error) throw new Error(error.message)
    store().remove(id)
  }

  /** Já foi enviado ao histórico online alguma vez. */
  function isInCloud(id: string): boolean {
    return !!readSyncState()[id]
  }

  return {
    enabled: readonly(enabled),
    session: readonly(session),
    isOrganizer: readonly(isOrganizer),
    status,
    pendingCount: computed(() => pendingIds.value.length),
    isPending: (id: string) => pendingIds.value.includes(id),
    lastError: readonly(lastError),
    syncNow: flush,
    signIn,
    signOut,
    openFromCloud,
    deleteFromCloud,
    isInCloud,
  }
}
