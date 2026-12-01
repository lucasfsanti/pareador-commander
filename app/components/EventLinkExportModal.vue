<template>
  <UModal v-model:open="open" title="Exportar para o EventLink" :ui="{ content: 'sm:max-w-2xl' }">
    <UButton icon="ic:round-ios-share" variant="outline" label="Exportar para EventLink" :disabled="!players.length" />

    <template #body>
      <div class="space-y-4 text-sm">
        <p>
          Gera a <strong>lista de convidados</strong> que o EventLink aceita ao criar um evento:
          um arquivo .CSV com o <strong>e-mail da Wizards Account</strong> ou o <strong>nome de exibição</strong>
          de cada jogador na primeira coluna.
        </p>

        <URadioGroup v-model="identifier" :items="options" variant="card" :ui="{ fieldset: 'grid gap-2 sm:grid-cols-2', item: 'w-full' }" />

        <ul class="space-y-1">
          <li><strong>{{ players.length }}</strong> jogadores ativos serão exportados.</li>
          <li v-if="identifier === 'email-first'">
            {{ withEmail }} com e-mail · {{ players.length - withEmail }} irão pelo nome
            <span v-if="players.length - withEmail" class="opacity-70">(entram como convidados sem conta, se o EventLink aceitar o nome)</span>
          </li>
        </ul>

        <ol class="list-decimal ps-5 space-y-1">
          <li>No <a class="underline" href="https://eventlink.wizards.com" target="_blank" rel="noopener">EventLink</a>, crie o evento normalmente.</li>
          <li>Na etapa de jogadores, use a opção de <strong>enviar lista de convidados (.CSV)</strong> e escolha o arquivo baixado.</li>
          <li>Confira os recusados: e-mails que não têm Wizards Account e linhas repetidas são ignorados pelo EventLink — adicione essas pessoas pelo nome ou como convidado.</li>
        </ol>

        <UAlert
          color="info"
          variant="subtle"
          icon="ic:round-info"
          description="O EventLink não tem API pública para inscrever jogadores automaticamente; o envio do arquivo é feito por você na tela do EventLink. Os pareamentos e resultados do torneio continuam sendo feitos aqui."
        />
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton variant="ghost" label="Fechar" @click="() => { open = false }" />
        <UButton icon="ic:round-download" label="Baixar CSV para o EventLink" @click="download" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { eventLinkInviteCsv, type EventLinkIdentifier } from '~/domain/exporters'
import type { Player } from '~/domain/types'

const props = defineProps<{ players: Player[]; fileBase: string }>()

const open = ref(false)
const identifier = ref<EventLinkIdentifier>('email-first')
const withEmail = computed(() => props.players.filter(p => p.email?.trim()).length)

const options = [
  { value: 'email-first', label: 'E-mail (recomendado)', description: 'Usa o e-mail quando houver; senão, o nome. Vincula o jogador à conta Wizards dele.' },
  { value: 'name', label: 'Só nomes', description: 'Todos entram pelo nome de exibição.' },
]

function download() {
  downloadFile(`${props.fileBase}-eventlink.csv`, eventLinkInviteCsv(props.players, identifier.value), 'text/csv')
}
</script>
