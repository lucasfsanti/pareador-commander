import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Os testes das bibliotecas também rodam aqui enquanto elas moram em pacotes/.
    include: ['tests/**/*.spec.ts', 'pacotes/*/tests/**/*.spec.ts'],
    environment: 'node',
    // As bibliotecas vêm em TypeScript: o Vitest precisa transformar, mesmo dentro do node_modules.
    server: { deps: { inline: [/@countergamehouse\//] } },
  },
})
