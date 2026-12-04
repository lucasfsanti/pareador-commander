import { computed, ref, watch } from 'vue'
import { normalizeSettings } from '~/domain/settings'
import { createTournament } from '~/domain/tournament'
import type { Tournament, TournamentSettings } from '~/domain/types'

const STORAGE_KEY = 'pareador-commander:tournaments:v1'
/** Chave usada quando o projeto se chamava "Counter cEDH". */
const LEGACY_STORAGE_KEY = 'counter-cedh:tournaments:v1'

/** Garante que torneios salvos por versões anteriores tenham todos os campos atuais. */
function migrate(t: Tournament): Tournament {
  return { ...t, settings: normalizeSettings(t.settings) }
}

function load(): Tournament[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Tournament[]).map(migrate) : []
  }
  catch {
    return []
  }
}

const tournaments = ref<Tournament[]>(load())
let saving = false

if (typeof window !== 'undefined') {
  watch(tournaments, (value) => {
    saving = true
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    saving = false
  }, { deep: true })

  // Mantém várias abas/janelas (ex.: telão no projetor) com os mesmos dados.
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY || saving || !event.newValue) return
    tournaments.value = (JSON.parse(event.newValue) as Tournament[]).map(migrate)
  })
}

export function useTournaments() {
  function create(settings: Partial<TournamentSettings>): Tournament {
    const t = createTournament(settings)
    tournaments.value.unshift(t)
    return tournaments.value[0]!
  }

  /** Remove o torneio do localStorage. Para excluir de vez (também online), use `useCloudSync().deleteTournament`. */
  function remove(id: string) {
    tournaments.value = tournaments.value.filter(t => t.id !== id)
    forgetSyncState(id)
    forgetPendingRestore(id)
  }

  /** Restaura um backup; se o torneio tinha sido excluído do site, o próximo envio o traz de volta. */
  function importBackup(json: string): Tournament {
    const data = JSON.parse(json) as Tournament
    if (!data?.id || !Array.isArray(data.players) || !Array.isArray(data.rounds) || !data.settings) {
      throw new Error('Arquivo não parece ser um backup do Commander.')
    }
    remove(data.id)
    forgetPendingDelete(data.id)
    markPendingRestore(data.id)
    importManualFocus(data.artFocus)
    tournaments.value.unshift(migrate(data))
    return tournaments.value[0]!
  }

  /** Guarda (ou substitui) um torneio baixado do histórico online; retorna a cópia local. */
  function upsertFromCloud(doc: Tournament): Tournament {
    importManualFocus(doc.artFocus)
    const t = migrate(doc)
    const index = tournaments.value.findIndex(x => x.id === t.id)
    if (index >= 0) tournaments.value[index] = t
    else tournaments.value.unshift(t)
    return tournaments.value.find(x => x.id === t.id)!
  }

  function useTournament(id: () => string) {
    return computed(() => tournaments.value.find(t => t.id === id()))
  }

  return { tournaments, create, remove, importBackup, upsertFromCloud, useTournament }
}
