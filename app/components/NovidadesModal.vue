<template>
  <UModal v-model:open="open" title="Novidades do Pareador" :description="descricao" :ui="{ content: 'sm:max-w-xl', description: 'pe-12' }">
    <template #body>
      <div class="novidades">
        <section v-for="n in avisos" :key="n.id" :class="{ 'is-lido': lida(n.id) }">
          <header>
            <h3>Novidades de {{ dataCurta(n.id) }}</h3>
            <span v-if="lida(n.id)" class="novidades__lido"><UIcon name="ic:round-check" class="size-4" /> Lido</span>
            <!-- Com um aviso só, o botão do rodapé basta. -->
            <!-- No celular, só o ícone, para caber ao lado da data. -->
            <UButton
              v-else-if="avisos.length > 1"
              size="sm"
              variant="outline"
              icon="ic:round-done"
              class="novidades__marcar"
              title="Marcar como lido"
              aria-label="Marcar como lido"
              @click="marcarLidas([n.id])"
            >
              <span class="novidades__rotulo">Marcar como lido</span>
            </UButton>
          </header>
          <ul>
            <li v-for="(item, i) in n.itens" :key="i"><strong>{{ item.titulo }}</strong> {{ item.texto }}</li>
          </ul>
        </section>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full flex-wrap justify-end gap-2">
        <UButton variant="ghost" :label="pendentes.length ? 'Ver depois' : 'Fechar'" @click="() => { open = false }" />
        <UButton
          v-if="pendentes.length"
          color="primary"
          icon="ic:round-done-all"
          :label="pendentes.length > 1 ? 'Marcar todos como lidos' : 'Marcar como lido'"
          @click="marcarTodos"
        />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
const cloud = useCloudSync()
const route = useRoute()
const { open, avisos, lidas, organizador, userId, carregar, marcarLidas, abrirNaoLidas } = useNovidades()

const lida = (id: string) => lidas.value.includes(id)
const pendentes = computed(() => avisos.value.filter(n => !lida(n.id)))
const descricao = computed(() => (pendentes.value.length
  ? 'Marque como lido para não ver de novo. O que você não marcar volta na próxima vez que abrir o site.'
  : 'Tudo lido por aqui.'))
const dataCurta = (id: string) => id.slice(0, 10).split('-').reverse().slice(0, 2).join('/')

function marcarTodos() {
  marcarLidas(pendentes.value.map(n => n.id))
  open.value = false
}

let pronto = false
/** Abre sozinha uma vez por conta a cada vez que o site é aberto (ou quando o organizador entra). */
let abertaPara: string | undefined
async function talvezAbrir() {
  // O telão não abre janela nenhuma: pode estar num projetor sem ninguém para fechar.
  if (!pronto || !organizador.value || route.meta.display === true) return
  const conta = cloud.enabled.value ? userId.value : 'local'
  if (!conta || abertaPara === conta) return
  abertaPara = conta
  await carregar()
  if (!open.value) abrirNaoLidas()
}

watch([organizador, userId, () => route.meta.display], () => { void talvezAbrir() })

onMounted(async () => {
  await cloud.whenReady()
  pronto = true
  void talvezAbrir()
})
</script>

<style scoped>
.novidades { display: grid; gap: 14px; font: 500 15px/1.5 var(--f-sans); }
/* Cada aviso numa caixa própria. */
.novidades section { padding: 14px 18px 16px; border: 2px solid var(--lilas); border-radius: 16px; background: var(--nevoa); }
.novidades header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
.novidades h3 { font: 700 13px/1.2 var(--f-sans); letter-spacing: .06em; text-transform: uppercase; color: var(--magia); }
.novidades ul { display: grid; gap: 10px; padding-left: 20px; list-style: disc; }
.novidades li::marker { color: var(--magia); }
.novidades__lido { display: inline-flex; align-items: center; gap: 4px; font: 600 12px/1 var(--f-sans); letter-spacing: .06em; text-transform: uppercase; color: var(--verde); }
.novidades section.is-lido { background: transparent; }
.is-lido ul { opacity: .6; }
@media (max-width: 720px) {
  .novidades section { padding: 12px 14px 14px; }
  .novidades header { flex-wrap: nowrap; }
  .novidades__marcar { flex-shrink: 0; justify-content: center; width: 40px; height: 40px; padding: 0; border-radius: 999px; }
  .novidades__rotulo { display: none; }
}
</style>
