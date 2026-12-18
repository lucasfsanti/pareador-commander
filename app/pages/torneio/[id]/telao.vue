<template>
  <div v-if="t" class="tv" :class="{ 'tv--final': finished, 'tv--bracket': showBracket }">
    <header class="tv__top">
      <img :src="submarca" alt="Counter Game House" class="tv__logo">
      <h1 class="tv__title">{{ t.settings.name }}<template v-if="roundTitle"> · {{ roundTitle }}</template></h1>
      <span v-if="round && t.status !== 'finished'" class="cg-chip cg-chip--y"><i class="cg-live" />Ao vivo</span>
      <div class="tv__ctrl no-print">
        <UButton
          v-if="playoffs"
          :icon="showBracket ? 'ic:round-table-restaurant' : 'ic:round-account-tree'"
          variant="outline"
          size="sm"
          :aria-label="showBracket ? 'Ver as mesas (c)' : 'Ver a chave (c)'"
          :title="showBracket ? 'Ver as mesas (c)' : 'Ver a chave (c)'"
          @click="toggleBracket"
        />
        <UButton icon="ic:round-fullscreen" variant="outline" size="sm" aria-label="Tela cheia (f)" @click="toggleFullscreen" />
        <UButton :icon="isMuted ? 'ic:round-volume-off' : 'ic:round-volume-up'" variant="outline" size="sm" aria-label="Som (m)" @click="toggleMute()" />
      </div>
    </header>

    <!-- Playoffs encerrado, na visão por chave: a chave completa, sem timer. -->
    <div v-if="finished && showBracket" class="tv__body tv__body--bracket-only">
      <PlayoffsBracket :tournament="t" compact class="tv__bracket" />
    </div>

    <div v-else-if="finished" class="tv__body tv__body--final">
      <TvFinalStandings :tournament="t" :force-columns="forcedColumns" />
    </div>

    <div v-else class="tv__body">
      <section class="tv__timer">
        <p class="cg-kicker tv__kicker">{{ round?.stage === 'top' && !playoffs ? 'Top cut' : methodLabel }} · {{ minutes }} minutos</p>
        <p class="tv__round">{{ round?.label ?? 'Inscrições abertas' }}</p>
        <div class="tv__clock">
          <Timer :timer-id="timerId" :palette="palette" :show-delete="false" />
        </div>
      </section>

      <PlayoffsBracket v-if="showBracket" :tournament="t" compact class="tv__bracket" />

      <section v-else-if="round" class="tv__pods" :style="{ '--cols': columns }">
        <article v-for="pod in round.pods" :key="pod.table" class="cg-block tvpod" :class="{ 'tvpod--done': pod.result && !pod.bye }">
          <header class="cg-block__head tvpod__head">
            <span class="cg-h3">{{ podTitle(pod) }}</span>
            <span v-if="pod.bye" class="cg-chip cg-chip--dark">Folga</span>
            <span v-else-if="pod.result?.kind === 'draw'" class="cg-chip cg-chip--y">Empate</span>
            <span v-else-if="pod.result" class="cg-chip cg-chip--ok">Fim</span>
            <span v-else class="cg-chip cg-chip--line">Em jogo</span>
          </header>
          <ol class="tvpod__rows">
            <li v-for="(id, seat) in pod.playerIds" :key="id" class="tvpod__row" :class="{ 'tvpod__row--win': isWinner(pod, id) }">
              <span v-if="!pod.bye" class="tvpod__seat">{{ seat + 1 }}</span>
              <PlayerName :player="playerById(id)" size="tv">
                <template v-if="pointsOf(id) !== undefined" #tags>
                  <span class="tvpod__pts">{{ pointsOf(id) }}<small>pts</small></span>
                </template>
                <template v-if="isWinner(pod, id)" #end>
                  <span class="tvpod__trophy"><UIcon name="ic:round-emoji-events" /></span>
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

    <CgTicker :items="ticker" :label="finished ? 'Encerrado' : round?.label" class="tv__ticker" />
    <p v-if="finished" class="no-print tv__help">f: tela cheia<template v-if="playoffs"> · c: {{ showBracket ? 'classificação' : 'chave' }}</template></p>
    <p v-else class="no-print tv__help">
      espaço: iniciar/pausar · ↑/↓: ±30s · f: tela cheia · m: som<template v-if="playoffs"> · c: {{ showBracket ? 'mesas' : 'chave' }}</template>
      — o controle também pode ser feito na janela do organizador
    </p>
  </div>
  <div v-else class="tv tv--empty"><p class="cg-h2">Torneio não encontrado</p></div>
</template>

<script setup lang="ts">
import submarca from '@countergamehouse/components/app/assets/img/brand/submarca-escura.png'
import { PAIRING_METHOD_OPTIONS } from '~/domain/settings'
import { outcomeFor, recordsBeforeRounds } from '~/domain/standings'
import { isPlayoffs } from '~/domain/playoffs'
import { currentRound, podTitle, roundProgress } from '~/domain/tournament'
import type { Pod, Standing } from '~/domain/types'

definePageMeta({ display: true, middleware: 'organizador' })

const route = useRoute()
const { useTournament } = useTournaments()
const t = useTournament(() => String(route.params.id))
const round = computed(() => (t.value ? currentRound(t.value) : undefined))
/** Torneio encerrado: o telão mostra a classificação final no lugar do timer e das mesas. */
const finished = computed(() => t.value?.status === 'finished')
/** `?colunas=1` ou `?colunas=2` força o layout da classificação final; sem isso, decide pelo número de jogadores. */
const forcedColumns = computed(() => {
  const c = Number(route.query.colunas)
  return c === 1 || c === 2 ? c : undefined
})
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
  if (finished.value) return 'Classificação final'
  if (!r) return ''
  return roundProgress(t.value!, r)
})
const playoffs = computed(() => (t.value ? isPlayoffs(t.value) : false))
/**
 * Playoffs: visão por chave (rodada 1, rodada 2, final e consolação) no lugar das mesas
 * da rodada ou da classificação final. Alterna com o botão ou a tecla C; `?chave=1`
 * abre o telão já na chave.
 */
const bracketView = ref(route.query.chave === '1')
const showBracket = computed(() => playoffs.value && bracketView.value)
function toggleBracket() {
  bracketView.value = !bracketView.value
}

const { timerId, palette } = useRoundTimer()
const { isMuted, toggleMute } = useSound()
const controls = useTimer(timerId.value)

useHead({ title: () => `${t.value?.settings.name ?? 'Telão'} — ${finished.value ? 'Classificação final' : round.value?.label ?? ''}` })

/** Pontos antes da rodada atual (só o suíço); somem na 1ª rodada. */
const records = computed(() => (t.value && round.value ? recordsBeforeRounds(t.value).get(round.value.number) : undefined) ?? new Map<string, Standing>())
const pointsOf = (id: string) => {
  const r = records.value.get(id)
  return r && r.matches > 0 ? r.points : undefined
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
  if (event.code === 'KeyC' && playoffs.value) {
    toggleBracket()
    return
  }
  if (finished.value) {
    if (event.code === 'KeyF') toggleFullscreen()
    return
  }
  if (!useTimerList().timers.value.some(x => x.timerId === timerId.value)) return
  switch (event.code) {
    case 'Space': {
      event.preventDefault()
      if (controls.interval.value === null) controls.startTimer()
      else controls.stopTimer()
      break
    }
    // Pelo controle do Time Walk: com o timer correndo, empurra o horário de término.
    case 'ArrowUp': event.preventDefault(); controls.currentTime.value += 30; break
    case 'ArrowDown': event.preventDefault(); controls.currentTime.value -= 30; break
    case 'KeyF': toggleFullscreen(); break
    case 'KeyM': toggleMute(); break
  }
}

onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<style scoped>
.tv { min-height: 100vh; display: flex; flex-direction: column; background: var(--dark) url('@countergamehouse/components/app/assets/img/brand/estampa-dark.svg'); background-size: 74px 81px; color: var(--branco); }
.tv--empty { display: grid; place-items: center; }
.tv__top { display: flex; align-items: center; gap: 22px; padding: 18px 36px; background: var(--dark); border-bottom: 3px solid #000; }
.tv__logo { height: 44px; width: auto; }
.tv__title { flex: 1; min-width: 0; margin: 0; font: 400 clamp(20px, 2vw, 34px)/1.05 var(--f-display); letter-spacing: .03em; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tv__ctrl { display: flex; gap: 8px; opacity: .25; transition: opacity .2s; }
.tv__ctrl:hover { opacity: 1; }

/* Classificação final: a tela inteira, sem rolar (as linhas dividem a altura). */
.tv--final { height: 100vh; min-height: 0; }
.tv__body.tv__body--final { min-height: 0; display: block; overflow: auto; }
.tv__body { flex: 1; display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 36px; padding: 28px 36px; align-items: start; }
@media (max-width: 1100px) { .tv__body { grid-template-columns: minmax(0, 1fr); } }
.tv__kicker { color: var(--amarelo); }
.tv__round { margin: 8px 0 0; font: 400 clamp(40px, 4.4vw, 80px)/1 var(--f-display); text-transform: uppercase; }
.tv__clock { container-type: inline-size; }
.tv__clock :deep([data-slot="root"]) { width: 100%; max-width: none; background: transparent; border: 0; box-shadow: none; }
.tv__clock :deep([data-slot="body"]) { padding: 0; }
.tv__clock :deep(.timer-name-row) { display: none; }
.tv__clock :deep(.timer-display) { font-size: 36cqw; line-height: .95; color: var(--branco); text-align: left; margin: 10px 0 18px; }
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
.tvpod__pts { flex: none; display: inline-flex; align-items: baseline; gap: 2px; color: var(--magia); font: 400 clamp(14px, 1.2vw, 26px)/1 var(--f-display); font-variant-numeric: tabular-nums; letter-spacing: .02em; }
.tvpod__pts::before { content: '·'; margin-right: .3em; color: var(--tinta-2); }
.tvpod__pts small { font: 700 clamp(7px, .5vw, 11px)/1 var(--f-num); letter-spacing: .08em; text-transform: uppercase; color: var(--tinta-2); }
.tvpod__trophy { width: 32px; height: 32px; display: grid; place-items: center; border-radius: 50%; background: var(--amarelo); border: 2px solid var(--dark); color: var(--dark); }
.tvpod__trophy :deep(svg), .tvpod__trophy :deep(span) { width: 18px; height: 18px; }

/* Visão por chave: timer estreito à esquerda e a chave (3 colunas) no resto da tela. */
.tv--bracket .tv__body { grid-template-columns: minmax(0, 3fr) minmax(0, 10fr); gap: 28px; padding: 14px 32px; }
.tv--bracket .tv__round { font-size: clamp(32px, 3.2vw, 64px); }
.tv--bracket .tv__body--bracket-only { display: block; }
.tv__bracket :deep(.cg-block) { border-color: #000; }
@media (max-width: 1100px) { .tv--bracket .tv__body { grid-template-columns: minmax(0, 1fr); } }

.tv__players { border-color: #000; }
.tv__players-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); }
.tv__players-grid > :deep(.pn) { border-bottom: 2px solid var(--lilas); }

.tv__ticker { border-color: #000; }
/*
 * Janela do telão diminuída (ex.: num canto da tela do organizador): mostra só
 * o timer — nome da rodada e contagem ocupando a janela inteira.
 */
@media (max-width: 860px), (max-height: 560px) {
  .tv__top, .tv__pods, .tv__bracket, .tv__players, .tv__ticker, .tv__help, .tv__kicker { display: none; }
  .tv--bracket .tv__body { grid-template-columns: minmax(0, 1fr); }
  .tv__body { grid-template-columns: minmax(0, 1fr); place-items: center; align-content: center; padding: 3vmin; gap: 0; }
  .tv__timer { width: 100%; text-align: center; }
  .tv__round { margin: 0; font-size: min(9vw, 12vh); color: var(--amarelo); }
  .tv__clock :deep(.timer-display) { font-size: min(31vw, 56vh); text-align: center; margin: .5vh 0 2vh; }
  .tv__clock :deep(.flex) { justify-content: center; }
  .tv--final { height: auto; min-height: 100vh; }
}

.tv__help { margin: 0; padding: 6px; text-align: center; font: 500 12px/1.2 var(--f-sans); color: var(--claro-2); opacity: .5; }
</style>
