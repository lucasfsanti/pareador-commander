<template>
  <nav v-if="tags.length || selected.length" class="tagf" aria-label="Filtrar por tags">
    <UPopover v-model:open="open" :content="{ align: 'start', sideOffset: 8 }">
      <button type="button" class="cg-chip tagf__btn" :class="selected.length ? 'cg-chip--y' : 'cg-chip--ghost'" :aria-label="selected.length ? `Tags: ${selected.length} escolhidas` : 'Filtrar por tags'">
        <UIcon name="ic:round-filter-list" />Tags
        <span v-if="selected.length" class="tagf__count">{{ selected.length }}</span>
        <UIcon name="ic:round-expand-more" class="tagf__caret" />
      </button>

      <template #content>
        <div class="tagm">
          <div class="tagm__mode">
            <span class="tagm__label">Torneios com</span>
            <div class="tagm__seg" role="radiogroup" aria-label="Torneios com">
              <button type="button" role="radio" :aria-checked="!matchAll" :class="{ on: !matchAll }" @click="matchAll = false">qualquer uma</button>
              <button type="button" role="radio" :aria-checked="matchAll" :class="{ on: matchAll }" @click="matchAll = true">todas</button>
            </div>
          </div>

          <UInput v-if="options.length > 8" v-model="search" icon="ic:round-search" placeholder="Buscar tag…" size="sm" class="w-full" />

          <ul class="tagm__list">
            <li v-for="t in visible" :key="t">
              <UCheckbox :model-value="isOn(t)" :label="t" @update:model-value="toggle(t)" />
            </li>
            <li v-if="!visible.length" class="tagm__empty">Nenhuma tag “{{ search }}”.</li>
          </ul>

          <div class="tagm__foot">
            <UButton size="xs" variant="ghost" color="neutral" label="Limpar" :disabled="!selected.length" @click="selected = []" />
            <UButton size="xs" label="Pronto" @click="() => { open = false }" />
          </div>
        </div>
      </template>
    </UPopover>

    <template v-for="(t, i) in selected" :key="t">
      <span v-if="i > 0" class="tagf__join">{{ matchAll ? 'e' : 'ou' }}</span>
      <span class="cg-chip cg-chip--y tagf__chip">
        {{ t }}
        <button type="button" class="tagf__x" :aria-label="`Tirar a tag ${t}`" @click="toggle(t)"><UIcon name="ic:round-close" /></button>
      </span>
    </template>
  </nav>
</template>

<script setup lang="ts">
import { collectTags, tagKey } from '@countergamehouse/libs/evento/tags'

/**
 * Filtro por tags, para o fundo roxo das páginas: o botão "Tags" abre um
 * menu para escolher as tags (e se o torneio precisa ter todas ou qualquer
 * uma); fora do menu aparecem só as escolhidas. Some quando não há tags.
 */
const props = defineProps<{ tags: string[] }>()
const selected = defineModel<string[]>('selected', { required: true })
const matchAll = defineModel<boolean>('matchAll', { default: false })

const open = ref(false)
const search = ref('')
watch(open, (value) => { if (!value) search.value = '' })

const isOn = (t: string) => selected.value.some(s => tagKey(s) === tagKey(t))
function toggle(t: string) {
  selected.value = isOn(t) ? selected.value.filter(s => tagKey(s) !== tagKey(t)) : [...selected.value, t]
}

/** Tags disponíveis, mais as escolhidas que não estiverem entre elas (ex.: link antigo). */
const options = computed(() => collectTags([props.tags, selected.value]))
const visible = computed(() => {
  const q = tagKey(search.value)
  return q ? options.value.filter(t => tagKey(t).includes(q)) : options.value
})
</script>

<style scoped>
.tagf { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.tagf__btn { cursor: pointer; }
.tagf__btn.cg-chip--ghost:hover { border-color: var(--branco); }
.tagf__count { display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: var(--dark); color: var(--amarelo); font-size: 11px; letter-spacing: 0; }
.tagf__caret { margin: 0 -4px 0 -2px; }
.tagf__chip { gap: 6px; padding-right: 6px; text-transform: none; letter-spacing: .04em; font-size: 13px; }
.tagf__x { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 999px; cursor: pointer; }
.tagf__x:hover { background: rgba(0, 0, 0, .12); }
.tagf__join { color: var(--branco); font: 600 12px/1 var(--f-sans); letter-spacing: .1em; text-transform: uppercase; opacity: .8; }

.tagm { display: flex; flex-direction: column; gap: 10px; width: 260px; padding: 12px; }
.tagm__mode { display: flex; flex-direction: column; gap: 6px; }
.tagm__label { font: 600 11px/1 var(--f-sans); letter-spacing: .15em; text-transform: uppercase; color: var(--ui-text-muted); }
.tagm__seg { display: grid; grid-template-columns: 1fr 1fr; border: 2px solid var(--dark); border-radius: 999px; overflow: hidden; }
.tagm__seg button { padding: 6px 8px; font: 600 12px/1 var(--f-sans); cursor: pointer; }
.tagm__seg button.on { background: var(--dark); color: var(--branco); }
.tagm__list { display: flex; flex-direction: column; gap: 8px; max-height: 260px; overflow-y: auto; padding: 2px; }
.tagm__empty { color: var(--ui-text-muted); font-size: 13px; }
.tagm__foot { display: flex; justify-content: space-between; border-top: 1px solid var(--ui-border); padding-top: 10px; }
</style>
