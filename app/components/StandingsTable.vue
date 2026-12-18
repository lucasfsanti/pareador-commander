<template>
  <CgStandingsTable
    :title="title ?? 'Classificação'"
    :rows="standings"
    :columns="columns"
    :row-key="row => row.player.id"
    :dim="row => !!row.dropped"
    :podium="row => row.rank <= 3 && !row.dropped"
    :cut-after="cutLine"
  >
    <template #sub>
      <template v-if="final && playoffs">Campeão em 1º, depois a final, o vencedor da consolação e a consolação; em cada grupo: </template>
      <template v-else-if="final">Campeão em 1º, depois a final e o top cut; em cada grupo: </template>
      <template v-else>Ordem: </template>
      pontos → OW% → {{ placement ? '1º lugares' : 'vitórias' }} → sorteio
    </template>
    <template v-if="exportable" #actions>
      <UButton variant="outline" icon="ic:round-table-view" label="Exportar CSV" @click="emit('export')" />
    </template>
    <template #player="{ row }">
      <PlayerName :player="row.player">
        <template #tags>
          <UIcon v-if="row.player.id === championId" name="ic:round-emoji-events" class="champ" aria-label="Campeão" />
          <span v-if="finalists?.includes(row.player.id)" class="cg-tag cg-tag--dark">final</span>
          <span v-if="row.player.id === consolationWinner" class="cg-tag cg-tag--dark">consolação</span>
          <span v-if="row.byes" class="cg-tag cg-tag--dark">{{ row.byes > 1 ? `${row.byes} byes` : 'bye' }}</span>
          <span v-if="row.dropped" class="cg-tag cg-tag--line">drop</span>
        </template>
      </PlayerName>
    </template>
    <template #foot>
      <template v-if="final && playoffs">Pontos e {{ placement ? '1º-outros' : 'V-E-D' }} somam as finais. </template>
      <template v-else-if="final">Pontos e {{ placement ? '1º-outros' : 'V-E-D' }} somam o top cut (semifinais e final). </template>
      OW% = média do aproveitamento dos oponentes {{ playoffs ? 'nas rodadas 1 e 2' : 'no suíço' }}, com piso de {{ pct(floor, 0) }}. Byes somam pontos, mas não contam no OW%.
    </template>
  </CgStandingsTable>
</template>

<script setup lang="ts">
import type { CgColumn } from '@countergamehouse/components/app/types'
import type { Standing } from '~/domain/types'

const props = defineProps<{
  standings: Standing[]
  cutLine?: number
  championId?: string
  /** Quem jogou a final (sem o campeão), na classificação final. */
  finalists?: string[]
  /** Classificação final (campeão em 1º): muda a explicação da ordem. */
  final?: boolean
  /** Torneio no formato Playoffs: muda a explicação da ordem. */
  playoffs?: boolean
  /** Playoffs: quem venceu a mesa de consolação. */
  consolationWinner?: string
  floor: number
  placement?: boolean
  title?: string
  exportable?: boolean
}>()
const emit = defineEmits<{ export: [] }>()

const pct = (v: number, digits = 1) => `${(v * 100).toFixed(digits).replace('.', ',')}%`

/** Colunas do Commander; a tabela (bloco, corte, celular) é a do `@countergamehouse/components`. */
const columns = computed<CgColumn<Standing>[]>(() => [
  { key: 'pos', label: 'Pos', kind: 'pos', width: '64px', mobileWidth: '40px', value: r => String(r.rank).padStart(2, '0') },
  { key: 'player', label: 'Jogador · comandante', kind: 'player', width: 'minmax(260px, 1fr)', mobileWidth: 'minmax(0, 1fr)' },
  { key: 'ow', label: 'OW%', title: 'Aproveitamento médio dos oponentes no suíço', kind: 'num', width: '88px', value: r => pct(r.opponentWinRate) },
  {
    key: 'rec',
    label: props.placement ? '1º-outros' : 'V-E-D',
    title: props.placement ? '1º lugares - outras colocações' : 'Vitórias-Empates-Derrotas',
    kind: 'record',
    width: '96px',
    value: r => (props.placement ? `${r.wins}-${r.losses}` : `${r.wins}-${r.draws}-${r.losses}`),
  },
  { key: 'pts', label: 'Pts', kind: 'big', width: '64px', mobileWidth: '48px', value: r => r.points },
])
</script>

<style scoped>
.champ { width: 22px; height: 22px; color: var(--magia); flex: none; }
</style>
