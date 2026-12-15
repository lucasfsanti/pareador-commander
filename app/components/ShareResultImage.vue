<template>
  <UButton size="lg" :variant="variant" icon="ic:round-image" :label="label" @click="openModal" />

  <CgShareImageModal
    v-model:open="open"
    title="Compartilhar resultado"
    description="Imagem da classificação final, pronta para o WhatsApp."
    :file="file"
    :preview-url="previewUrl"
    :alt="`Classificação final de ${tournament.settings.name}`"
    :generating="generating"
    :failed="failed"
    :share-title="tournament.settings.name"
    :caption="caption"
  >
    <template v-if="canSetPrize" #before>
      <UFormField
        label="Premiados"
        help="Torneio sem top cut: quantos jogadores premiam. A imagem marca a linha “Top N” depois deles; 0 = sem linha."
        class="prize"
      >
        <UInputNumber v-model="prizeTop" :min="0" :max="maxPrize" class="w-40" />
      </UFormField>
    </template>
    <template v-if="artsPending" #note> As artes dos comandantes ainda estão chegando; a imagem se atualiza sozinha.</template>
  </CgShareImageModal>
</template>

<script setup lang="ts">
import { splitCommanders } from '~/domain/commanders'
import { resultImageData, resultImageFileName } from '~/domain/resultImage'
import { computeStandings, finishGroups } from '~/domain/standings'
import type { Tournament } from '~/domain/types'
import { readPrizeTop, writePrizeTop } from '~/utils/prizeTop'

/**
 * Botão "Compartilhar resultado" de um torneio encerrado: gera uma imagem da
 * classificação final (com o campeão e as artes dos comandantes) e abre o
 * `CgShareImageModal` do `@countergamehouse/components` (Compartilhar, Copiar,
 * Baixar). O desenho da imagem é do Commander e fica aqui.
 */
const props = withDefaults(defineProps<{
  tournament: Tournament
  /** Link da página pública, que vai na imagem e na legenda. */
  url?: string
  label?: string
  variant?: 'solid' | 'outline'
}>(), { url: undefined, label: 'Compartilhar resultado', variant: 'solid' })

const toast = useToast()
const open = ref(false)
const generating = ref(false)
const failed = ref(false)
const file = shallowRef<File | null>(null)
const previewUrl = ref('')

const standings = computed(() => computeStandings(props.tournament))

// ---------- premiados (torneio sem top cut) ----------
const hasTopCut = computed(() => finishGroups(props.tournament).size > 0)
/** A imagem só é gerada na página de organizador; lá ele define os premiados. */
const canSetPrize = computed(() => !hasTopCut.value)
const maxPrize = computed(() => Math.max(0, props.tournament.players.length - 1))
const prizeTop = ref(0)

// Quantos premiam, por torneio, lembrado neste navegador (o telão usa o mesmo número).
onMounted(() => {
  prizeTop.value = readPrizeTop(props.tournament.id)
})
watch(prizeTop, n => writePrizeTop(props.tournament.id, n))
const data = computed(() => resultImageData(props.tournament, standings.value, props.url, { prizeTop: canSetPrize.value ? prizeTop.value : 0 }))

// Busca no Scryfall as artes que ainda não estão no cache; a imagem é refeita quando elas chegam.
const commanderNames = computed(() => [...new Set(props.tournament.players.flatMap(p => splitCommanders(p.commander)))])
const arts = useCommanderArt(commanderNames)
const artsPending = computed(() => open.value && arts.value.some(a => !a.info))
const artsKey = computed(() => arts.value.map(a => `${a.key}:${a.info?.artUrl ?? ''}:${a.focus.fx.toFixed(3)},${a.focus.fy.toFixed(3)}`).join('|'))

let version = 0
async function generate() {
  const mine = ++version
  generating.value = true
  failed.value = false
  try {
    let blob: Blob
    try {
      blob = await canvasToPng(await renderResultImage(data.value, { artOf: commanderArtFor }))
    }
    catch {
      // Navegador recusou exportar com as artes de outro domínio: sai sem elas.
      blob = await canvasToPng(await renderResultImage(data.value, { withArt: false }))
    }
    if (mine !== version) return
    file.value = new File([blob], resultImageFileName(props.tournament), { type: 'image/png' })
    if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = URL.createObjectURL(blob)
  }
  catch (e) {
    if (mine !== version) return
    failed.value = true
    toast.add({ title: 'Não foi possível gerar a imagem', description: (e as Error).message, color: 'error' })
  }
  finally {
    if (mine === version) generating.value = false
  }
}

function openModal() {
  open.value = true
  void generate()
}

let regen: ReturnType<typeof setTimeout> | undefined
watch([artsKey, data], () => {
  if (!open.value) return
  clearTimeout(regen)
  regen = setTimeout(generate, 600)
})
onBeforeUnmount(() => {
  clearTimeout(regen)
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
})

const caption = computed(() => {
  const champion = data.value.champion ? `\n🏆 Campeão: ${data.value.champion.name}${data.value.champion.commanderText ? ` (${data.value.champion.commanderText})` : ''}` : ''
  return `${props.tournament.settings.name} · resultado final${champion}${props.url ? `\n${props.url}` : ''}`
})
</script>

<style scoped>
.prize { margin-bottom: 14px; }
</style>
