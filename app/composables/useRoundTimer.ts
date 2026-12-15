import { computed, effectScope } from 'vue'
import type { Round, Tournament } from '~/domain/types'

/**
 * Ponte entre o torneio e o timer do Counter-Time-Walk (layer).
 *
 * - Usa o primeiro timer da lista do Time Walk como "timer da rodada".
 * - O Time Walk conta pelo horário de término e, com `useTimerSync`, guarda o
 *   timer no navegador e o mantém igual em todas as abas e janelas: o
 *   organizador controla numa janela e o telão (projetor/TV) mostra a mesma
 *   contagem, mesmo depois de recarregar a página.
 */

const STORAGE_KEY = 'pareador-commander:round-timer:v1'

let initialized = false
let controls: ReturnType<typeof useTimer> | null = null

function entry() {
  const { timers, addTimer } = useTimerList()
  if (timers.value.length === 0) addTimer()
  return timers.value[0]!
}

function init() {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  useTimerSync({ storageKey: STORAGE_KEY })
  // Mantém vivo o watcher do Time Walk que para o timer e toca o alarme em 00:00,
  // mesmo quando nenhum componente <Timer> estiver na tela (escopo próprio: não
  // morre quando a página que chamou primeiro é fechada).
  effectScope(true).run(() => {
    controls = useTimer(entry().timerId)
  })
}

export function useRoundTimer() {
  init()

  const timerId = computed(() => entry().timerId)
  const palette = computed(() => entry().palette)
  const isRunning = computed(() => entry().interval !== null)

  /** Carrega a duração da rodada no timer e começa a contagem. */
  function startRound(t: Tournament, round: Round) {
    const e = entry()
    const minutes = round.stage === 'top' ? t.settings.topCutMinutes : t.settings.roundMinutes
    const seconds = minutes * 60
    controls!.stopTimer()
    e.name = round.label
    // O reset do Time Walk volta para `duration` (tempo da rodada).
    e.duration = seconds
    controls!.currentTime.value = seconds
    controls!.startTimer()
    round.startedAt = new Date().toISOString()
  }

  return { timerId, palette, isRunning, startRound }
}
