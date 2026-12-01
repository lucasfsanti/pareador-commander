<template>
  <div v-if="editable.length" class="afe">
    <figure v-for="a in editable" :key="a.key" class="afe__item">
      <div
        class="afe__img"
        role="slider"
        tabindex="0"
        :aria-label="`Foco da arte de ${a.name}`"
        :aria-valuetext="`${Math.round(a.focus.fx * 100)}% horizontal, ${Math.round(a.focus.fy * 100)}% vertical`"
        @pointerdown="e => start(a.name, e)"
        @pointermove="e => move(a.name, e)"
        @keydown="e => nudge(a.name, a.focus, e)"
      >
        <img :src="a.info!.artUrl" alt="" draggable="false">
        <b class="afe__dot" :style="{ left: `${a.focus.fx * 100}%`, top: `${a.focus.fy * 100}%` }" />
      </div>
      <figcaption>
        <b>{{ a.name }}</b>
        <span>{{ SOURCE_TEXT[a.focus.source] }}</span>
        <UButton v-if="a.focus.source === 'manual'" size="xs" variant="outline" icon="ic:round-auto-fix-high" label="Automático" @click="reset(a.name)" />
      </figcaption>
    </figure>
    <p class="afe__help">Arraste o ponto amarelo (ou use as setas) se o recorte não pegar o rosto. Vale para todas as telas e fica salvo para esta carta.</p>
  </div>
</template>

<script setup lang="ts">
import { cardKey, splitCommanders, type FocusSource } from '~/domain/commanders'

const props = defineProps<{ commander?: string }>()
const emit = defineEmits<{ change: [key: string, focus: { fx: number; fy: number } | undefined] }>()

const SOURCE_TEXT: Record<FocusSource, string> = {
  face: 'Foco: rosto detectado',
  smart: 'Foco: recorte inteligente',
  manual: 'Foco: ajustado à mão',
  default: 'Analisando a arte…',
}

const arts = useCommanderArt(() => splitCommanders(props.commander))
const editable = computed(() => arts.value.filter(a => a.info?.artUrl))

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1)

function apply(name: string, focus: { fx: number; fy: number } | undefined) {
  setManualFocus(name, focus)
  emit('change', cardKey(name), focus)
}

function fromPointer(name: string, e: PointerEvent) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  apply(name, { fx: clamp01((e.clientX - r.left) / r.width), fy: clamp01((e.clientY - r.top) / r.height) })
}

function start(name: string, e: PointerEvent) {
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  fromPointer(name, e)
}

function move(name: string, e: PointerEvent) {
  if ((e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) fromPointer(name, e)
}

function nudge(name: string, focus: { fx: number; fy: number }, e: KeyboardEvent) {
  const step = e.shiftKey ? 0.1 : 0.02
  const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
  if (!delta) return
  e.preventDefault()
  apply(name, { fx: clamp01(focus.fx + delta[0]!), fy: clamp01(focus.fy + delta[1]!) })
}

function reset(name: string) {
  apply(name, undefined)
}
</script>

<style scoped>
.afe { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 14px; }
.afe__item { margin: 0; display: flex; flex-direction: column; gap: 8px; }
.afe__img { position: relative; border: var(--borda); border-radius: 12px; overflow: hidden; cursor: crosshair; touch-action: none; box-shadow: 0 4px 0 var(--dark); }
.afe__img img { display: block; width: 100%; user-select: none; pointer-events: none; }
.afe__dot { position: absolute; width: 22px; height: 22px; margin: -11px 0 0 -11px; border-radius: 50%; background: var(--amarelo); border: 3px solid var(--dark); box-shadow: 0 0 0 4px rgba(254, 207, 5, .35); pointer-events: none; }
figcaption { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; font: 500 13px/1.3 var(--f-sans); color: var(--tinta-2); }
figcaption b { width: 100%; font: 600 13px/1.2 var(--f-sans); color: var(--dark); }
.afe__help { grid-column: 1 / -1; margin: 0; font: 500 13px/1.4 var(--f-sans); color: var(--tinta-2); }
</style>
