<template>
  <div class="picker">
    <UInputMenu
      v-model="selected"
      v-model:search-term="term"
      :items="items"
      value-key="value"
      multiple
      ignore-filter
      :loading="loading"
      :disabled="disabled"
      icon="ic:round-search"
      :placeholder="selected.length ? '' : 'Digite o nome em inglês (ex.: Kinnan)'"
      size="lg"
      class="w-full"
      :ui="{ content: 'min-w-[min(100vw-2rem,420px)]' }"
    >
      <template #item-leading="{ item }">
        <img v-if="item.image" :src="item.image" alt="" class="picker__art" referrerpolicy="no-referrer" loading="lazy">
        <span v-else class="picker__art" />
      </template>
      <template #empty>
        <span class="picker__empty">{{ emptyText }}</span>
      </template>
    </UInputMenu>
    <p v-if="error" class="picker__err">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
import { joinCommanders, orderCommanders, splitCommanders } from '~/domain/commanders'
import { searchCommanders, type CommanderOption } from '~/composables/useScryfallCommanders'

/**
 * Escolha do(s) comandante(s) com busca no Scryfall enquanto o usuário digita.
 * Só aceita cartas que o Scryfall devolve (nada digitado à mão); até 2, para
 * partner/Background. O valor é o texto gravado no torneio ("A + B", nomes
 * oficiais, em ordem fixa).
 */
defineProps<{ disabled?: boolean }>()
const model = defineModel<string>({ default: '' })

interface Item { label: string; value: string; description: string; image?: string }

const known = reactive(new Map<string, CommanderOption>())
const results = ref<CommanderOption[]>([])
const term = ref('')
const loading = ref(false)
const error = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
let controller: AbortController | undefined

// Valor inicial (ex.: editar uma inscrição): mostra os nomes já gravados.
const selected = ref<string[]>(splitCommanders(model.value))
for (const name of selected.value) if (!known.has(name)) known.set(name, { name, type_line: '' })

watch(model, (value) => {
  const names = splitCommanders(value)
  if (names.join('|') === selected.value.join('|')) return
  selected.value = names
  for (const name of names) if (!known.has(name)) known.set(name, { name, type_line: '' })
})

watch(selected, (names) => {
  if (names.length > 2) {
    error.value = 'No máximo 2 comandantes (partner ou Background).'
    selected.value = names.slice(0, 2)
    return
  }
  error.value = ''
  term.value = ''
  const cards = names.map(n => known.get(n) ?? { name: n, type_line: '' })
  const value = joinCommanders(orderCommanders(cards)) ?? ''
  if (value !== model.value) model.value = value
})

watch(term, (value) => {
  clearTimeout(timer)
  controller?.abort()
  const q = value.trim()
  if (q.length < 2) {
    results.value = []
    loading.value = false
    return
  }
  loading.value = true
  timer = setTimeout(async () => {
    controller = new AbortController()
    try {
      const found = await searchCommanders(q, controller.signal)
      for (const card of found) known.set(card.name, card)
      results.value = found
      error.value = ''
    }
    catch (e) {
      if ((e as Error).name === 'AbortError') return
      results.value = []
      error.value = 'Não foi possível buscar no Scryfall. Verifique a internet.'
    }
    finally {
      loading.value = false
    }
  }, 300)
})

const toItem = (c: CommanderOption): Item => ({ label: c.name, value: c.name, description: c.type_line, image: c.image })
// Os escolhidos ficam na lista para continuarem aparecendo como etiquetas.
const items = computed<Item[]>(() => [
  ...selected.value.filter(n => !results.value.some(r => r.name === n)).map(n => toItem(known.get(n) ?? { name: n, type_line: '' })),
  ...results.value.map(toItem),
])

const emptyText = computed(() => {
  if (loading.value) return 'Buscando no Scryfall…'
  if (term.value.trim().length < 2) return 'Digite pelo menos 2 letras do nome.'
  return 'Nenhum comandante com esse nome no Scryfall.'
})

onBeforeUnmount(() => {
  clearTimeout(timer)
  controller?.abort()
})
</script>

<style scoped>
.picker { display: flex; flex-direction: column; gap: 6px; }
.picker__art { width: 44px; height: 32px; flex: none; border-radius: 6px; object-fit: cover; background: var(--lilas); }
.picker__empty { display: block; padding: 6px 4px; font: 500 14px/1.3 var(--f-sans); color: var(--tinta-2); }
.picker__err { font: 500 13px/1.3 var(--f-sans); color: var(--vermelho); }
</style>
