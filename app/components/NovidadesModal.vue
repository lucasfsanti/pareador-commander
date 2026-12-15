<template>
  <CgNoticesModal v-model:open="open" title="Novidades do Pareador" :avisos="avisos" :lidas="lidas" @read="marcarLidas" />
</template>

<script setup lang="ts">
/**
 * Novidades do pareador: a janela é o `CgNoticesModal` do
 * `@countergamehouse/components`; aqui ficam os avisos (`useNovidades`), os
 * lidos por conta e quando ela abre sozinha.
 */
const cloud = useCloudSync()
const route = useRoute()
const { open, avisos, lidas, organizador, userId, carregar, marcarLidas, abrirNaoLidas } = useNovidades()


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
