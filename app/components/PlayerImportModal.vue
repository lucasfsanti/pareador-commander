<template>
  <UModal v-model:open="open" title="Importar jogadores" :ui="{ content: 'sm:max-w-2xl' }">
    <UButton icon="ic:round-upload-file" variant="outline" label="Importar" />

    <template #body>
      <UTabs :items="tabs" class="w-full">
        <template #csv>
          <div class="space-y-3 pt-2">
            <p class="text-sm opacity-80">
              Cole uma lista (uma pessoa por linha, ex.: <code>Ana Silva &lt;ana@email.com&gt;</code>)
              ou um CSV com colunas <code>nome</code>, <code>email</code> e <code>comandante</code>.
              Exportações do Spicerack/Melee (First Name, Last Name, Email) também funcionam.
            </p>
            <input type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" class="text-sm" @change="loadFile">
            <UTextarea v-model="csvText" :rows="8" class="w-full" placeholder="Nome;E-mail;Comandante&#10;Ana Silva;ana@email.com;Kinnan" />
          </div>
        </template>

        <template #eventlink>
          <div class="space-y-3 pt-2 text-sm">
            <UAlert
              color="warning"
              variant="subtle"
              icon="ic:round-science"
              title="Experimental"
              description="O EventLink não tem API pública. Este script usa a sua sessão de organizador no navegador para ler os inscritos pela API interna do EventLink e pode parar de funcionar se a Wizards mudar o sistema. Nada é enviado para servidores do Pareador Commander."
            />
            <ol class="list-decimal ps-5 space-y-2">
              <li>Abra o evento no <a class="underline" href="https://eventlink.wizards.com" target="_blank" rel="noopener">EventLink</a>, logado como organizador.</li>
              <li>
                Abra o console do navegador (<kbd>F12</kbd> → Console), cole o script abaixo e tecle Enter.
                <div class="mt-2 flex gap-2">
                  <UButton size="sm" icon="ic:round-content-copy" :label="copied ? 'Copiado!' : 'Copiar script'" @click="copyScript" />
                </div>
              </li>
              <li>O script copia um JSON com os inscritos. Cole-o aqui:</li>
            </ol>
            <UTextarea v-model="eventLinkText" :rows="6" class="w-full font-mono text-xs" placeholder='{"source":"eventlink", ...}' />
            <p v-if="eventLinkMeta && !eventLinkMeta.emailsAvailable" class="text-warning">
              O EventLink não devolveu e-mails para este evento — apenas nomes serão importados.
            </p>
          </div>
        </template>
      </UTabs>

      <p v-if="error" class="mt-3 text-sm text-error">{{ error }}</p>
      <p v-else-if="preview.length" class="mt-3 text-sm">
        {{ preview.length }} jogador(es) encontrados — {{ preview.filter(p => p.email).length }} com e-mail.
      </p>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton variant="ghost" label="Cancelar" @click="() => { open = false }" />
        <UButton :disabled="!preview.length" icon="ic:round-person-add" :label="`Inscrever ${preview.length || ''}`" @click="confirm" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { eventLinkConsoleScript } from '~/domain/eventlinkSnippet'
import { parseEventLinkExport, parsePlayerList } from '~/domain/importers'
import type { NewPlayer } from '~/domain/tournament'

const emit = defineEmits<{ import: [players: NewPlayer[], eventLinkEventId?: string] }>()

const open = ref(false)
const csvText = ref('')
const eventLinkText = ref('')
const copied = ref(false)

const tabs = [
  { label: 'Lista / CSV', icon: 'ic:round-table-rows', slot: 'csv' as const },
  { label: 'EventLink', icon: 'ic:round-link', slot: 'eventlink' as const },
]

const eventLinkMeta = computed(() => {
  if (!eventLinkText.value.trim()) return null
  try { return parseEventLinkExport(eventLinkText.value) }
  catch { return null }
})

const error = computed(() => {
  if (!eventLinkText.value.trim()) return ''
  try { parseEventLinkExport(eventLinkText.value); return '' }
  catch (e) { return (e as Error).message }
})

const preview = computed<NewPlayer[]>(() => {
  if (eventLinkText.value.trim()) return eventLinkMeta.value?.players ?? []
  return parsePlayerList(csvText.value)
})

async function loadFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (file) csvText.value = await file.text()
}

async function copyScript() {
  await navigator.clipboard.writeText(eventLinkConsoleScript())
  copied.value = true
  setTimeout(() => { copied.value = false }, 2000)
}

function confirm() {
  emit('import', preview.value, eventLinkMeta.value?.eventId)
  csvText.value = ''
  eventLinkText.value = ''
  open.value = false
}
</script>
