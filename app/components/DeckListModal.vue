<template>
  <UModal :open="open" :title="title" @update:open="v => emit('update:open', v)">
    <template #body>
      <p v-if="note" class="cg-muted mb-3">{{ note }}</p>
      <DeckLink :url="deckUrl" />
      <pre v-if="decklist" class="whitespace-pre-wrap text-xs font-mono">{{ decklist }}</pre>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton v-if="decklist" variant="outline" icon="ic:round-content-copy" label="Copiar" @click="copy" />
        <UButton label="Fechar" @click="emit('update:open', false)" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
/** Janela da lista do deck: o link do deck (se houver), separado, e o texto da lista, com o botão de copiar. */
const props = defineProps<{
  open: boolean
  title: string
  decklist?: string | null
  deckUrl?: string | null
  /** Aviso acima da lista (ex.: lista privada). */
  note?: string
}>()
const emit = defineEmits<{ 'update:open': [open: boolean] }>()
const toast = useToast()

async function copy() {
  if (!props.decklist) return
  try {
    await navigator.clipboard.writeText(props.decklist)
    toast.add({ title: 'Lista copiada', color: 'success' })
  }
  catch {
    toast.add({ title: 'O navegador não deixou copiar', description: 'Selecione o texto da lista e copie à mão.', color: 'warning' })
  }
}
</script>
