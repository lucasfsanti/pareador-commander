<template>
  <div v-if="t" class="telao min-h-screen p-4 lg:p-6 flex flex-col gap-4">
    <header class="flex items-center gap-4">
      <img :src="logo" alt="Counter Game House" class="h-12 w-auto">
      <div class="flex-1 min-w-0">
        <h1 class="text-2xl lg:text-4xl font-bold truncate">{{ t.settings.name }}</h1>
        <p class="text-lg opacity-80">{{ round?.label ?? 'Inscrições abertas' }}</p>
      </div>
      <div class="no-print flex gap-2 opacity-30 hover:opacity-100 transition">
        <UButton icon="ic:round-fullscreen" variant="ghost" aria-label="Tela cheia (f)" @click="toggleFullscreen" />
        <UButton :icon="isMuted ? 'ic:round-volume-off' : 'ic:round-volume-up'" variant="ghost" aria-label="Som (m)" @click="toggleMute()" />
      </div>
    </header>

    <div class="flex-1 grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start">
      <section class="telao-timer space-y-3">
        <Timer :timer-id="timerId" :palette="palette" :show-delete="false" />
        <div v-if="timeUp && t.settings.extraTurns" class="telao-extra">
          Tempo! Mais {{ t.settings.extraTurns }} {{ t.settings.extraTurns === 1 ? 'turno' : 'turnos' }}.
        </div>
      </section>

      <section v-if="round" class="telao-pods" :style="{ '--cols': columns }">
        <div v-for="pod in round.pods" :key="pod.table" class="telao-pod" :class="{ 'telao-pod--done': pod.result && !pod.bye }">
          <div class="telao-pod__title">{{ pod.bye ? 'Bye' : `Mesa ${pod.table}` }}</div>
          <ol>
            <li v-for="(id, seat) in pod.playerIds" :key="id" :class="{ 'font-bold': isWinner(pod, id) }">
              <span v-if="!pod.bye" class="opacity-60">{{ seat + 1 }}º</span> {{ playerName(t, id) }}
              <UIcon v-if="isWinner(pod, id)" name="ic:round-emoji-events" class="align-middle" />
            </li>
          </ol>
        </div>
        <div v-if="round.advancedIds?.length" class="telao-pod">
          <div class="telao-pod__title">Aguardando na final</div>
          <ol>
            <li v-for="id in round.advancedIds" :key="id">{{ playerName(t, id) }}</li>
          </ol>
        </div>
      </section>

      <section v-else class="telao-pods" :style="{ '--cols': 3 }">
        <div v-for="p in t.players" :key="p.id" class="text-lg">{{ p.name }}</div>
      </section>
    </div>

    <p class="no-print text-center text-xs opacity-40">
      espaço: iniciar/pausar · ↑/↓: ±30s · f: tela cheia · m: som — o controle também pode ser feito na janela do organizador
    </p>
  </div>
  <div v-else class="p-10">Torneio não encontrado.</div>
</template>

<script setup lang="ts">
import logo from '#layers/time-walk/app/assets/img/Counter_Just_Logo.png'
import { outcomeFor } from '~/domain/standings'
import { currentRound, playerName } from '~/domain/tournament'
import type { Pod } from '~/domain/types'

definePageMeta({ display: true })

const route = useRoute()
const { useTournament } = useTournaments()
const t = useTournament(() => String(route.params.id))
const round = computed(() => (t.value ? currentRound(t.value) : undefined))
const columns = computed(() => Math.min(4, Math.max(1, Math.ceil((round.value?.pods.length ?? 1) / 4))))

const { timerId, palette } = useRoundTimer()
const { isMuted, toggleMute } = useSound()
const controls = useTimer(timerId.value)
const timeUp = computed(() => useTimerList().timers.value.find(x => x.timerId === timerId.value)?.currentTime === 0)

useHead({ title: () => `${t.value?.settings.name ?? 'Telão'} — ${round.value?.label ?? ''}` })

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
.telao-timer { container-type: inline-size; }
.telao-timer :deep([data-slot="root"]) { max-width: none; width: 100%; }
.telao-timer :deep(.timer-display) { font-size: 26cqw; text-align: center; }
.telao-timer :deep(.timer-name-label) { font-size: clamp(1.5rem, 6cqw, 4rem); }
.telao-pods {
  display: grid;
  grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
  gap: 0.75rem;
}
.telao-pod {
  border: 2px solid var(--ui-border);
  border-radius: 0.75rem;
  padding: 0.5rem 0.75rem;
  font-size: clamp(0.9rem, 1.3vw, 1.4rem);
  line-height: 1.35;
  break-inside: avoid;
}
.telao-pod--done { opacity: 0.55; }
.telao-extra {
  text-align: center;
  font-size: clamp(1.5rem, 3vw, 3rem);
  font-weight: 700;
  color: var(--ui-error);
}
.telao-pod__title { font-weight: 700; color: var(--ui-primary); }
</style>
