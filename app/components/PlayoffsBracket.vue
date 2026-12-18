<template>
  <div class="bracket" :class="{ 'bracket--compact': compact }">
    <section v-for="col in columns" :key="col.key" class="bracket__col">
      <header class="bracket__col-head">
        <span class="cg-h3">{{ col.title }}</span>
        <span class="bracket__legend">{{ col.legend }}</span>
      </header>
      <article v-for="table in col.tables" :key="table.key" class="cg-block cg-block--md bracket__table" :class="`bracket__table--${table.key}`">
        <header class="cg-block__head bracket__head">
          <span class="cg-h3">{{ table.title }}</span>
          <span v-if="table.status === 'done'" class="cg-chip cg-chip--ok">Fim</span>
          <span v-else-if="table.status === 'playing'" class="cg-chip cg-chip--line">Em jogo</span>
          <span v-else class="cg-chip cg-chip--ghost bracket__chip-wait">A definir</span>
        </header>
        <ol class="bracket__rows">
          <li v-for="(slot, i) in table.slots" :key="slot.playerId ?? `vaga-${i}`" class="bracket__row" :class="rowClass(slot)">
            <template v-if="slot.playerId">
              <PlayerName :player="player(slot.playerId)" size="sm">
                <template v-if="origin(slot) || nextLabel(slot)" #tags>
                  <span v-if="origin(slot)" class="cg-tag cg-tag--line" :title="slot.from">{{ origin(slot) }}</span>
                  <span v-if="nextLabel(slot)" class="cg-tag" :class="slot.next === 'final' ? 'cg-tag--dark' : 'cg-tag--line bracket__next-out'">{{ nextLabel(slot) }}</span>
                </template>
                <template v-if="slot.winner" #end>
                  <span class="bracket__trophy" :aria-label="table.key === 'final' ? 'Campeão' : 'Vencedor'"><UIcon name="ic:round-emoji-events" /></span>
                </template>
              </PlayerName>
            </template>
            <span v-else class="bracket__empty">{{ slot.from }}</span>
          </li>
        </ol>
      </article>
    </section>
  </div>
</template>

<script setup lang="ts">
import { playoffsBracket, type BracketSlot, type BracketTable } from '~/domain/playoffs'
import type { Tournament } from '~/domain/types'

const props = defineProps<{
  tournament: Tournament
  /** Versão densa, para o telão. */
  compact?: boolean
}>()

const bracket = computed(() => playoffsBracket(props.tournament))
const columns = computed<{ key: string; title: string; legend: string; tables: BracketTable[] }[]>(() => [
  { key: 'r1', title: 'Rodada 1', legend: 'Vencedores vão à final; os outros, à rodada 2', tables: bracket.value.round1 },
  { key: 'r2', title: 'Rodada 2', legend: 'Vencedores vão à final; os outros, à consolação', tables: bracket.value.round2 },
  { key: 'r3', title: 'Finais', legend: 'Final vale o título; Consolação, o prêmio extra', tables: [bracket.value.final, bracket.value.consolation] },
])

const player = (id: string) => props.tournament.players.find(p => p.id === id)
/** "Vencedor · Rodada 1, Mesa 2" → "R1 · M2". */
const origin = (slot: BracketSlot) => {
  const m = /Rodada (\d+), Mesa (\d+)/.exec(slot.from)
  return m ? `R${m[1]} · M${m[2]}` : ''
}
const NEXT: Record<NonNullable<BracketSlot['next']>, string> = { final: 'final', round2: 'rodada 2', consolation: 'consolação' }
const nextLabel = (slot: BracketSlot) => (slot.next ? `→ ${NEXT[slot.next]}` : '')
const rowClass = (slot: BracketSlot) => ({
  'bracket__row--win': slot.winner,
  'bracket__row--out': !!slot.next && slot.next !== 'final',
  'bracket__row--empty': !slot.playerId,
})
</script>

<style scoped>
.bracket { display: grid; gap: 22px; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: start; }
@media (max-width: 1100px) { .bracket { grid-template-columns: minmax(0, 1fr); } }
.bracket__col { display: flex; flex-direction: column; gap: 16px; position: relative; }
.bracket__col-head { display: flex; flex-direction: column; gap: 2px; color: var(--branco); }
.bracket__col-head .cg-h3 { color: var(--amarelo); }
.bracket__legend { font-size: 13px; opacity: .85; }
/* Seta entre as fases (só com as colunas lado a lado). */
@media (min-width: 1101px) {
  .bracket__col:not(:last-child)::after {
    content: '›'; position: absolute; right: -19px; top: 50%; transform: translateY(-50%);
    font: 400 34px/1 var(--f-display); color: var(--amarelo);
  }
}
.bracket__head { padding: 12px 18px; }
.bracket__table--final { border-color: var(--amarelo); box-shadow: 0 6px 0 var(--amarelo); }
.bracket__chip-wait { color: var(--tinta-2); border-color: var(--lilas); }
.bracket__rows { list-style: none; margin: 0; padding: 0; }
.bracket__row { border-bottom: 2px solid var(--lilas); min-height: 52px; display: flex; align-items: stretch; }
.bracket__row:last-child { border-bottom: 0; }
.bracket__row > :deep(*) { flex: 1; min-width: 0; }
.bracket__row--win { box-shadow: inset 6px 0 0 var(--amarelo); }
.bracket__row--out { opacity: .6; }
/* No celular, só "→ final" fica: o nome cabe inteiro e quem saiu já aparece apagado. */
@media (max-width: 600px) { .bracket__next-out { display: none; } }

/* Telão: mais denso, para as três fases caberem em 1366×768 sem rolar. */
.bracket--compact { gap: 26px; }
.bracket--compact .bracket__col { gap: 8px; }
.bracket--compact .bracket__head { padding: 6px 14px; }
.bracket--compact .bracket__head .cg-h3 { font-size: clamp(16px, 1.3vw, 24px); }
.bracket--compact .bracket__legend { display: none; }
/* Quem saiu já aparece apagado: fica só "→ final", e os nomes cabem inteiros. */
.bracket--compact .bracket__next-out { display: none; }
.bracket--compact .bracket__row { min-height: 0; }
.bracket--compact .bracket__empty { margin: 5px 10px; min-height: 30px; }
.bracket--compact .bracket__table { border-radius: 20px; }
.bracket__empty {
  display: flex; align-items: center; margin: 8px 12px; padding: 0 12px; min-height: 36px;
  border: 2px dashed var(--lilas); border-radius: 10px; color: var(--tinta-2); font-size: 13px;
}
.bracket__trophy {
  width: 30px; height: 30px; flex: none; display: grid; place-items: center; border-radius: 50%;
  border: 2px solid var(--dark); background: var(--amarelo); color: var(--dark);
}
.bracket__trophy :deep(svg), .bracket__trophy :deep(span) { width: 18px; height: 18px; }
</style>
