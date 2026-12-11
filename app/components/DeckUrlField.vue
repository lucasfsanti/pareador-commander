<template>
  <UFormField label="Link do deck" :help="help" :error="error">
    <UInput
      v-model="model"
      size="lg"
      type="url"
      inputmode="url"
      class="w-full"
      placeholder="https://moxfield.com/decks/…"
      autocomplete="off"
      @focus="focused = true"
      @blur="tidy"
    />
  </UFormField>
</template>

<script setup lang="ts">
import { checkDeckUrl } from '~/domain/deckUrl'

/**
 * Campo do link do deck (Moxfield, Archidekt, LigaMagic…). O erro só aparece
 * fora do campo (não enquanto se digita); ao sair, completa o endereço
 * (ex.: põe o https://). Quem salva confere de novo com `checkDeckUrl`.
 */
defineProps<{ help?: string }>()
const model = defineModel<string>({ required: true })

const focused = ref(false)
const check = computed(() => checkDeckUrl(model.value))
const error = computed(() => (!focused.value && !check.value.ok ? check.value.error : undefined))

function tidy() {
  focused.value = false
  if (check.value.ok) model.value = check.value.url ?? ''
}
</script>
