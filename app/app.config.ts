// Mesclado com o app.config do layer Counter-Time-Walk, que já traz os botões em
// pílula, os cards e as janelas no sistema visual da Liga (Counter Game House).
// Aqui ficam só os componentes que o Time Walk não usa: campos, alertas, abas...
// Não repita aqui as regras de botão do layer: as listas (compoundVariants) são
// somadas e as do layer vêm por último, então valem mais.

export default defineAppConfig({
  ui: {
    badge: {
      slots: { base: 'rounded-full font-num font-bold uppercase tracking-[.06em]' },
    },
    formField: {
      slots: {
        label: 'font-semibold text-xs uppercase tracking-[.16em] text-tinta',
        help: 'text-tinta',
        description: 'text-tinta',
      },
    },
    input: {
      variants: { variant: { outline: 'bg-white ring-0 border-3 border-dark rounded-xl' } },
    },
    textarea: {
      variants: { variant: { outline: 'bg-white ring-0 border-3 border-dark rounded-xl' } },
    },
    inputNumber: {
      variants: { variant: { outline: 'bg-white ring-0 border-3 border-dark rounded-xl' } },
    },
    select: {
      variants: { variant: { outline: 'bg-white ring-0 border-3 border-dark rounded-xl' } },
    },
    radioGroup: {
      variants: {
        variant: {
          card: { item: 'border-3 border-dark rounded-2xl bg-white' },
        },
      },
      compoundVariants: [
        { variant: 'card', class: { item: 'has-data-[state=checked]:bg-amarelo has-data-[state=checked]:border-dark' } },
      ],
    },
    alert: {
      slots: { root: 'rounded-2xl border-3 border-dark', title: 'font-bold' },
      // O "subtle" padrão tem fundo translúcido (cor/10): sobre o roxo da página o texto some.
      // Mesmo tom, mas opaco (misturado com branco), para ficar legível em qualquer fundo.
      compoundVariants: [
        { color: 'primary', variant: 'subtle', class: { root: 'bg-[color-mix(in_srgb,var(--ui-primary)_10%,white)]' } },
        { color: 'secondary', variant: 'subtle', class: { root: 'bg-[color-mix(in_srgb,var(--ui-secondary)_10%,white)]' } },
        { color: 'success', variant: 'subtle', class: { root: 'bg-[color-mix(in_srgb,var(--ui-success)_10%,white)]' } },
        { color: 'info', variant: 'subtle', class: { root: 'bg-[color-mix(in_srgb,var(--ui-info)_10%,white)]' } },
        { color: 'warning', variant: 'subtle', class: { root: 'bg-[color-mix(in_srgb,var(--ui-warning)_10%,white)]' } },
        { color: 'error', variant: 'subtle', class: { root: 'bg-[color-mix(in_srgb,var(--ui-error)_10%,white)]' } },
        { color: 'neutral', variant: 'subtle', class: { root: 'bg-nevoa' } },
      ],
    },
    tabs: {
      slots: {
        // No tema do Time Walk o texto "muted" é roxo sobre fundo roxo.
        trigger: 'data-[state=inactive]:text-highlighted uppercase tracking-[.08em] text-xs font-semibold',
      },
    },
  },
})
