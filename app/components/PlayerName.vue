<template>
  <CgPlayerName :name="displayName" :sub="subText" :arts="cgArts" :accent="accent" :size="size">
    <template v-if="$slots.tags" #tags>
      <slot name="tags" />
    </template>
    <template v-if="$slots.end" #end>
      <slot name="end" />
    </template>
  </CgPlayerName>
</template>

<script setup lang="ts">
import type { CgArt } from '@countergamehouse/components/app/types'
import { commanderLabel, identityGradient, mergeIdentity, splitCommanders } from '~/domain/commanders'
import type { Player } from '~/domain/types'

/**
 * Nome do jogador com a arte do(s) comandante(s) ao fundo, sobre o
 * `CgPlayerName` do `@countergamehouse/components`. Aqui fica o que é do
 * Commander: as artes e o foco vêm do Scryfall (`useCommanderArt`), o texto de
 * baixo é o comandante e a faixa de baixo tem as cores da identidade.
 */
const props = withDefaults(defineProps<{
  player?: Pick<Player, 'name' | 'commander'> | null
  /** Sobrescreve o nome mostrado (ex.: prévia do formulário). */
  name?: string
  /** Sobrescreve o(s) comandante(s) (ex.: prévia do formulário). */
  commander?: string
  /** Texto embaixo do nome; padrão: o comandante. `false` esconde. */
  sub?: string | false
  size?: 'sm' | 'md' | 'lg' | 'tv'
}>(), { player: null, name: undefined, commander: undefined, sub: undefined, size: 'md' })

const commanderText = computed(() => props.commander ?? props.player?.commander)
const displayName = computed(() => props.name ?? props.player?.name ?? '—')
const subText = computed(() => (props.sub === false ? '' : props.sub ?? commanderLabel(commanderText.value)))

const arts = useCommanderArt(() => splitCommanders(commanderText.value))
const cgArts = computed<CgArt[]>(() => arts.value.map(a => ({ key: a.key, url: a.info?.artUrl, focus: a.focus })))
const known = computed(() => arts.value.some(a => a.info && !a.info.missing))
const accent = computed(() => (known.value ? identityGradient(mergeIdentity(arts.value.map(a => a.info?.identity ?? ''))) : undefined))
</script>
