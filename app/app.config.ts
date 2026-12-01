// Mesclado com o app.config do layer Counter-Time-Walk.
export default defineAppConfig({
  ui: {
    tabs: {
      slots: {
        // No tema do Time Walk o texto "muted" é roxo sobre fundo roxo.
        trigger: 'data-[state=inactive]:text-highlighted',
      },
    },
  },
})
