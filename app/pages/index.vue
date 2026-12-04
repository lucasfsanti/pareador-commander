<template>
  <div class="cg-inner">
    <section class="cg-hero">
      <div class="cg-hero__main">
        <div class="cg-hero__chips">
          <span class="cg-chip cg-chip--y">Commander · cEDH ou casual</span>
        </div>
        <h1 class="cg-h1">Torneios</h1>
        <p class="cg-lede cg-hero__lede">
          Inscreva os jogadores com as listas, pareie as mesas e rode o timer do Time Walk no telão.
        </p>
      </div>
      <div class="cg-hero__acts">
        <label class="restore">
          <input type="file" accept="application/json,.json" class="sr-only" @change="importFile">
          <UButton as="span" size="lg" variant="outline" icon="ic:round-restore" label="Restaurar backup" />
        </label>
        <UButton to="/novo" size="xl" icon="ic:round-add" label="Novo torneio" />
      </div>
    </section>

    <TagFilter v-model:selected="tagFilter.selected.value" v-model:match-all="tagFilter.matchAll.value" :tags="availableTags" />

    <div v-if="!tournaments.length" class="cg-block cg-block__body empty">
      <p class="cg-h3">Nenhum torneio ainda</p>
      <p class="cg-muted">Crie um novo para inscrever jogadores com suas listas, parear as mesas e rodar o timer do Time Walk.</p>
    </div>
    <div v-else-if="!shown.length" class="cg-block cg-block__body empty">
      <p class="cg-h3">Nenhum torneio {{ tagFilter.phrase.value }}</p>
      <UButton class="self-start" label="Ver todos" @click="tagFilter.clear" />
    </div>

    <div class="list">
      <NuxtLink v-for="t in pager.pageItems" :key="t.id" :to="`/torneio/${t.id}`" class="cg-block cg-block--md card">
        <div class="card__head">
          <span class="cg-chip" :class="t.status === 'finished' ? 'cg-chip--dark' : 'cg-chip--y'">{{ STATUS_LABEL[t.status] }}</span>
          <span class="cg-muted cg-num">{{ formatDate(t.settings.date) }}</span>
        </div>
        <h2 class="cg-h2 card__name">{{ t.settings.name }}</h2>
        <TournamentTags v-if="t.settings.tags?.length" :tags="t.settings.tags" class="card__tags" />
        <p class="cg-muted card__meta">
          {{ t.players.length }} jogadores<template v-if="t.rounds.length"> · {{ t.rounds[t.rounds.length - 1]!.label }}</template>
        </p>
        <div v-if="t.championId" class="card__champ">
          <PlayerName :player="t.players.find(p => p.id === t.championId)" size="sm">
            <template #tags><UIcon name="ic:round-emoji-events" class="size-5 text-magia" aria-label="Campeão" /></template>
          </PlayerName>
        </div>
      </NuxtLink>
    </div>

    <ListPager v-model:page="pager.page" :total="pager.total" :page-size="pager.pageSize" standalone />

    <p class="cg-on-casa-muted note">
      <template v-if="cloud.enabled.value && cloud.isOrganizer.value">
        Os torneios ficam salvos neste navegador e são enviados ao <NuxtLink to="/eventos" class="underline">histórico online</NuxtLink>
        automaticamente (sem internet, quando a conexão voltar). Para continuar um torneio em outro computador, abra-o pela página dele em Eventos.
      </template>
      <template v-else-if="cloud.enabled.value">
        Os dados ficam salvos apenas neste navegador até um organizador <NuxtLink to="/conta" class="underline">entrar</NuxtLink>;
        aí os torneios passam a ser enviados ao histórico online.
      </template>
      <template v-else>
        Os dados ficam salvos apenas neste navegador (localStorage). Use “Exportar backup” nas regras do torneio para guardar ou levar para outro computador.
      </template>
    </p>
  </div>
</template>

<script setup lang="ts">
import { collectTags } from '~/domain/tags'

const { tournaments, importBackup } = useTournaments()
const cloud = useCloudSync()
const tagFilter = useTagFilter()
const catalog = useTagCatalog()
/** Toda tag já usada, mesmo sem torneio (excluído) — o filtro mostra a lista vazia. */
const availableTags = computed(() => collectTags([catalog.tags.value, ...tournaments.value.map(t => t.settings.tags)]))
const shown = computed(() => tournaments.value.filter(t => tagFilter.matches(t.settings.tags)))
const pager = reactive(usePaged(shown, 12))

// Com o histórico online, quem não organiza (e não tem torneios neste navegador) vai direto para os eventos.
watchEffect(() => {
  if (cloud.enabled.value && cloud.ready.value && !cloud.isOrganizer.value && !tournaments.value.length) navigateTo('/eventos', { replace: true })
})
const toast = useToast()

async function importFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    const t = importBackup(await file.text())
    toast.add({ title: 'Backup restaurado', description: t.settings.name, color: 'success' })
  }
  catch (e) {
    toast.add({ title: 'Não foi possível restaurar', description: (e as Error).message, color: 'error' })
  }
}
</script>

<style scoped>
.restore { cursor: pointer; }
.empty { display: flex; flex-direction: column; gap: 8px; }
.list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 22px; }
.card { display: flex; flex-direction: column; transition: transform .1s, box-shadow .1s; }
.card:hover { transform: translateY(-2px); box-shadow: 0 9px 0 var(--dark); }
.card__head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 18px 22px 0; }
.card__name { padding: 14px 22px 0; }
.card__tags { padding: 8px 22px 0; }
.card__meta { padding: 8px 22px 18px; }
.card__champ { display: flex; margin-top: auto; border-top: 2px solid var(--lilas); }
.note { font: 500 13px/1.5 var(--f-sans); }
</style>
