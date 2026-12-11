<template>
  <section class="cg-block standings">
    <div class="cg-block__head">
      <div>
        <h2 class="cg-h2">{{ title ?? 'Classificação' }}</h2>
        <p class="cg-muted standings__sub">
          <template v-if="final">Campeão em 1º, depois a final e o top cut; em cada grupo: </template>
          <template v-else>Ordem: </template>
          pontos → OW% → {{ placement ? '1º lugares' : 'vitórias' }} → sorteio
        </p>
      </div>
      <UButton v-if="exportable" variant="outline" icon="ic:round-table-view" label="Exportar CSV" @click="emit('export')" />
    </div>

    <div class="standings__scroll">
      <div class="cols" role="row">
        <span>Pos</span>
        <span>Jogador · comandante</span>
        <span title="Aproveitamento médio dos oponentes no suíço">OW%</span>
        <span :title="placement ? '1º lugares - outras colocações' : 'Vitórias-Empates-Derrotas'">{{ placement ? '1º-outros' : 'V-E-D' }}</span>
        <span>Pts</span>
      </div>
      <p v-if="!standings.length" class="cg-block__body cg-muted">Ninguém inscrito ainda.</p>
      <template v-for="row in standings" :key="row.player.id">
        <div class="srow" :class="{ 'srow--drop': row.dropped }" role="row">
          <span class="pos" :class="{ 'pos--podium': row.rank <= 3 && !row.dropped }">{{ String(row.rank).padStart(2, '0') }}</span>
          <PlayerName :player="row.player">
            <template #tags>
              <UIcon v-if="row.player.id === championId" name="ic:round-emoji-events" class="champ" aria-label="Campeão" />
              <span v-if="finalists?.includes(row.player.id)" class="cg-tag cg-tag--dark">final</span>
              <span v-if="row.byes" class="cg-tag cg-tag--dark">{{ row.byes > 1 ? `${row.byes} byes` : 'bye' }}</span>
              <span v-if="row.dropped" class="cg-tag cg-tag--line">drop</span>
            </template>
          </PlayerName>
          <span class="ow">{{ pct(row.opponentWinRate) }}</span>
          <span class="rec">{{ placement ? `${row.wins}-${row.losses}` : `${row.wins}-${row.draws}-${row.losses}` }}</span>
          <span class="pts">{{ row.points }}</span>
        </div>
        <div v-if="cutLine && row.rank === cutLine && row.rank < standings.length" class="cut" role="separator">
          <span class="cg-sticker">Top {{ cutLine }}</span>
        </div>
      </template>
    </div>

    <p class="cg-block__foot">
      <template v-if="final">Pontos e {{ placement ? '1º-outros' : 'V-E-D' }} somam o top cut (semifinais e final). </template>
      OW% = média do aproveitamento dos oponentes no suíço, com piso de {{ pct(floor, 0) }}. Byes somam pontos, mas não contam no OW%.
    </p>
  </section>
</template>

<script setup lang="ts">
import type { Standing } from '~/domain/types'

defineProps<{
  standings: Standing[]
  cutLine?: number
  championId?: string
  /** Quem jogou a final (sem o campeão), na classificação final. */
  finalists?: string[]
  /** Classificação final (campeão em 1º): muda a explicação da ordem. */
  final?: boolean
  floor: number
  placement?: boolean
  title?: string
  exportable?: boolean
}>()
const emit = defineEmits<{ export: [] }>()

const pct = (v: number, digits = 1) => `${(v * 100).toFixed(digits).replace('.', ',')}%`
</script>

<style scoped>
.standings__sub { margin-top: 6px; }
.standings__scroll { overflow-x: auto; }
.cols, .srow { display: grid; grid-template-columns: 64px minmax(260px, 1fr) 88px 96px 64px; align-items: center; column-gap: 16px; padding: 0 24px; min-width: 680px; }
.cols { height: 46px; background: var(--dark); color: var(--claro-2); font: 600 12px/1 var(--f-sans); letter-spacing: .17em; text-transform: uppercase; }
.cols span:last-child { text-align: right; }
.srow { min-height: 76px; border-bottom: 2px solid var(--lilas); }
.srow > :deep(.pn) { align-self: stretch; margin: 0 -8px; }
.srow--drop { opacity: .5; }
.pos { font: 400 34px/1 var(--f-display); font-variant-numeric: tabular-nums; }
.pos--podium { color: transparent; -webkit-text-stroke: 2px var(--magia); }
.rec { font: 600 16px/1 var(--f-num); font-variant-numeric: tabular-nums; }
.ow { font: 600 15px/1 var(--f-num); font-variant-numeric: tabular-nums; }
.pts { font: 400 38px/1 var(--f-display); text-align: right; font-variant-numeric: tabular-nums; }
.champ { width: 22px; height: 22px; color: var(--magia); flex: none; }
.cut { position: relative; height: 0; min-width: 680px; border-top: 4px solid var(--amarelo); box-shadow: 0 -2px 0 var(--dark), 0 2px 0 var(--dark); z-index: 2; }
.cut .cg-sticker { position: absolute; right: 120px; top: -19px; }
@media (max-width: 720px) {
  .cols, .srow, .cut { min-width: 0; }
  .cols, .srow { grid-template-columns: 40px minmax(0, 1fr) 48px; column-gap: 10px; padding: 0 14px; }
  .cols span:nth-child(n+3):not(:last-child),
  .rec, .ow { display: none; }
  .pos { font-size: 26px; }
  .pts { font-size: 30px; }
  .cut .cg-sticker { right: 16px; }
}
</style>
