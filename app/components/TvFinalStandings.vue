<template>
  <section class="tvfinal" :class="`tvfinal--${columns}`" :style="{ '--rows': rowsPerColumn }">
    <aside v-if="columns === 1 && champion" class="tvfinal__champ">
      <p class="cg-kicker tvfinal__kicker">Campeão</p>
      <div class="cg-block tvchamp">
        <div class="tvchamp__trophy"><UIcon name="ic:round-emoji-events" /></div>
        <PlayerName :player="champion.player" size="lg" class="tvchamp__name" />
        <dl class="tvchamp__stats">
          <div><dt>Pts</dt><dd>{{ champion.points }}</dd></div>
          <div><dt>{{ recordLabel }}</dt><dd>{{ record(champion) }}</dd></div>
          <div><dt>OW%</dt><dd>{{ pct(champion.opponentWinRate) }}</dd></div>
        </dl>
      </div>
      <p class="tvfinal__summary">{{ summary }}</p>
    </aside>

    <div class="tvfinal__cols">
      <div v-for="(col, c) in split" :key="c" class="tvcol">
        <div class="cg-block tvst" :class="{ 'tvst--cut-end': cutLine && col.at(-1)?.rank === cutLine && cutLine < standings.length }">
        <div class="tvst__cols">
          <span>Pos</span>
          <span>Jogador · comandante</span>
          <span title="Aproveitamento médio dos oponentes no suíço">OW%</span>
          <span>{{ recordLabel }}</span>
          <span>Pts</span>
        </div>
        <ol class="tvst__rows">
          <li
            v-for="(row, i) in col"
            :key="row.player.id"
            class="tvst__row"
            :class="{
              'tvst__row--champ': row.player.id === championId,
              'tvst__row--drop': row.dropped,
            }"
          >
            <span class="tvst__pos" :class="{ 'tvst__pos--podium': row.rank <= 3 && !row.dropped }">{{ String(row.rank).padStart(2, '0') }}</span>
            <PlayerName :player="row.player" size="tv">
              <template #tags>
                <UIcon v-if="row.player.id === championId" name="ic:round-emoji-events" class="tvst__champ" aria-label="Campeão" />
                <span v-if="finalistIds.includes(row.player.id)" class="cg-tag cg-tag--dark">final</span>
                <span v-if="row.byes" class="cg-tag cg-tag--dark">{{ row.byes > 1 ? `${row.byes} byes` : 'bye' }}</span>
                <span v-if="row.dropped" class="cg-tag cg-tag--line">drop</span>
              </template>
            </PlayerName>
            <span class="tvst__ow">{{ pct(row.opponentWinRate) }}</span>
            <span class="tvst__rec">{{ record(row) }}</span>
            <span class="tvst__pts">{{ row.points }}</span>
            <span
              v-if="cutLine && row.rank === cutLine && row.rank < standings.length && i < col.length - 1"
              class="tvst__cut"
              role="separator"
            >
              <span class="cg-sticker">Top {{ cutLine }}</span>
            </span>
          </li>
        </ol>
        </div>
        <!-- O corte cai no fim da coluna: a linha é a borda de baixo e o selo fica logo abaixo. -->
        <span v-if="cutLine && col.at(-1)?.rank === cutLine && cutLine < standings.length" class="cg-sticker tvcol__cut" role="separator">Top {{ cutLine }}</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { splitIntoColumns } from '~/domain/resultImage'
import { tvColumns } from '~/domain/telao'
import { finalCutLine, finalistIds as finalistIdsOf, finalStandings, finishGroups } from '~/domain/standings'
import type { Standing, Tournament } from '~/domain/types'
import { readPrizeTop } from '~/utils/prizeTop'

/**
 * Classificação final no telão (torneio encerrado). Em duas colunas, a
 * primeira com a metade de cima; com poucos jogadores, uma coluna só com o
 * campeão em destaque ao lado. As linhas dividem a altura da tela.
 */
const props = defineProps<{
  tournament: Tournament
  /** Força 1 ou 2 colunas; sem isso, decide pelo número de jogadores. */
  forceColumns?: 1 | 2
}>()

const standings = computed(() => finalStandings(props.tournament))
const championId = computed(() => props.tournament.championId)
const champion = computed(() => standings.value.find(s => s.player.id === championId.value))
const finalistIds = computed(() => finalistIdsOf(props.tournament))
const placement = computed(() => props.tournament.settings.scoring.type === 'placement')
const recordLabel = computed(() => (placement.value ? '1º-outros' : 'V-E-D'))

/** Com top cut: quem jogou o top cut. Sem top cut: os premiados definidos na imagem de resultado (neste navegador). */
const prizeTop = ref(0)
onMounted(() => { prizeTop.value = readPrizeTop(props.tournament.id) })
const cutLine = computed(() => {
  const n = finalCutLine(props.tournament) ?? (finishGroups(props.tournament).size ? 0 : prizeTop.value)
  return n > 0 && n < standings.value.length ? n : undefined
})

const columns = computed(() => props.forceColumns ?? tvColumns(standings.value.length))
const split = computed(() => splitIntoColumns(standings.value, columns.value))
const rowsPerColumn = computed(() => Math.max(1, split.value[0]?.length ?? 1))

const summary = computed(() => {
  const t = props.tournament
  const swiss = t.rounds.filter(r => r.stage === 'swiss').length
  const top = finishGroups(t).size
  return [
    `${t.players.length} jogadores`,
    `${swiss} ${swiss === 1 ? 'rodada' : 'rodadas'}`,
    top ? `top ${top}` : '',
  ].filter(Boolean).join(' · ')
})

const record = (s: Standing) => (placement.value ? `${s.wins}-${s.losses}` : `${s.wins}-${s.draws}-${s.losses}`)
const pct = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`
</script>


<style scoped>
.tvfinal { min-height: 100%; display: grid; gap: 36px; }
.tvfinal--1 { grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); }
.tvfinal--2 { grid-template-columns: minmax(0, 1fr); }

/* Campeão (só na versão de uma coluna) */
.tvfinal__champ { display: flex; flex-direction: column; justify-content: center; gap: 18px; min-width: 0; }
.tvfinal__kicker { color: var(--amarelo); font-size: clamp(13px, 1.1vw, 22px); }
.tvchamp { position: relative; border-color: #000; box-shadow: 0 8px 0 #000; overflow: visible; }
.tvchamp > :deep(.pn) { border-radius: 33px 33px 0 0; overflow: hidden; min-height: clamp(120px, 14vw, 260px); padding: 24px 28px 28px; align-items: flex-end; }
.tvchamp :deep(.pn__name) { font-size: clamp(34px, 4.4vw, 88px); line-height: 1; white-space: normal; }
/* Nome do campeão quebra em linhas em vez de cortar. */
.tvchamp :deep(.pn__nm) { overflow: visible; overflow-wrap: anywhere; }
.tvchamp :deep(.pn__cmd) { font-size: clamp(14px, 1.2vw, 24px); margin-top: 8px; }
.tvchamp :deep(.pn--art .pn__txt) { max-width: 75%; }
.tvchamp__trophy { position: absolute; z-index: 3; top: -28px; right: 28px; width: clamp(56px, 4.6vw, 88px); aspect-ratio: 1; display: grid; place-items: center; border-radius: 50%; background: var(--amarelo); border: 3px solid #000; box-shadow: 0 5px 0 #000; color: var(--dark); }
.tvchamp__trophy :deep(svg), .tvchamp__trophy :deep(span) { width: 56%; height: 56%; }
.tvchamp__stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 0; border-top: 3px solid #000; background: var(--amarelo); border-radius: 0 0 33px 33px; }
.tvchamp__stats > div { padding: 14px 22px 16px; }
.tvchamp__stats > div + div { border-left: 2px solid rgba(0, 0, 0, .25); }
.tvchamp__stats dt { font: 700 clamp(10px, .7vw, 14px)/1 var(--f-num); letter-spacing: .14em; text-transform: uppercase; color: var(--tinta-2); }
.tvchamp__stats dd { margin: 6px 0 0; font: 400 clamp(24px, 2.4vw, 48px)/1 var(--f-display); font-variant-numeric: tabular-nums; }
.tvfinal__summary { margin: 0; font: 600 clamp(13px, 1vw, 20px)/1.2 var(--f-sans); letter-spacing: .14em; text-transform: uppercase; color: var(--claro-2); }

/* Tabela */
.tvfinal__cols { min-height: 0; display: grid; gap: 28px; }
.tvfinal--2 .tvfinal__cols { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.tvst { display: flex; flex-direction: column; border-radius: 24px; border-color: #000; box-shadow: 0 6px 0 #000; }
.tvst__cols, .tvst__row {
  display: grid;
  grid-template-columns: var(--c-pos) minmax(0, 1fr) var(--c-ow) var(--c-rec) var(--c-pts);
  align-items: center;
  column-gap: 14px;
  padding: 0 20px;
}
.tvst { --c-pos: clamp(44px, 3.6vw, 76px); --c-ow: clamp(60px, 4.6vw, 96px); --c-rec: clamp(60px, 4.6vw, 96px); --c-pts: clamp(44px, 3.4vw, 72px); }
.tvst__cols { flex: none; height: clamp(34px, 2.6vw, 50px); background: var(--dark); color: var(--claro-2); font: 600 clamp(10px, .65vw, 14px)/1 var(--f-sans); letter-spacing: .17em; text-transform: uppercase; }
.tvst__cols span:nth-child(n+3) { text-align: right; }

.tvst__rows { flex: 1; min-height: 0; list-style: none; margin: 0; padding: 0; display: grid; grid-template-rows: repeat(var(--rows), minmax(30px, 1fr)); }
/* Cada linha é um contêiner: o texto acompanha a altura que a linha ganhou. */
.tvst__row { position: relative; container-type: size; min-height: 0; border-bottom: 2px solid var(--lilas); }
.tvst__row:last-child { border-bottom: 0; }
.tvst__row > :deep(.pn) { align-self: stretch; margin: 0 -8px; min-height: 0; padding-top: 0; padding-bottom: 0; }
.tvst__row :deep(.pn__name) { font-size: clamp(12px, min(36cqh, 1.6vw), 34px); }
.tvst__row :deep(.pn--art .pn__txt) { max-width: 80%; }
.tvst__row :deep(.pn__cmd) { font-size: clamp(9px, min(19cqh, .9vw), 18px); }
.tvst__row :deep(.cg-tag) { height: clamp(14px, 30cqh, 24px); font-size: clamp(8px, 14cqh, 12px); }
.tvst__row--champ { background: var(--amarelo); }
.tvst__row--drop { opacity: .5; }

.tvst__pos { font: 400 clamp(18px, min(54cqh, 2.6vw), 52px)/1 var(--f-display); font-variant-numeric: tabular-nums; }
.tvst__pos--podium { color: transparent; -webkit-text-stroke: 2px var(--magia); }
.tvst__row--champ .tvst__pos--podium { -webkit-text-stroke-color: var(--dark); }
.tvst__ow, .tvst__rec { text-align: right; font: 600 clamp(12px, min(26cqh, 1.05vw), 22px)/1 var(--f-num); font-variant-numeric: tabular-nums; }
.tvst__pts { text-align: right; font: 400 clamp(18px, min(56cqh, 2.6vw), 54px)/1 var(--f-display); font-variant-numeric: tabular-nums; }
.tvst__champ { width: 1.1em; height: 1.1em; color: var(--magia); flex: none; }
.tvst__row--champ :deep(.tvst__champ) { color: var(--dark); }

/* Linha do top cut, embaixo da linha do último que entrou */
.tvst__cut { position: absolute; left: 0; right: 0; bottom: -3px; z-index: 2; border-top: 4px solid var(--amarelo); box-shadow: 0 -2px 0 var(--dark), 0 2px 0 var(--dark); pointer-events: none; }
.tvst__cut .cg-sticker { position: absolute; right: calc(var(--c-pts) + var(--c-rec) + var(--c-ow) + 64px); top: -19px; font-size: clamp(11px, .8vw, 16px); }
.tvcol { position: relative; min-height: 0; display: flex; flex-direction: column; }
/* Não encolhe abaixo do conteúdo: se as linhas não couberem, a página rola em vez de cortar. */
.tvcol > .tvst { flex: 1 0 auto; }
.tvst--cut-end { border-bottom: 7px solid var(--amarelo); box-shadow: 0 3px 0 #000, 0 9px 0 #000; }
.tvcol__cut { position: absolute; z-index: 2; bottom: -22px; right: 24px; font-size: clamp(11px, .8vw, 16px); }

/* Janela pequena (ex.: num canto da tela do organizador): uma lista só, rolando. */
@media (max-width: 860px), (max-height: 560px) {
  .tvfinal { grid-template-columns: minmax(0, 1fr); }
  .tvfinal__champ { display: none; }
  .tvfinal--2 .tvfinal__cols { grid-template-columns: minmax(0, 1fr); gap: 0; }
  .tvst__rows { grid-template-rows: none; grid-auto-rows: 52px; }
  .tvst__cols span:nth-child(3), .tvst__cols span:nth-child(4), .tvst__ow, .tvst__rec { display: none; }
  .tvst__cols, .tvst__row { grid-template-columns: var(--c-pos) minmax(0, 1fr) var(--c-pts); }
  .tvfinal--2 .tvcol + .tvcol .tvst__cols { display: none; }
  .tvfinal--2 .tvcol:first-child .tvst { border-bottom-left-radius: 0; border-bottom-right-radius: 0; box-shadow: none; }
  .tvfinal--2 .tvcol + .tvcol .tvst { border-top: 0; border-top-left-radius: 0; border-top-right-radius: 0; }
  .tvst__cut .cg-sticker { right: 16px; }
}
</style>
