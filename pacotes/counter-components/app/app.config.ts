// Componentes do Nuxt UI no sistema visual da Counter Game House (o mesmo das
// Ligas, liga.boltshorts.com): botões em pílula com borda grossa, blocos com
// sombra sólida, campos brancos com borda escura.
//
// O app.config de quem usa este layer é mesclado com este: strings e objetos do
// app valem mais, e as listas (compoundVariants) são somadas, com as deste
// arquivo por último (valem mais em caso de conflito). Para mudar uma regra de
// botão, mude aqui, não copie no app.
const ALL_COLORS = ['primary', 'secondary', 'success', 'info', 'warning', 'error', 'neutral'] as const

export default defineAppConfig({
  ui: {
    button: {
      slots: {
        base: 'rounded-full font-bold uppercase tracking-[.08em] transition-[transform,box-shadow,background-color,color] duration-75',
      },
      variants: {
        size: {
          xs: { base: 'px-2.5 py-1 text-[11px] gap-1' },
          sm: { base: 'px-3.5 py-1.5 text-[11px] gap-1.5' },
          md: { base: 'px-4 py-2 text-xs gap-1.5' },
          lg: { base: 'px-5 py-2.5 text-[13px] gap-2' },
          xl: { base: 'px-6 py-3 text-sm gap-2' },
        },
      },
      compoundVariants: [
        {
          color: 'primary',
          variant: 'solid',
          class: 'bg-amarelo text-dark border-3 border-dark shadow-[0_4px_0_var(--color-dark)] hover:bg-amarelo hover:translate-y-[2px] hover:shadow-[0_2px_0_var(--color-dark)] active:bg-amarelo disabled:bg-amarelo aria-disabled:bg-amarelo disabled:hover:translate-y-0 disabled:hover:shadow-[0_4px_0_var(--color-dark)] focus-visible:outline-amarelo',
        },
        {
          color: ['secondary', 'neutral', 'success', 'info', 'warning', 'error'],
          variant: 'solid',
          class: 'border-3 border-dark shadow-[0_4px_0_var(--color-dark)] hover:translate-y-[2px] hover:shadow-[0_2px_0_var(--color-dark)]',
        },
        {
          color: [...ALL_COLORS],
          variant: 'outline',
          class: 'bg-white text-dark ring-0 border-3 border-dark hover:bg-nevoa active:bg-lilas disabled:bg-white aria-disabled:bg-white focus-visible:ring-0',
        },
        {
          color: 'error',
          variant: 'outline',
          class: 'text-vermelho border-vermelho hover:bg-vermelho hover:text-white',
        },
        {
          color: [...ALL_COLORS],
          variant: 'soft',
          class: 'border-3 border-current',
        },
      ],
    },
    card: {
      slots: {
        root: 'max-w-none mx-0 rounded-[28px] border-3 border-dark shadow-[0_7px_0_var(--color-dark)] overflow-hidden',
        header: 'px-6 py-4 border-b-3 border-dark',
        body: 'p-5 sm:p-6',
        footer: 'px-6 py-4 bg-nevoa border-t-2 border-lilas',
      },
      variants: {
        variant: {
          outline: { root: 'bg-white ring-0 divide-y-0' },
        },
      },
    },
    modal: {
      slots: {
        content: 'rounded-[28px] border-3 border-dark shadow-[0_7px_0_var(--color-dark)] ring-0 divide-y-0',
        header: 'border-b-3 border-dark',
        title: 'font-display font-normal uppercase text-2xl tracking-[.03em]',
        footer: 'bg-nevoa border-t-2 border-lilas',
      },
    },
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
        // O texto "muted" do tema é roxo: sobre o fundo roxo da página some.
        trigger: 'data-[state=inactive]:text-highlighted uppercase tracking-[.08em] text-xs font-semibold',
      },
    },
  },
})
