<template>
  <div class="cg-inner">
    <section class="cg-hero">
      <div class="cg-hero__main">
        <div class="cg-hero__chips">
          <NuxtLink to="/eventos" class="cg-chip cg-chip--ghost"><UIcon name="ic:round-arrow-back" />Eventos</NuxtLink>
        </div>
        <h1 class="cg-h1">Novo torneio</h1>
        <p class="cg-lede cg-hero__lede">
          Defina as regras agora; elas podem ser ajustadas depois em <strong>Regras</strong>
          (só o tipo de pontuação fica travado quando já houver resultados).
        </p>
      </div>
    </section>

    <section v-if="needsLogin" class="cg-block cg-block--yellow login">
      <UIcon name="ic:round-lock" class="login__icon" />
      <div class="login__txt">
        <p class="cg-h3">Entre como organizador para criar torneios</p>
        <p>Os torneios são salvos no site assim que são criados — para isso é preciso estar logado com uma conta de organizador.</p>
      </div>
      <UButton to="/conta?voltar=/novo" size="lg" color="neutral" icon="ic:round-login" :label="cloud.session.value ? 'Minha conta' : 'Entrar'" />
    </section>

    <section class="cg-block form">
      <div class="cg-block__body">
        <TournamentSettingsForm v-model="draft" />

        <!-- Playoffs: o organizador inscreve os jogadores já na criação (pode completar depois, até a rodada 1). -->
        <section v-if="playoffs" class="roster space-y-4">
          <h3 class="roster__title">Jogadores · {{ PLAYOFFS_PLAYERS }}</h3>
          <p v-if="cloud.enabled.value" class="text-sm text-tinta">
            No Playoffs, você inscreve os {{ PLAYOFFS_PLAYERS }} jogadores: busque cada um pelo nome ou pelo e-mail entre os
            jogadores cadastrados no site. Faltando alguém, dá para criar assim mesmo e completar na tela de Inscrições
            até sortear a rodada 1. Cada jogador manda a própria lista pela página do evento, com a conta dele, até a
            rodada 1 ser pareada. As listas ficam secretas até o fim do torneio, inclusive para você.
          </p>
          <p v-else class="text-sm text-tinta">
            No Playoffs, você inscreve os {{ PLAYOFFS_PLAYERS }} jogadores (dá para completar depois, na tela de Inscrições,
            até sortear a rodada 1). As listas ficam secretas até o fim do torneio,
            inclusive para você.
          </p>
          <div v-for="(row, i) in roster" :key="i" class="roster__row" :class="{ 'roster__row--pick': cloud.enabled.value }">
            <span class="roster__n">{{ i + 1 }}</span>
            <template v-if="cloud.enabled.value">
              <PlayerPicker v-model="roster[i]!" :exclude="pickedIds" :placeholder="`Jogador ${i + 1}: buscar por nome ou e-mail`" />
              <span class="roster__mail">{{ row.name ? (row.playerId ? row.email || 'sem e-mail' : 'sem cadastro') : '' }}</span>
            </template>
            <template v-else>
              <UInput v-model="row.name" :placeholder="`Nome do jogador ${i + 1}`" autocomplete="off" class="w-full" :aria-label="`Nome do jogador ${i + 1}`" />
              <UInput v-model="row.email" type="email" placeholder="E-mail (opcional)" autocomplete="off" class="w-full" :aria-label="`E-mail do jogador ${i + 1}`" />
            </template>
          </div>
          <p v-if="rosterProblem" class="roster__problem"><UIcon name="ic:round-info" />{{ rosterProblem }}</p>
          <p v-else-if="missing" class="roster__problem">
            <UIcon name="ic:round-info" />Faltam {{ missing }}. Você completa na tela de Inscrições antes de sortear a rodada 1.
          </p>
        </section>
      </div>
      <div class="form__acts">
        <UButton to="/eventos" variant="outline" label="Cancelar" />
        <UButton
          size="lg"
          icon="ic:round-check"
          :label="playoffs ? 'Criar torneio' : 'Criar e abrir inscrições'"
          :loading="saving"
          :disabled="!draft.name.trim() || needsLogin || (cloud.enabled.value && !cloud.ready.value) || (playoffs && !!rosterProblem)"
          @click="createAndOpen"
        />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { PLAYOFFS_PLAYERS, playoffsRosterProblem, type RosterEntry } from '~/domain/playoffs'
import { normalizeSettings } from '~/domain/settings'
import { addPlayer } from '~/domain/tournament'
import type { TournamentSettings } from '~/domain/types'

const { create } = useTournaments()
const cloud = useCloudSync()
const toast = useToast()
const draft = ref<TournamentSettings>(normalizeSettings({ date: new Date().toISOString().slice(0, 10) }))
const saving = ref(false)
const playoffs = computed(() => draft.value.pairing.method === 'playoffs')
const roster = ref<RosterEntry[]>(Array.from({ length: PLAYOFFS_PLAYERS }, () => ({ name: '', email: '' })))
const rosterProblem = computed(() => playoffsRosterProblem(roster.value))
/** Cadastros já escolhidos: não aparecem na busca das outras linhas. */
const missing = computed(() => PLAYOFFS_PLAYERS - roster.value.filter(r => r.name.trim()).length)
const pickedIds = computed(() => roster.value.flatMap(r => (r.playerId ? [r.playerId] : [])))

/** Com o site online configurado, só organizadores criam torneios (para que sejam salvos no site). */
const needsLogin = computed(() => cloud.enabled.value && cloud.ready.value && !cloud.isOrganizer.value)

async function createAndOpen() {
  saving.value = true
  try {
    const t = create(draft.value)
    if (playoffs.value) {
      // Quem veio do cadastro já entra ligado à conta (`playerId`): a lista que ele mandar pelo site entra nele.
      for (const row of roster.value.filter(r => r.name.trim())) addPlayer(t, { name: row.name, email: row.email.trim() || undefined, playerId: row.playerId, source: 'manual' })
    }
    if (cloud.enabled.value) {
      // Salva no site já na criação; sem internet, fica no navegador e vai quando a conexão voltar.
      if (await cloud.saveNow(t.id)) {
        toast.add({ title: 'Torneio criado e salvo no site', description: t.settings.name, color: 'success' })
      }
      else {
        toast.add({
          title: 'Torneio salvo neste navegador',
          description: cloud.lastError.value
            ? `Ainda não foi salvo no site (${cloud.lastError.value}). O app tenta de novo sozinho.`
            : 'Sem internet agora: ele será salvo no site assim que a conexão voltar.',
          color: 'warning',
          duration: 10000,
        })
      }
    }
    // Playoffs com os 8 inscritos vai direto para o torneio; faltando alguém, para as inscrições.
    await navigateTo(playoffs.value && !missing.value ? `/torneio/${t.id}` : `/torneio/${t.id}/inscricao`)
  }
  finally {
    saving.value = false
  }
}
</script>

<style scoped>
.form { max-width: 980px; }
.login { max-width: 980px; display: flex; flex-wrap: wrap; align-items: center; gap: 14px 20px; padding: 20px 24px; }
.login__icon { width: 36px; height: 36px; flex: none; }
.login__txt { flex: 1 1 320px; display: flex; flex-direction: column; gap: 6px; font: 500 15px/1.45 var(--f-sans); }
.roster { margin-top: 32px; }
.roster__title { font: 400 22px/1.05 var(--f-display); letter-spacing: .04em; text-transform: uppercase; color: var(--dark); border-bottom: 2px solid var(--lilas); padding-bottom: 8px; }
.roster__row { display: grid; grid-template-columns: 28px minmax(0, 1fr) minmax(0, 1fr); gap: 10px; align-items: center; }
@media (max-width: 640px) { .roster__row { grid-template-columns: 28px minmax(0, 1fr); } .roster__row > :last-child { grid-column: 2; } }
.roster__row--pick { grid-template-columns: 28px minmax(0, 1fr) minmax(0, 240px); }
.roster__mail { font-size: 14px; color: var(--tinta-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@media (max-width: 640px) { .roster__row--pick { grid-template-columns: 28px minmax(0, 1fr); } .roster__row--pick > .roster__mail { grid-column: 2; margin-top: -6px; } .roster__row--pick > .roster__mail:empty { display: none; } }
.roster__n { font: 400 20px/1 var(--f-display); color: var(--magia); text-align: center; }
.roster__problem { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--tinta-2); }
.form__acts { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; padding: 16px 24px; background: var(--nevoa); border-top: 2px solid var(--lilas); }
</style>
