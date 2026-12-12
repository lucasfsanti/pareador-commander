/**
 * Avisos ao vivo de mudanças num torneio (Supabase Realtime, Broadcast; ver
 * `domain/liveSync.ts`). Um canal por torneio, dividido entre quem ouve: o app
 * do organizador e a página do evento podem ouvir o mesmo torneio na mesma aba.
 */
import type { RealtimeChannel } from '@supabase/supabase-js'
import { LIVE_EVENT, liveTable, liveTopic, type LiveTable } from '~/domain/liveSync'

type Listener = (table: LiveTable) => void

interface Entry {
  channel: RealtimeChannel
  listeners: Set<Listener>
}

const entries = new Map<string, Entry>()
/** Torneios cujo canal está ligado agora. */
const subscribed = ref<Record<string, boolean>>({})

function setSubscribed(id: string, value: boolean) {
  if (!!subscribed.value[id] === value) return
  subscribed.value = { ...subscribed.value, [id]: value }
}

/**
 * Ouve os avisos de um torneio. Retorna a função que para de ouvir. Sem o
 * Supabase configurado, não faz nada (a busca periódica segue sozinha).
 */
export function listenTournament(id: string, listener: Listener): () => void {
  const sb = useSupabase()
  if (!sb) return () => {}
  let entry = entries.get(id)
  if (!entry) {
    const channel = sb.channel(liveTopic(id), { config: { private: false } })
    const listeners = new Set<Listener>()
    channel.on('broadcast', { event: LIVE_EVENT }, ({ payload }) => {
      const table = liveTable(payload)
      if (table) for (const l of [...listeners]) l(table)
    })
    // O cliente reconecta sozinho quando a internet volta; o estado acompanha.
    channel.subscribe((status) => {
      if (entries.get(id)?.channel === channel) setSubscribed(id, status === 'SUBSCRIBED')
    })
    entry = { channel, listeners }
    entries.set(id, entry)
  }
  entry.listeners.add(listener)
  const current = entry
  return () => {
    current.listeners.delete(listener)
    if (current.listeners.size || entries.get(id) !== current) return
    entries.delete(id)
    setSubscribed(id, false)
    void sb.removeChannel(current.channel)
  }
}

/** O canal do torneio está ligado (os avisos estão chegando). */
export function isLive(id: string): boolean {
  return !!subscribed.value[id]
}
