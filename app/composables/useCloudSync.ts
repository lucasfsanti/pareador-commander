/**
 * Sincronização com o histórico online (Supabase), local-first:
 *
 * - o torneio continua sendo salvo no localStorage a cada mudança, com ou sem internet;
 * - com um organizador logado, cada torneio alterado é enviado inteiro para
 *   `save_tournament` 1 s depois da última mudança (na hora, quando a mudança
 *   veio dos jogadores; e de novo quando a internet volta, se tiver ficado pendente);
 * - torneios deste navegador que foram alterados em outro computador (e que
 *   não têm mudanças locais pendentes) são atualizados a partir do banco.
 *
 * - inscrições que os jogadores fazem pela página pública do evento são
 *   baixadas e aplicadas ao torneio local (`applyRegistrations`).
 *
 * - o banco avisa ao vivo quando um torneio, uma inscrição ou um lançamento
 *   muda (`useLiveUpdates`, `domain/liveSync.ts`) e o app busca na hora. A
 *   busca periódica fica como rede de segurança: a cada 10 s sem o aviso ao
 *   vivo, a cada 60 s com ele.
 *
 * - resultados que os jogadores lançam pela página do evento (`result_reports`)
 *   são baixados no mesmo ritmo e, sem contestação, valem sozinhos: entram no
 *   torneio local como `resultBy: 'players'` (`applyPlayerReports`). Mesas
 *   contestadas ficam sem resultado, à espera do organizador
 *   (`domain/resultReports.ts`).
 *
 * - excluir um torneio é uma ação só: some daqui na hora e a exclusão vai
 *   para o histórico online como os envios (sem internet, fica pendente e
 *   vai depois); excluído em outro computador, some daqui sem aviso. Um
 *   backup restaurado traz o torneio de volta.
 *
 * Também guarda a sessão e o cadastro (perfil) de quem está logado — organizador ou jogador.
 *
 * Se o mesmo torneio for alterado em dois computadores ao mesmo tempo, vale o
 * último envio.
 *
 * A fila de envio e o login vêm de `@countergamehouse/libs/nuvem` (comuns aos
 * apps); aqui fica o que é do pareador: o que se envia, as inscrições, os
 * lançamentos dos jogadores, a exclusão e a busca ao vivo.
 */
import { createAccount, type Profile } from '@countergamehouse/libs/nuvem/account'
import { cloudStatus, type CloudStatus } from '@countergamehouse/libs/nuvem/cloudStatus'
import { createSyncQueue, GONE } from '@countergamehouse/libs/nuvem/syncQueue'
import { contentHash, toCloudPayload } from '~/domain/cloud'
import { splitCommanders } from '~/domain/commanders'
import { applyRegistrations, type OnlineRegistration } from '~/domain/registrations'
import { coalesce, pollDue, type LiveTable } from '~/domain/liveSync'
import { applyPlayerReports, describeResult, pendingTables, type ResultReport } from '~/domain/resultReports'
import type { Tournament } from '~/domain/types'

export type { CloudStatus, Profile }

/** Resultados lançados pelos jogadores, por torneio (só os dos torneios em andamento deste navegador). */
const resultReports = ref<Record<string, ResultReport[]>>({})
/** Lançamentos já vistos (para avisar só os novos). */
const seenReports = new Set<string>()

let started = false

/** Erro do banco ao salvar um torneio excluído do site (migração `torneios_excluidos`). */
const TOURNAMENT_DELETED = 'PC410'

function client() {
  const sb = useSupabase()
  if (!sb) throw new Error('Histórico online não configurado.')
  return sb
}

function store() {
  return useTournaments()
}

/** Login, cadastro e papel de organizador (o último confirmado vale sem internet). */
const account = createAccount({
  client: () => useSupabase(),
  roleKey: 'pareador-commander:organizer',
  redirectTo: () => `${window.location.origin}${useRuntimeConfig().app.baseURL}conta`,
  onOrganizer: syncAsOrganizer,
})

const canWrite = computed(() => account.enabled.value && !!account.session.value && account.isOrganizer.value && account.online.value)

/** Fila de envio: cada torneio alterado vai inteiro para `save_tournament`. */
const queue = createSyncQueue<Tournament>({
  items: () => store().tournaments.value,
  id: t => t.id,
  hash: t => contentHash(t),
  state: syncStateStore,
  deletes: pendingDeleteStore,
  canWrite: () => canWrite.value,
  async push(snapshot) {
    const id = snapshot.id
    const restoring = pendingRestoreStore.has(id)
    // Backup restaurado: se o torneio tinha sido excluído do site, volta. Se a
    // exclusão não puder ser desfeita agora, o envio abaixo falha e fica pendente.
    if (restoring) await client().from('deleted_tournaments').delete().eq('id', id)
    const { data, error } = await client().rpc('save_tournament', { payload: toCloudPayload(withArtFocus(snapshot)) })
    if (error?.code === TOURNAMENT_DELETED && !restoring) return GONE
    if (error) throw error
    if (restoring) forgetPendingRestore(id)
    return String(data)
  },
  // `delete_tournament` é idempotente: repetir não tem problema.
  async pushDelete(id) {
    const { error } = await client().rpc('delete_tournament', { tid: id })
    if (error) throw error
  },
  onGone: id => dropDeleted(id),
})

const status = computed<CloudStatus>(() => cloudStatus({
  enabled: account.enabled.value,
  signedIn: !!account.session.value,
  canWrite: account.isOrganizer.value,
  syncing: queue.syncing.value,
  online: account.online.value,
  pending: queue.pendingCount.value,
  error: queue.lastError.value,
}))

/** Documento a enviar: o torneio mais o foco das artes ajustado à mão (como no backup). */
function withArtFocus(t: Tournament): Tournament {
  const artFocus = manualFocusFor(t.players.flatMap(p => splitCommanders(p.commander)))
  return Object.keys(artFocus).length ? { ...t, artFocus: { ...t.artFocus, ...artFocus } } : t
}

/** Tira daqui, sem aviso, um torneio excluído em outro computador. */
function dropDeleted(id: string) {
  store().remove(id)
}

/** Tira daqui os torneios excluídos em outro computador. */
async function pruneDeleted() {
  const restoring = readPendingRestores()
  const ids = store().tournaments.value.map(t => t.id).filter(id => !restoring.includes(id))
  if (!ids.length) return
  const { data, error } = await client().from('deleted_tournaments').select('id').in('id', ids)
  if (error) throw error
  for (const row of data ?? []) dropDeleted(row.id)
}

/** Um torneio encerrado que não muda há este tempo não precisa ficar guardado neste navegador. */
const CACHED_COPY_MAX_AGE_MS = 24 * 60 * 60 * 1000

/**
 * Tira deste navegador as cópias de torneios encerrados que já estão no site,
 * sem mudanças a enviar e sem alteração há mais de um dia (ex.: abertos só
 * para consultar). Continuam em Eventos: abrir de novo baixa outra vez.
 * O torneio aberto nesta janela fica.
 */
function pruneCachedCopies() {
  const state = readSyncState()
  const restoring = readPendingRestores()
  const path = window.location.pathname
  for (const t of [...store().tournaments.value]) {
    const synced = state[t.id]
    if (t.status !== 'finished' || !synced || restoring.includes(t.id) || path.includes(`/torneio/${t.id}`)) continue
    if (synced.hash !== contentHash(t)) continue
    // Data ilegível (NaN): na dúvida, fica.
    if (!(Date.now() - Date.parse(synced.at) >= CACHED_COPY_MAX_AGE_MS)) continue
    store().remove(t.id)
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
  queue.updatePending()
  return saved
}

/** Baixa as inscrições online dos torneios abertos deste navegador e aplica ao torneio local. */
async function pullRegistrations() {
  if (!canWrite.value) return
  const { tournaments } = store()
  const state = readSyncState()
  const open = tournaments.value.filter(t => (t.status === 'registration' || t.status === 'swiss') && state[t.id])
  if (!open.length) return
  const { data, error } = await client()
    .from('registrations')
    .select('tournament_id, player_id, commander, decklist, deck_url, updated_at, players(name, player_contacts(email))')
    .in('tournament_id', open.map(t => t.id))
  if (error) return
  type Row = {
    tournament_id: string
    player_id: string
    commander: string | null
    decklist: string | null
    deck_url: string | null
    updated_at: string
    players: { name: string; player_contacts: { email: string | null } | { email: string | null }[] | null } | null
  }
  const rows = (data ?? []) as unknown as Row[]
  for (const t of open) {
    const regs: OnlineRegistration[] = rows.filter(r => r.tournament_id === t.id).map((r) => {
      const contacts = r.players?.player_contacts
      const email = (Array.isArray(contacts) ? contacts[0] : contacts)?.email ?? undefined
      return {
        playerId: r.player_id,
        name: r.players?.name ?? 'Jogador',
        email,
        commander: r.commander ?? undefined,
        decklist: r.decklist ?? undefined,
        deckUrl: r.deck_url ?? undefined,
        updatedAt: r.updated_at,
      }
    })
    // Aplica numa cópia e só troca se algo mudou, para não disparar envios à toa.
    const copy = JSON.parse(JSON.stringify(t)) as Tournament
    const changes = applyRegistrations(copy, regs)
    if (!changes.added.length && !changes.updated.length && !changes.removed.length) continue
    queue.markUrgent()
    Object.assign(t, copy)
    for (const p of changes.added) notify?.(`Inscrição online: ${p.name}`, t.settings.name)
    for (const p of changes.removed) notify?.(`Inscrição cancelada: ${p.name}`, t.settings.name)
  }
}

/** Torneios deste navegador em andamento e já no site: os jogadores podem lançar resultados neles. */
function liveInCloud(): Tournament[] {
  const state = readSyncState()
  return store().tournaments.value.filter(t => (t.status === 'swiss' || t.status === 'top') && state[t.id])
}

/** Baixa os resultados lançados pelos jogadores nos torneios em andamento deste navegador. */
async function pullResultReports() {
  if (!canWrite.value) return
  const live = liveInCloud()
  if (!live.length) {
    resultReports.value = {}
    return
  }
  const { data, error } = await client()
    .from('result_reports')
    .select('tournament_id, round_number, table_number, entry_id, result, updated_at')
    .in('tournament_id', live.map(t => t.id))
  // Sem a migração `resultados_dos_jogadores` a consulta falha: segue sem os lançamentos.
  if (error) return
  type Row = { tournament_id: string; round_number: number; table_number: number; entry_id: string; result: ResultReport['result']; updated_at: string }
  const byTournament: Record<string, ResultReport[]> = {}
  for (const row of (data ?? []) as Row[]) {
    (byTournament[row.tournament_id] ??= []).push({
      round: row.round_number,
      table: row.table_number,
      entryId: row.entry_id,
      result: row.result,
      updatedAt: row.updated_at,
    })
  }
  const firstLoad = seenReports.size === 0
  for (const t of live) {
    const reports = byTournament[t.id] ?? []
    // Sem contestação, vale sozinho: aplica numa cópia e só troca se algo mudou.
    const copy = JSON.parse(JSON.stringify(t)) as Tournament
    const changes = applyPlayerReports(copy, reports)
    if (changes.applied.length || changes.contested.length || changes.withdrawn.length) {
      queue.markUrgent()
      Object.assign(t, copy)
    }
    const round = t.rounds.at(-1)
    for (const table of changes.applied) {
      const result = round?.pods.find(p => p.table === table)?.result
      notify?.(`Mesa ${table}: resultado lançado pelos jogadores`, `${t.settings.name}${result ? ` · ${describeResult(t, result)}` : ''}`, 'ic:round-emoji-events')
    }
    // Contestações (versões diferentes): avisa as novas.
    const pending = new Set(pendingTables(t, reports))
    const fresh = reports.filter(r => !seenReports.has(`${t.id}|${r.round}|${r.entryId}|${r.updatedAt}`) && pending.has(r.table))
    for (const r of reports) seenReports.add(`${t.id}|${r.round}|${r.entryId}|${r.updatedAt}`)
    if (firstLoad && !changes.contested.length) continue
    for (const table of new Set([...changes.contested, ...(firstLoad ? [] : fresh.map(r => r.table))])) {
      notify?.(`Mesa ${table}: resultado contestado`, `${t.settings.name} · decida na aba Rodada`, 'ic:round-warning-amber')
    }
  }
  resultReports.value = byTournament
}

let notify: ((title: string, description?: string, icon?: string) => void) | undefined

/** Organizador confirmado (com internet): traz o que mudou fora daqui e envia o que está pendente. */
async function syncAsOrganizer() {
  // Sem a migração `torneios_excluidos` a consulta falha: a sincronização segue normal.
  await pruneDeleted().catch(() => {})
  try {
    await pull()
  }
  catch (e) {
    queue.setError(e)
  }
  await queue.flush()
  pruneCachedCopies()
  await pullRegistrations()
  await pullResultReports()
}

/** Liga a sincronização (uma vez, pelo plugin `cloud-sync.client`). */
export function startCloudSync() {
  if (started || !useSupabase()) return
  started = true
  const toast = useToast()
  notify = (title, description, icon = 'ic:round-how-to-reg') => toast.add({ title, description, color: 'info', icon })
  account.start()
  queue.start()
  startLiveSync()
}

/** Busca o que os jogadores e outros computadores mudaram: torneios, inscrições e lançamentos. */
async function pullFromOthers(tables: Iterable<LiveTable> = ['tournaments', 'registrations', 'result_reports']) {
  if (!canWrite.value) return
  const wanted = new Set(tables)
  if (wanted.has('tournaments')) {
    await pruneDeleted().catch(() => {})
    await pull().catch(() => {})
  }
  if (wanted.has('registrations')) await pullRegistrations()
  if (wanted.has('result_reports')) await pullResultReports()
}

/** Torneios deste navegador que o organizador acompanha ao vivo: no site e ainda não encerrados. */
function watchedIds(): string[] {
  if (!canWrite.value) return []
  // O estado de sincronização fica no localStorage (não reativo); as pendências mudam junto com ele.
  void queue.pendingIds.value
  const state = readSyncState()
  return store().tournaments.value.filter(t => t.status !== 'finished' && state[t.id]).map(t => t.id)
}

/**
 * Avisos ao vivo dos torneios abertos neste navegador e, como rede de
 * segurança, a busca periódica (mais espaçada com o aviso ao vivo ligado).
 */
function startLiveSync() {
  let lastPoll = Date.now()
  let running: Promise<void> | undefined
  let again = new Set<LiveTable>()
  const run = (tables: Iterable<LiveTable>) => {
    // Uma busca de cada vez: o que chegar no meio entra na próxima.
    if (running) {
      for (const t of tables) again.add(t)
      return
    }
    running = pullFromOthers(tables).finally(() => {
      running = undefined
      if (!again.size) return
      const next = again
      again = new Set()
      run(next)
    })
  }
  const burst = coalesce(run)
  const stops = new Map<string, () => void>()
  const ids = computed(() => watchedIds().sort().join(','))
  watch(ids, (value) => {
    const wanted = new Set(value ? value.split(',') : [])
    for (const [id, stop] of stops) {
      if (wanted.has(id)) continue
      stop()
      stops.delete(id)
    }
    for (const id of wanted) {
      if (!stops.has(id)) stops.set(id, listenTournament(id, table => burst.push(table)))
    }
  }, { immediate: true })
  setInterval(() => {
    if (document.visibilityState !== 'visible' || !canWrite.value) return
    const live = stops.size > 0 && [...stops.keys()].every(isLive)
    if (!pollDue(lastPoll, Date.now(), live)) return
    lastPoll = Date.now()
    run(['tournaments', 'registrations', 'result_reports'])
  }, 2_000)
  // Voltando para a aba (ou o celular saindo do descanso), busca na hora.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !canWrite.value) return
    lastPoll = Date.now()
    run(['tournaments', 'registrations', 'result_reports'])
  })
}

export function useCloudSync() {
  /** Apaga a inscrição online de um jogador (organizador removendo alguém do torneio). */
  async function removeRegistration(tournamentId: string, playerId: string) {
    const { error } = await client().from('registrations').delete().eq('tournament_id', tournamentId).eq('player_id', playerId)
    if (error) throw new Error(`Não foi possível cancelar a inscrição online: ${error.message}`)
  }

  /**
   * Apaga os lançamentos dos jogadores numa rodada (ao desfazer o pareamento,
   * para não reaparecerem num pareamento novo). Sem internet, fica como está:
   * lançamentos que não batem com as mesas novas são ignorados.
   */
  async function clearRoundReports(tournamentId: string, round: number) {
    const list = resultReports.value[tournamentId]
    if (list) resultReports.value = { ...resultReports.value, [tournamentId]: list.filter(r => r.round !== round) }
    if (!canWrite.value) return
    await client().from('result_reports').delete().eq('tournament_id', tournamentId).eq('round_number', round)
  }

  /** Endereço da página pública do evento (inscrição e acompanhamento). */
  function publicUrl(id: string) {
    return `${window.location.origin}${useRuntimeConfig().app.baseURL}eventos/${id}`
  }

  /** Baixa um torneio do histórico para este navegador (para continuar ou corrigir). */
  async function openFromCloud(id: string): Promise<Tournament> {
    return download(id)
  }

  /**
   * Exclui o torneio: some daqui na hora e, se ele está no histórico online
   * (ou `online`: a exclusão parte da página pública), some de lá também. Se
   * isso não der agora (sem internet, sem organizador logado, erro), a
   * exclusão fica pendente, vai sozinha depois e só então o usuário é avisado.
   */
  async function deleteTournament(id: string, options: { online?: boolean } = {}) {
    const toast = useToast()
    const online = account.enabled.value && (options.online || queue.isInCloud(id))
    store().remove(id)
    if (!online) return
    if (await queue.remove(id)) return
    toast.add({
      title: 'Não foi possível salvar a exclusão agora',
      description: `${queue.lastError.value ? `${queue.lastError.value}. ` : ''}Ela será sincronizada automaticamente assim que possível.`,
      color: 'warning',
      icon: 'ic:round-cloud-off',
      duration: 10000,
    })
  }

  return {
    enabled: account.enabled,
    ready: account.ready,
    session: account.session,
    profile: account.profile,
    isOrganizer: account.isOrganizer,
    status,
    pendingCount: queue.pendingCount,
    isPending: queue.isPending,
    /** Excluído aqui, mas a exclusão ainda não chegou ao histórico online (some das listas mesmo assim). */
    isDeleting: queue.isDeleting,
    lastError: queue.lastError,
    syncNow: queue.flush,
    saveNow: queue.saveNow,
    signIn: account.signIn,
    signUp: account.signUp,
    signOut: account.signOut,
    changePassword: account.changePassword,
    updateProfile: account.updateProfile,
    removeRegistration,
    /** Resultados lançados pelos jogadores neste torneio (sem contestação, já aplicados ao torneio). */
    reportsFor: (id: string) => resultReports.value[id] ?? [],
    clearRoundReports,
    publicUrl,
    whenReady: account.whenReady,
    openFromCloud,
    deleteTournament,
    isInCloud: queue.isInCloud,
  }
}
