// Layer Nuxt com a identidade visual da Counter Game House. Os apps entram com
//   extends: ['@countergamehouse/components']
// e recebem: o CSS (fontes, Tailwind + Nuxt UI, cores, classes cg-*), o tema dos
// componentes do Nuxt UI (app.config.ts), o tema claro único, fontes e ícones
// sem internet. As imagens da marca são importadas pelo caminho do pacote:
//   import iconeC from '@countergamehouse/components/app/assets/img/brand/icone-c.png'
import { fileURLToPath } from 'node:url'

const aqui = (caminho: string) => fileURLToPath(new URL(caminho, import.meta.url))

export default defineNuxtConfig({
  modules: ['@nuxt/ui', '@nuxt/fonts'],

  css: [aqui('./app/assets/css/counter.css')],

  // Tema único, como nas Ligas da Counter (sem alternar claro/escuro). Cada app
  // pode trocar a storageKey.
  colorMode: { preference: 'light', fallback: 'light' },

  // As fontes (Anton, Jost, Montserrat) vêm do npm via @fontsource e entram no
  // build; nenhum provedor externo é consultado (os apps precisam rodar offline).
  fonts: {
    providers: { google: false, googleicons: false, bunny: false, fontshare: false, fontsource: false, adobe: false },
  },

  // Empacota os ícones no build para funcionar sem internet no local do evento.
  // Os que o app usa entram pelo scan; aqui vão os internos do Nuxt UI, que não
  // aparecem no código dos apps.
  icon: {
    clientBundle: {
      scan: true,
      sizeLimitKb: 512,
      icons: [
        'lucide:arrow-down',
        'lucide:arrow-left',
        'lucide:arrow-right',
        'lucide:arrow-up',
        'lucide:check',
        'lucide:chevron-down',
        'lucide:chevron-left',
        'lucide:chevron-right',
        'lucide:chevron-up',
        'lucide:chevrons-left',
        'lucide:chevrons-right',
        'lucide:circle-alert',
        'lucide:circle-check',
        'lucide:circle-x',
        'lucide:copy',
        'lucide:copy-check',
        'lucide:ellipsis',
        'lucide:eye',
        'lucide:eye-off',
        'lucide:grip-vertical',
        'lucide:info',
        'lucide:loader-circle',
        'lucide:menu',
        'lucide:minus',
        'lucide:monitor',
        'lucide:moon',
        'lucide:plus',
        'lucide:rotate-ccw',
        'lucide:search',
        'lucide:square',
        'lucide:sun',
        'lucide:triangle-alert',
        'lucide:upload',
        'lucide:x',
      ],
    },
  },
})
