<template>
  <div class="overflow-x-auto">
    <table class="standings w-full text-sm">
      <thead>
        <tr>
          <th class="w-10">#</th>
          <th class="text-left">Jogador</th>
          <th>Pts</th>
          <th :title="placement ? '1º lugares - outras colocações' : 'Vitórias-Empates-Derrotas'">{{ placement ? '1º-outros' : 'V-E-D' }}</th>
          <th title="Aproveitamento médio dos oponentes">OW%</th>
          <th title="Aproveitamento próprio">Aprov.</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in standings"
          :key="row.player.id"
          :class="{ 'opacity-50': row.dropped, 'standings--cut': cutLine && row.rank === cutLine }"
        >
          <td class="text-center">{{ row.rank }}</td>
          <td>
            <span class="font-semibold">{{ row.player.name }}</span>
            <UBadge v-if="row.dropped" size="sm" color="neutral" variant="outline" label="drop" class="ms-2" />
            <UBadge v-if="row.byes" size="sm" color="info" variant="outline" :label="row.byes > 1 ? `${row.byes} byes` : 'bye'" class="ms-2" />
            <UIcon v-if="row.player.id === championId" name="ic:round-emoji-events" class="ms-1 text-warning align-middle" />
            <span v-if="row.player.commander" class="block text-xs opacity-60">{{ row.player.commander }}</span>
          </td>
          <td class="text-center font-bold">{{ row.points }}</td>
          <td class="text-center">{{ placement ? `${row.wins}-${row.losses}` : `${row.wins}-${row.draws}-${row.losses}` }}</td>
          <td class="text-center">{{ pct(row.opponentWinRate) }}</td>
          <td class="text-center">{{ pct(row.winRate) }}</td>
        </tr>
      </tbody>
    </table>
    <p class="mt-2 text-xs opacity-60">
      Desempates: pontos → OW% (média do aproveitamento dos oponentes, piso de {{ pct(floor) }}) → {{ placement ? '1º lugares' : 'vitórias' }} → sorteio.
      Byes somam pontos, mas não contam no OW%.
    </p>
  </div>
</template>

<script setup lang="ts">
import type { Standing } from '~/domain/types'

defineProps<{ standings: Standing[]; cutLine?: number; championId?: string; floor: number; placement?: boolean }>()

const pct = (v: number) => `${(v * 100).toFixed(1)}%`
</script>

<style scoped>
.standings th, .standings td { padding: 0.4rem 0.5rem; border-bottom: 1px solid var(--ui-border); }
.standings th { font-weight: 700; opacity: 0.8; }
.standings--cut td { border-bottom: 3px solid var(--ui-primary); }
</style>
