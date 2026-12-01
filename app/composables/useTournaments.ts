import { computed, ref, watch } from 'vue'
import { createTournament } from '~/domain/tournament'
import type { Tournament, TournamentSettings } from '~/domain/types'

const STORAGE_KEY = 'counter-cedh:tournaments:v1'

function load(): Tournament[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) as Tournament[] : []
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
    tournaments.value = JSON.parse(event.newValue) as Tournament[]
  })
}

export function useTournaments() {
  function create(settings: Partial<TournamentSettings>): Tournament {
    const t = createTournament(settings)
    tournaments.value.unshift(t)
    return tournaments.value[0]!
  }

  function remove(id: string) {
    tournaments.value = tournaments.value.filter(t => t.id !== id)
  }

  function importBackup(json: string): Tournament {
    const data = JSON.parse(json) as Tournament
    if (!data?.id || !Array.isArray(data.players) || !Array.isArray(data.rounds) || !data.settings) {
      throw new Error('Arquivo não parece ser um backup do Counter cEDH.')
    }
    remove(data.id)
    tournaments.value.unshift(data)
    return tournaments.value[0]!
  }

  function useTournament(id: () => string) {
    return computed(() => tournaments.value.find(t => t.id === id()))
  }

  return { tournaments, create, remove, importBackup, useTournament }
}
