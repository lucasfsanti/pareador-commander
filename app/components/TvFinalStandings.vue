<template>
  <CgTvStandings
    :rows="standings"
    :columns="tvColumnsDef"
    :split="columns"
    :row-key="row => row.player.id"
    :dim="row => !!row.dropped"
    :podium="row => row.rank <= 3 && !row.dropped"
    :highlight="row => row.player.id === championId"
    :cut-after="cutLine"
  >
    <template v-if="champion" #aside>
      <CgTvChampion kicker="Campeão" :stats="championStats" :summary="summary">
        <PlayerName :player="champion.player" size="lg" class="tvchamp__name" />
      </CgTvChampion>
    </template>
    <template #player="{ row }">
      <PlayerName :player="row.player" size="tv">
        <template #tags>
          <UIcon v-if="row.player.id === championId" name="ic:round-emoji-events" class="tvst__champ" aria-label="Campeão" />
          <span v-if="finalistIds.includes(row.player.id)" class="cg-tag cg-tag--dark">final</span>
          <span v-if="row.player.id === consolationWinner" class="cg-tag cg-tag--dark">consolação</span>
          <span v-if="row.byes" class="cg-tag cg-tag--dark">{{ row.byes > 1 ? `${row.byes} byes` : 'bye' }}</span>
          <span v-if="row.dropped" class="cg-tag cg-tag--line">drop</span>
        </template>
      </PlayerName>
    </template>
  </CgTvStandings>
</template>

<script setup lang="ts">
import type { CgColumn } from '@countergamehouse/components/app/types'
import { tvColumns } from '~/domain/telao'
import { isPlayoffs } from '~/domain/playoffs'
import { consolationWinnerId, finalCutLine, finalistIds as finalistIdsOf, finalStandings, finishGroups } from '~/domain/standings'
import type { Standing, Tournament } from '~/domain/types'
import { readPrizeTop } from '~/utils/prizeTop'

/**
 * Classificação final no telão (torneio encerrado), sobre o `CgTvStandings` e
 * o `CgTvChampion` do `@countergamehouse/components`. Em duas colunas, a
 * primeira com a metade de cima; com poucos jogadores, uma coluna só com o
 * campeão em destaque ao lado. Aqui ficam as regras do Commander: ordem final,
 * top cut ou premiados, colunas OW% e V-E-D/1º-outros.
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
const consolationWinner = computed(() => consolationWinnerId(props.tournament))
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

const summary = computed(() => {
  const t = props.tournament
  const swiss = t.rounds.filter(r => r.stage === 'swiss').length
  const top = finishGroups(t).size
  if (isPlayoffs(t)) return `${t.players.length} jogadores · Playoffs`
  return [
    `${t.players.length} jogadores`,
    `${swiss} ${swiss === 1 ? 'rodada' : 'rodadas'}`,
    top ? `top ${top}` : '',
  ].filter(Boolean).join(' · ')
})

const record = (s: Standing) => (placement.value ? `${s.wins}-${s.losses}` : `${s.wins}-${s.draws}-${s.losses}`)
const pct = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`

const POS = 'clamp(44px, 3.6vw, 76px)'
const PTS = 'clamp(44px, 3.4vw, 72px)'
const tvColumnsDef = computed<CgColumn<Standing>[]>(() => [
  { key: 'pos', label: 'Pos', kind: 'pos', width: POS, mobileWidth: POS, value: r => String(r.rank).padStart(2, '0') },
  { key: 'player', label: 'Jogador · comandante', kind: 'player', width: 'minmax(0, 1fr)', mobileWidth: 'minmax(0, 1fr)' },
  { key: 'ow', label: 'OW%', title: 'Aproveitamento médio dos oponentes no suíço', kind: 'num', width: 'clamp(60px, 4.6vw, 96px)', value: r => pct(r.opponentWinRate) },
  { key: 'rec', label: recordLabel.value, kind: 'record', width: 'clamp(60px, 4.6vw, 96px)', value: record },
  { key: 'pts', label: 'Pts', kind: 'big', width: PTS, mobileWidth: PTS, value: r => r.points },
])
const championStats = computed(() => (champion.value
  ? [
      { label: 'Pts', value: champion.value.points },
      { label: recordLabel.value, value: record(champion.value) },
      { label: 'OW%', value: pct(champion.value.opponentWinRate) },
    ]
  : []))
</script>

<style scoped>
/* O troféu só aparece na linha do campeão, que é amarela. */
.tvst__champ { width: 1.1em; height: 1.1em; color: var(--dark); flex: none; }
</style>
