<template>
  <div v-if="t" class="tv">
    <header class="tv__top">
      <img :src="submarca" alt="Counter Game House" class="tv__logo">
      <h1 class="tv__title">{{ t.settings.name }}<template v-if="roundTitle"> · {{ roundTitle }}</template></h1>
      <span v-if="round && t.status !== 'finished'" class="cg-chip cg-chip--y"><i class="cg-live" />Ao vivo</span>
      <div class="tv__ctrl no-print">
        <UButton icon="ic:round-fullscreen" variant="outline" size="sm" aria-label="Tela cheia (f)" @click="toggleFullscreen" />
        <UButton :icon="isMuted ? 'ic:round-volume-off' : 'ic:round-volume-up'" variant="outline" size="sm" aria-label="Som (m)" @click="toggleMute()" />
      </div>
    </header>

    <div class="tv__body">
      <section class="tv__timer">
        <p class="cg-kicker tv__kicker">{{ round?.stage === 'top' ? 'Top cut' : methodLabel }} · {{ minutes }} minutos</p>
        <p class="tv__round">{{ round?.label ?? 'Inscrições abertas' }}</p>
        <div class="tv__clock">
          <Timer :timer-id="timerId" :palette="palette" :show-delete="false" />
        </div>
      </section>

      <section v-if="round" class="tv__pods" :style="{ '--cols': columns }">
        <article v-for="pod in round.pods" :key="pod.table" class="cg-block tvpod" :class="{ 'tvpod--done': pod.result && !pod.bye }">
          <header class="cg-block__head tvpod__head">
            <span class="cg-h3">{{ pod.bye ? 'Bye' : `Mesa ${pod.table}` }}</span>
            <span v-if="pod.bye" class="cg-chip cg-chip--dark">Folga</span>
            <span v-else-if="pod.result?.kind === 'draw'" class="cg-chip cg-chip--y">Empate</span>
            <span v-else-if="pod.result" class="cg-chip cg-chip--ok">Fim</span>
            <span v-else class="cg-chip cg-chip--line">Em jogo</span>
          </header>
          <ol class="tvpod__rows">
            <li v-for="(id, seat) in pod.playerIds" :key="id" class="tvpod__row" :class="{ 'tvpod__row--win': isWinner(pod, id) }">
              <span v-if="!pod.bye" class="tvpod__seat">{{ seat + 1 }}</span>
              <PlayerName :player="playerById(id)" size="tv">
                <template v-if="recordOf(id) || isWinner(pod, id)" #end>
                  <span v-if="recordOf(id)" class="tvpod__rec">
                    <b class="tvpod__pts">{{ recordOf(id)!.points }}<small>pts</small></b>
                    <span class="tvpod__ved">{{ recordText(id) }}</span>
                  </span>
                  <span v-if="isWinner(pod, id)" class="tvpod__trophy"><UIcon name="ic:round-emoji-events" /></span>
                </template>
              </PlayerName>
            </li>
          </ol>
        </article>
        <article v-if="round.advancedIds?.length" class="cg-block tvpod">
          <header class="cg-block__head tvpod__head"><span class="cg-h3">Aguardando na final</span></header>
          <ol class="tvpod__rows">
            <li v-for="id in round.advancedIds" :key="id" class="tvpod__row">
              <PlayerName :player="playerById(id)" size="tv" />
            </li>
          </ol>
        </article>
      </section>

      <section v-else class="cg-block tv__players">
        <header class="cg-block__head"><span class="cg-h3">Inscritos · {{ t.players.length }}</span></header>
        <div class="tv__players-grid">
          <PlayerName v-for="p in t.players" :key="p.id" :player="p" size="tv" />
        </div>
      </section>
    </div>

    <TickerBar :items="ticker" :label="round?.label" class="tv__ticker" />
    <p class="no-print tv__help">
      espaço: iniciar/pausar · ↑/↓: ±30s · f: tela cheia · m: som — o controle também pode ser feito na janela do organizador
    </p>
  </div>
  <div v-else class="tv tv--empty"><p class="cg-h2">Torneio não encontrado</p></div>
</template>

<script setup lang="ts">
import submarca from '~/assets/img/brand/submarca-escura.png'
import { PAIRING_METHOD_OPTIONS } from '~/domain/settings'
import { outcomeFor, recordsBeforeRounds } from '~/domain/standings'
import { currentRound } from '~/domain/tournament'
import type { Pod, Standing } from '~/domain/types'

definePageMeta({ display: true })

const route = useRoute()
const { useTournament } = useTournaments()
const t = useTournament(() => String(route.params.id))
const round = computed(() => (t.value ? currentRound(t.value) : undefined))
const columns = computed(() => {
  const n = (round.value?.pods.length ?? 0) + (round.value?.advancedIds?.length ? 1 : 0)
  return n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4
})
const ticker = computed(() => (t.value ? tickerItems(t.value) : []))
const playerById = (id: string) => t.value?.players.find(p => p.id === id)
const minutes = computed(() => (round.value?.stage === 'top' ? t.value!.settings.topCutMinutes : t.value!.settings.roundMinutes))
const methodLabel = computed(() => PAIRING_METHOD_OPTIONS.find(o => o.value === t.value!.settings.pairing.method)?.label ?? '')
const roundTitle = computed(() => {
  const r = round.value
  if (!r) return ''
  return r.stage === 'swiss' ? `${r.label} de ${t.value!.settings.swissRounds}` : r.label
})

const { timerId, palette } = useRoundTimer()
const { isMuted, toggleMute } = useSound()
const controls = useTimer(timerId.value)

useHead({ title: () => `${t.value?.settings.name ?? 'Telão'} — ${round.value?.label ?? ''}` })

/** Pontos e V-E-D antes da rodada atual (só o suíço); somem na 1ª rodada. */
const records = computed(() => (t.value && round.value ? recordsBeforeRounds(t.value).get(round.value.number) : undefined) ?? new Map<string, Standing>())
const recordOf = (id: string) => {
  const r = records.value.get(id)
  return r && r.matches > 0 ? r : undefined
}
const recordText = (id: string) => {
  const r = recordOf(id)
  if (!r) return ''
  return t.value!.settings.scoring.type === 'placement' ? `${r.wins}-${r.losses}` : `${r.wins}-${r.draws}-${r.losses}`
}

function isWinner(pod: Pod, id: string) {
  return pod.result ? outcomeFor(pod.result, id) === 'win' : false
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen()
}

function onKey(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  if ((event.target as HTMLElement | null)?.tagName === 'INPUT') return
  const timer = useTimerList().timers.value.find(x => x.timerId === timerId.value)
  if (!timer) return
  switch (event.code) {
    case 'Space': {
      event.preventDefault()
      if (controls.interval.value === null) controls.startTimer()
      else controls.stopTimer()
      break
    }
    case 'ArrowUp': event.preventDefault(); timer.currentTime += 30; timer.isAlarming = false; break
    case 'ArrowDown': event.preventDefault(); timer.currentTime = Math.max(0, timer.currentTime - 30); break
    case 'KeyF': toggleFullscreen(); break
    case 'KeyM': toggleMute(); break
  }
}

onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<style scoped>
.tv { min-height: 100vh; display: flex; flex-direction: column; background: var(--dark) url('~/assets/img/brand/estampa-dark.svg'); background-size: 74px 81px; color: var(--branco); }
.tv--empty { display: grid; place-items: center; }
.tv__top { display: flex; align-items: center; gap: 22px; padding: 18px 36px; background: var(--dark); border-bottom: 3px solid #000; }
.tv__logo { height: 44px; width: auto; }
.tv__title { flex: 1; min-width: 0; margin: 0; font: 400 clamp(20px, 2vw, 34px)/1.05 var(--f-display); letter-spacing: .03em; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tv__ctrl { display: flex; gap: 8px; opacity: .25; transition: opacity .2s; }
.tv__ctrl:hover { opacity: 1; }

.tv__body { flex: 1; display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 36px; padding: 28px 36px; align-items: start; }
@media (max-width: 1100px) { .tv__body { grid-template-columns: minmax(0, 1fr); } }
.tv__kicker { color: var(--amarelo); }
.tv__round { margin: 8px 0 0; font: 400 clamp(40px, 4.4vw, 80px)/1 var(--f-display); text-transform: uppercase; }
.tv__clock { container-type: inline-size; }
.tv__clock :deep([data-slot="root"]) { width: 100%; max-width: none; background: transparent; border: 0; box-shadow: none; }
.tv__clock :deep([data-slot="body"]) { padding: 0; }
.tv__clock :deep(.timer-name-row) { display: none; }
.tv__clock :deep(.timer-display) { font-family: var(--f-display); font-size: 36cqw; line-height: .95; color: var(--branco); text-shadow: none; text-align: left; margin: 10px 0 18px; letter-spacing: .01em; }
.tv__clock :deep(.timer-adjustments) { display: none; }
.tv__clock :deep(.flex) { justify-content: flex-start; opacity: .2; transition: opacity .2s; }
.tv__clock :deep(.flex:hover) { opacity: 1; }

.tv__pods { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: 18px; align-content: start; }
.tvpod { border-radius: 24px; border-color: #000; box-shadow: 0 6px 0 #000; }
.tvpod__head { padding: 10px 18px; }
.tvpod__head .cg-h3 { font-size: clamp(16px, 1.4vw, 26px); }
.tvpod__rows { list-style: none; margin: 0; padding: 0; }
.tvpod__row { display: flex; align-items: stretch; border-bottom: 2px solid var(--lilas); }
.tvpod__row:last-child { border-bottom: 0; }
.tvpod__seat { width: 42px; flex: none; display: grid; place-items: center; background: var(--nevoa); border-right: 2px solid var(--lilas); color: var(--magia); font: 400 clamp(16px, 1.3vw, 24px)/1 var(--f-display); }
.tvpod__row--win .tvpod__seat { background: var(--amarelo); color: var(--dark); }
.tvpod--done .tvpod__row:not(.tvpod__row--win) { opacity: .5; }
.tvpod__rec { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; padding: 3px 7px; border-radius: 8px; background: rgba(255, 255, 255, .88); color: var(--dark); }
.tvpod__pts { font: 400 clamp(15px, 1.25vw, 26px)/1 var(--f-display); font-variant-numeric: tabular-nums; }
.tvpod__pts small { margin-left: 2px; font: 700 clamp(8px, .55vw, 11px)/1 var(--f-num); letter-spacing: .08em; text-transform: uppercase; }
.tvpod__ved { font: 600 clamp(10px, .7vw, 14px)/1 var(--f-num); font-variant-numeric: tabular-nums; color: var(--tinta-2); white-space: nowrap; }
.tvpod__trophy { width: 32px; height: 32px; display: grid; place-items: center; border-radius: 50%; background: var(--amarelo); border: 2px solid var(--dark); color: var(--dark); }
.tvpod__trophy :deep(svg), .tvpod__trophy :deep(span) { width: 18px; height: 18px; }

.tv__players { border-color: #000; }
.tv__players-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); }
.tv__players-grid > :deep(.pn) { border-bottom: 2px solid var(--lilas); }

.tv__ticker { border-color: #000; }
/*
 * Janela do telão diminuída (ex.: num canto da tela do organizador): mostra só
 * o timer — nome da rodada e contagem ocupando a janela inteira.
 */
@media (max-width: 860px), (max-height: 560px) {
  .tv__top, .tv__pods, .tv__players, .tv__ticker, .tv__help, .tv__kicker { display: none; }
  .tv__body { grid-template-columns: minmax(0, 1fr); place-items: center; align-content: center; padding: 3vmin; gap: 0; }
  .tv__timer { width: 100%; text-align: center; }
  .tv__round { margin: 0; font-size: min(9vw, 12vh); color: var(--amarelo); }
  .tv__clock :deep(.timer-display) { font-size: min(31vw, 56vh); text-align: center; margin: .5vh 0 2vh; }
  .tv__clock :deep(.flex) { justify-content: center; }
}

.tv__help { margin: 0; padding: 6px; text-align: center; font: 500 12px/1.2 var(--f-sans); color: var(--claro-2); opacity: .5; }
</style>
