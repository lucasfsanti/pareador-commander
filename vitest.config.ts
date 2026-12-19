import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // `~/` do Nuxt (app/), para testar composables que importam o domínio.
  resolve: { alias: { '~': fileURLToPath(new URL('./app', import.meta.url)) } },
  test: {
    include: ['tests/**/*.spec.ts'],
    environment: 'node',
    // As bibliotecas vêm em TypeScript: o Vitest precisa transformar, mesmo dentro do node_modules.
    server: { deps: { inline: [/@countergamehouse\//] } },
  },
})
