<template>
  <UModal v-model:open="open" :title="titulo" description="O que mudou desde a sua última visita." :ui="{ content: 'sm:max-w-xl' }">
    <template #body>
      <div class="novidades">
        <section v-for="n in avisos" :key="n.id">
          <h3 v-if="avisos.length > 1">{{ n.titulo }} · {{ dataCurta(n.id) }}</h3>
          <ul>
            <li v-for="(item, i) in n.itens" :key="i"><strong>{{ item.titulo }}</strong> {{ item.texto }}</li>
          </ul>
        </section>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end">
        <UButton color="primary" label="Entendi" @click="() => { open = false }" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { NOVIDADES, novidadesNaoVistas, ultimaNovidade } from '~/domain/novidades'

/** Guarda o id do aviso mais recente já mostrado neste navegador. */
const STORAGE_KEY = 'pareador-commander:novidades-vistas'

const cloud = useCloudSync()
const route = useRoute()
const { open, avisos } = useNovidades()

const titulo = computed(() => (avisos.value.length === 1 ? avisos.value[0]!.titulo : 'Novidades do Pareador'))
const dataCurta = (id: string) => id.slice(0, 10).split('-').reverse().slice(0, 2).join('/')

/** Sem histórico online o app é só do organizador; com ele, só quem tem o papel vê o aviso. */
const organizador = computed(() => !cloud.enabled.value || cloud.isOrganizer.value)

function marcarVisto() {
  const id = ultimaNovidade(NOVIDADES)
  if (id) localStorage.setItem(STORAGE_KEY, id)
}

let pronto = false
function talvezAbrir() {
  // O telão não abre janela nenhuma: pode estar num projetor sem ninguém para fechar.
  if (!pronto || open.value || !organizador.value || route.meta.display === true) return
  const novos = novidadesNaoVistas(NOVIDADES, localStorage.getItem(STORAGE_KEY))
  if (!novos.length) return
  avisos.value = novos
  open.value = true
}

watch(open, (aberto) => { if (!aberto) marcarVisto() })
watch([organizador, () => route.meta.display], talvezAbrir)

onMounted(async () => {
  await cloud.whenReady()
  pronto = true
  talvezAbrir()
})
</script>

<style scoped>
.novidades { display: grid; gap: 18px; font: 500 15px/1.5 var(--f-sans); }
.novidades h3 { margin-bottom: 8px; font: 700 13px/1.2 var(--f-sans); letter-spacing: .06em; text-transform: uppercase; color: var(--magia); }
.novidades ul { display: grid; gap: 10px; padding-left: 20px; list-style: disc; }
.novidades li::marker { color: var(--magia); }
</style>
