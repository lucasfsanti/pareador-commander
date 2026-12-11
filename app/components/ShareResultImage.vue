<template>
  <UButton size="lg" :variant="variant" icon="ic:round-image" :label="label" @click="openModal" />

  <UModal v-model:open="open" title="Compartilhar resultado" description="Imagem da classificação final, pronta para o WhatsApp." :ui="{ content: 'sm:max-w-2xl' }">
    <template #body>
      <UFormField
        v-if="canSetPrize"
        label="Premiados"
        help="Torneio sem top cut: quantos jogadores premiam. A imagem marca a linha “Top N” depois deles; 0 = sem linha."
        class="prize"
      >
        <UInputNumber v-model="prizeTop" :min="0" :max="maxPrize" class="w-40" />
      </UFormField>
      <div class="shot">
        <img v-if="previewUrl" :src="previewUrl" :alt="`Classificação final de ${tournament.settings.name}`" class="shot__img" :class="{ 'shot__img--busy': generating }">
        <div v-else class="shot__wait">
          <UIcon name="ic:round-hourglass-top" class="size-6 animate-pulse" />
          <span>{{ failed ? 'Não foi possível gerar a imagem.' : 'Gerando a imagem…' }}</span>
        </div>
      </div>
      <p class="shot__note cg-muted">
        <template v-if="canShareFile">Toque em <b>Compartilhar</b> e escolha o WhatsApp.</template>
        <template v-else>No computador: <b>Copiar imagem</b> e cole (Ctrl+V) na conversa do WhatsApp Web, ou baixe o arquivo.</template>
        <template v-if="artsPending"> As artes dos comandantes ainda estão chegando; a imagem se atualiza sozinha.</template>
      </p>
    </template>
    <template #footer>
      <div class="flex w-full flex-wrap justify-end gap-2">
        <UButton variant="outline" icon="ic:round-download" label="Baixar PNG" :disabled="!file" @click="download" />
        <UButton v-if="canCopy" variant="outline" icon="ic:round-content-copy" label="Copiar imagem" :disabled="!file" @click="copy" />
        <UButton v-if="canShareFile" icon="ic:round-share" label="Compartilhar" :disabled="!file" @click="share" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { splitCommanders } from '~/domain/commanders'
import { resultImageData, resultImageFileName } from '~/domain/resultImage'
import { computeStandings, finishGroups } from '~/domain/standings'
import type { Tournament } from '~/domain/types'

/**
 * Botão "Compartilhar resultado" de um torneio encerrado: gera uma imagem da
 * classificação final (com o campeão e as artes dos comandantes) e abre a folha
 * de compartilhamento do celular (WhatsApp etc.). Sem ela, baixa ou copia a imagem.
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
/** Quantos premiam, por torneio, lembrado neste navegador. */
const PRIZE_KEY = 'pareador-commander:premiados:v1'
const cloud = useCloudSync()
const hasTopCut = computed(() => finishGroups(props.tournament).size > 0)
/** Só organizadores definem os premiados (sem o histórico online, o app é só do organizador). */
const canSetPrize = computed(() => !hasTopCut.value && (!cloud.enabled.value || cloud.isOrganizer.value))
const maxPrize = computed(() => Math.max(0, props.tournament.players.length - 1))
const prizeTop = ref(0)

function readPrizes(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(PRIZE_KEY) ?? '{}') as Record<string, number> }
  catch { return {} }
}
onMounted(() => {
  prizeTop.value = readPrizes()[props.tournament.id] ?? 0
})
watch(prizeTop, (n) => {
  const id = props.tournament.id
  const all = Object.fromEntries(Object.entries(readPrizes()).filter(([k]) => k !== id))
  if (n) all[id] = n
  try { localStorage.setItem(PRIZE_KEY, JSON.stringify(all)) }
  catch { /* sem espaço: vale só nesta visita */ }
})
const data = computed(() => resultImageData(props.tournament, standings.value, props.url, { prizeTop: canSetPrize.value ? prizeTop.value : 0 }))

// Busca no Scryfall as artes que ainda não estão no cache; a imagem é refeita quando elas chegam.
const commanderNames = computed(() => [...new Set(props.tournament.players.flatMap(p => splitCommanders(p.commander)))])
const arts = useCommanderArt(commanderNames)
const artsPending = computed(() => open.value && arts.value.some(a => !a.info))
const artsKey = computed(() => arts.value.map(a => `${a.key}:${a.info?.artUrl ?? ''}:${a.focus.fx.toFixed(3)},${a.focus.fy.toFixed(3)}`).join('|'))

const canShareFile = ref(false)
const canCopy = ref(false)
onMounted(() => {
  canCopy.value = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write
  try {
    const probe = new File([new Blob()], 'teste.png', { type: 'image/png' })
    canShareFile.value = !!navigator.canShare?.({ files: [probe] })
  }
  catch {
    canShareFile.value = false
  }
})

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

async function share() {
  if (!file.value) return
  try {
    await navigator.share({ files: [file.value], title: props.tournament.settings.name, text: caption.value })
  }
  catch (e) {
    if ((e as Error).name === 'AbortError') return
    toast.add({ title: 'Não foi possível compartilhar', description: 'Baixe a imagem e envie pelo WhatsApp.', color: 'error' })
  }
}

function download() {
  if (!file.value) return
  const a = document.createElement('a')
  a.href = previewUrl.value
  a.download = file.value.name
  a.click()
}

async function copy() {
  if (!file.value) return
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': file.value })])
    toast.add({ title: 'Imagem copiada', description: 'Cole na conversa do WhatsApp.', color: 'success' })
  }
  catch {
    toast.add({ title: 'Não foi possível copiar', description: 'Baixe a imagem e envie pelo WhatsApp.', color: 'error' })
  }
}
</script>

<style scoped>
.prize { margin-bottom: 14px; }
.shot { display: flex; justify-content: center; max-height: 62vh; overflow: auto; border-radius: 16px; background: var(--nevoa); }
.shot__img { display: block; width: 100%; height: auto; transition: opacity .2s; }
.shot__img--busy { opacity: .6; }
.shot__wait { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; min-height: 260px; font: 500 15px/1.4 var(--f-sans); color: var(--tinta-2); }
.shot__note { margin-top: 12px; }
</style>
