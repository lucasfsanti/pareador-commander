<template>
  <div ref="wrap" class="deck-textarea">
    <!-- Camada atrás do campo, com o mesmo texto invisível: pinta as linhas com problema e mostra a nota. -->
    <div class="deck-textarea__backdrop" :style="backdropStyle" aria-hidden="true">
      <div :style="{ transform: `translateY(${-scrollTop}px)` }">
        <div
          v-for="(text, i) in lines"
          :key="i"
          class="deck-textarea__line"
          :class="{ 'deck-textarea__line--bad': notes.has(i + 1) }"
        >
          {{ text || ' ' }}<span v-if="notes.has(i + 1)" class="deck-textarea__note">⚠<span class="deck-textarea__note-text"> {{ notes.get(i + 1) }}</span></span>
        </div>
      </div>
    </div>
    <UTextarea
      v-model="model"
      :rows="rows"
      :placeholder="placeholder"
      class="w-full font-mono text-xs"
      :ui="{ base: 'bg-transparent relative z-[1]' }"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, type CSSProperties } from 'vue'
import type { LineIssue } from '~/domain/decklist'

/**
 * Campo da lista do deck que marca, na própria linha, os problemas da
 * validação (linha não reconhecida, quantidade 0, carta não encontrada).
 * Uma camada atrás do `<textarea>` repete o texto (invisível) com as mesmas
 * medidas, pinta a linha e escreve uma nota curta à direita.
 */
const model = defineModel<string>({ required: true })
const props = withDefaults(defineProps<{ issues?: LineIssue[]; placeholder?: string; rows?: number }>(), { issues: () => [], placeholder: '', rows: 10 })

const wrap = ref<HTMLElement>()
const scrollTop = ref(0)
const backdropStyle = ref<CSSProperties>({})

const lines = computed(() => model.value.replace(/\r/g, '').split('\n'))
const notes = computed(() => {
  const map = new Map<number, string>()
  for (const issue of props.issues) if (!map.has(issue.line)) map.set(issue.line, issue.note)
  return map
})

let textarea: HTMLTextAreaElement | null = null
let observer: ResizeObserver | undefined

/** Copia as medidas do campo para a camada de trás (fonte, espaçamento, bordas e a largura da barra de rolagem). */
function measure() {
  if (!textarea || !wrap.value) return
  const cs = getComputedStyle(textarea)
  const borderX = parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth)
  const scrollbar = Math.max(0, textarea.offsetWidth - textarea.clientWidth - borderX)
  const wrapBox = wrap.value.getBoundingClientRect()
  const box = textarea.getBoundingClientRect()
  backdropStyle.value = {
    top: `${box.top - wrapBox.top}px`,
    left: `${box.left - wrapBox.left}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    paddingTop: cs.paddingTop,
    paddingBottom: cs.paddingBottom,
    paddingLeft: cs.paddingLeft,
    paddingRight: `${parseFloat(cs.paddingRight) + scrollbar}px`,
    borderStyle: 'solid',
    borderColor: 'transparent',
    borderWidth: `${cs.borderTopWidth} ${cs.borderRightWidth} ${cs.borderBottomWidth} ${cs.borderLeftWidth}`,
    borderRadius: cs.borderRadius,
    fontFamily: cs.fontFamily,
    fontSize: cs.fontSize,
    fontWeight: cs.fontWeight,
    lineHeight: cs.lineHeight,
    letterSpacing: cs.letterSpacing,
    tabSize: cs.tabSize,
  }
  scrollTop.value = textarea.scrollTop
}

function onScroll() {
  if (textarea) scrollTop.value = textarea.scrollTop
}

onMounted(() => {
  textarea = wrap.value?.querySelector('textarea') ?? null
  if (!textarea) return
  textarea.addEventListener('scroll', onScroll)
  observer = new ResizeObserver(measure)
  observer.observe(textarea)
  measure()
})

// O texto novo pode criar ou tirar a barra de rolagem.
watch(model, () => requestAnimationFrame(measure))

onBeforeUnmount(() => {
  textarea?.removeEventListener('scroll', onScroll)
  observer?.disconnect()
})
</script>

<style scoped>
.deck-textarea { position: relative; width: 100%; container-type: inline-size; }
/* Campo estreito (celular): só o ⚠, para a nota não cobrir o nome da carta. */
@container (max-width: 480px) {
  .deck-textarea__note-text { display: none; }
}
.deck-textarea__backdrop {
  position: absolute;
  overflow: hidden;
  box-sizing: border-box;
  background: #fff;
  pointer-events: none;
}
.deck-textarea__line {
  position: relative;
  color: transparent;
  white-space: pre-wrap;
  overflow-wrap: break-word;
}
.deck-textarea__line--bad {
  /* Avança 6px sobre o espaçamento do campo, para a marca não cobrir o texto. */
  margin: 0 -6px;
  padding: 0 6px;
  background: #FBE4E2;
  box-shadow: inset 3px 0 0 var(--vermelho);
}
.deck-textarea__note {
  position: absolute;
  right: 6px;
  top: 0;
  padding: 0 4px;
  color: var(--vermelho);
  font-family: var(--f-sans);
  font-weight: 600;
  white-space: nowrap;
}
</style>
