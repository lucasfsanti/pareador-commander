# @countergamehouse/components

Layer Nuxt com a identidade visual da Counter Game House, a mesma das
[Ligas](https://liga.boltshorts.com/): Roxo Magia com a estampa C, barra Dark,
Amarelo Energia, blocos com borda grossa e sombra sólida; Anton nos títulos,
Jost no texto e Montserrat nos números.

Só visual: nenhuma regra de torneio, dado ou acesso à nuvem (isso fica em
`@countergamehouse/libs`). Veja `docs/ESTUDO-TELAO.md`, seção 7.

## O que traz

| Parte | Arquivo |
|---|---|
| Fontes (via @fontsource, funcionam sem internet), Tailwind + Nuxt UI, cores (`bg-magia`, `text-amarelo`...), tokens (`--magia`, `--borda`...), fundo da página e classes `cg-*` (títulos, blocos, chips, abas, letreiro, tabelas) | `app/assets/css/counter.css` |
| Tema dos componentes do Nuxt UI: botões em pílula, cards, janelas, campos, alertas, abas | `app/app.config.ts` |
| Tema claro único, fontes sem provedor externo, ícones internos do Nuxt UI empacotados | `nuxt.config.ts` |
| Logos e estampas | `app/assets/img/brand/` |

## Como usar

```jsonc
// package.json
"dependencies": {
  "@countergamehouse/components": "github:lucasfsanti/counter-components#v0.1.0"
}
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  extends: ['@countergamehouse/components'],
  modules: ['@nuxt/ui', '@nuxt/fonts'],
  colorMode: { storageKey: 'meu-app-color-mode' },
})
```

```ts
import iconeC from '@countergamehouse/components/app/assets/img/brand/icone-c.png'
```

No CSS, o mesmo caminho funciona em `url('@countergamehouse/components/app/assets/img/brand/estampa-dark.svg')`.

## Regras

- O app que usa o layer não repete as regras de `app.config.ts`: as listas
  (`compoundVariants`) são somadas e as daqui valem mais. Para mudar um botão,
  mude aqui e publique uma versão nova.
- Em layers, caminhos no `nuxt.config.ts` são absolutos (`aqui('./...')`):
  `~/` apontaria para o app, não para o layer.
- Mudança visível nos apps é versão nova (tag `vX.Y.Z`); cada app atualiza
  quando quiser.

## Enquanto o repositório não existe

O pacote mora em `pacotes/counter-components` na branch do pareador e entra
como `"file:pacotes/counter-components"`. Para levar ao repositório próprio:
copiar esta pasta para a raiz do `counter-components`, criar a tag `v0.1.0` e
trocar a dependência do pareador para `github:lucasfsanti/counter-components#v0.1.0`.
