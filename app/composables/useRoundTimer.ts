import { computed, watch } from 'vue'
import type { Round, Tournament } from '~/domain/types'

/**
 * Ponte entre o torneio e o timer do Counter-Time-Walk (layer).
 *
 * - Usa o primeiro timer da lista do Time Walk como "timer da rodada".
 * - Mantém o timer sincronizado entre abas/janelas do mesmo navegador via
 *   BroadcastChannel: o organizador controla numa janela e o telão
 *   (projetor/TV) mostra a mesma contagem.
 */

const CHANNEL_NAME = 'pareador-commander:round-timer'

type Message =
  | { type: 'state'; currentTime: number; running: boolean; name: string; sentAt: number }
  | { type: 'request' }

let initialized = false
let applyingRemote = false
let channel: BroadcastChannel | null = null
let controls: ReturnType<typeof useTimer> | null = null

function entry() {
  const { timers, addTimer } = useTimerList()
  if (timers.value.length === 0) addTimer()
  return timers.value[0]!
}

function snapshot(): Message {
  const e = entry()
  return { type: 'state', currentTime: e.currentTime, running: e.interval !== null, name: e.name, sentAt: Date.now() }
}

function broadcast() {
  channel?.postMessage(snapshot())
}

function applyRemote(msg: Extract<Message, { type: 'state' }>) {
  const e = entry()
  applyingRemote = true
  try {
    const elapsed = msg.running ? Math.round((Date.now() - msg.sentAt) / 1000) : 0
    controls!.stopTimer()
    e.name = msg.name
    e.currentTime = Math.max(0, msg.currentTime - elapsed)
    if (msg.running && e.currentTime > 0) controls!.startTimer()
  }
  finally {
    applyingRemote = false
  }
}

function init() {
  if (initialized || typeof window === 'undefined') return
  initialized = true

  // Mantém vivo o watcher do Time Walk que para o timer e toca o alarme em 00:00,
  // mesmo quando nenhum componente <Timer> estiver na tela.
  controls = useTimer(entry().timerId)

  watch(
    [() => entry().currentTime, () => entry().interval !== null, () => entry().name],
    ([time, running, name], [oldTime, wasRunning, oldName]) => {
      if (applyingRemote) return
      const isTick = running && wasRunning && name === oldName && time === oldTime - 1
      if (!isTick) broadcast()
    },
    { flush: 'sync' },
  )

  if ('BroadcastChannel' in window) {
    channel = new BroadcastChannel(CHANNEL_NAME)
    channel.onmessage = (event: MessageEvent<Message>) => {
      if (event.data.type === 'request') {
        if (document.visibilityState === 'visible') broadcast()
      }
      else applyRemote(event.data)
    }
    // Ao abrir ou voltar para a aba, pede o estado atual às outras janelas
    // (abas em segundo plano têm os timers estrangulados pelo navegador).
    channel.postMessage({ type: 'request' } satisfies Message)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') channel?.postMessage({ type: 'request' } satisfies Message)
    })
  }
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
    // `duration` é lida pelo reset do Time Walk quando o patch
    // docs/time-walk-configurable-duration.patch estiver aplicado upstream.
    ;(e as typeof e & { duration?: number }).duration = seconds
    e.currentTime = seconds
    e.isAlarming = false
    controls!.startTimer()
    round.startedAt = new Date().toISOString()
  }

  return { timerId, palette, isRunning, startRound }
}
