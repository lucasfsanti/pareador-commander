import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.spec.ts'],
    environment: 'node',
    // As bibliotecas vêm em TypeScript: o Vitest precisa transformar, mesmo dentro do node_modules.
    server: { deps: { inline: [/@countergamehouse\//] } },
  },
})
