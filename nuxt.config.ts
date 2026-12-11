// https://nuxt.com/docs/api/configuration/nuxt-config
// O timer do Counter-Time-Walk está em layers/time-walk (git submodule) e é
// carregado automaticamente pelo Nuxt como layer: componentes (Timer,
// PiPView), composables (useTimerList, useTimer, usePiP, useSound, ...),
// fontes e identidade visual ficam disponíveis aqui sem copiar código.
import pkg from './package.json'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  // App 100% no navegador (dados em localStorage), publicável como site estático.
  ssr: false,

  modules: ['@nuxt/eslint', '@nuxt/ui', '@nuxt/fonts', '@nuxt/image'],

  css: ['~/assets/css/main.css'],

  // Tema único, como nas Ligas da Counter (sem alternar claro/escuro).
  colorMode: { preference: 'light', fallback: 'light', storageKey: 'commander-color-mode' },

  // As fontes (Anton, Jost, Montserrat) vêm do npm via @fontsource e entram no
  // build; nenhum provedor externo é consultado (o app precisa rodar offline).
  fonts: {
    providers: { google: false, googleicons: false, bunny: false, fontshare: false, fontsource: false, adobe: false },
  },

  // Empacota os ícones no build para funcionar sem internet no local do evento.
  icon: {
    clientBundle: {
      scan: true,
      sizeLimitKb: 512,
      // Ícones internos do Nuxt UI (não aparecem no código do app).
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

  runtimeConfig: {
    public: {
      version: pkg.version,
      // Histórico online (opcional). No build: NUXT_PUBLIC_SUPABASE_URL e
      // NUXT_PUBLIC_SUPABASE_KEY (chave pública "anon"/"publishable"; a
      // segurança fica nas regras RLS do banco). Veja docs/SUPABASE.md.
      supabaseUrl: '',
      supabaseKey: '',
    },
  },

  app: {
    head: {
      title: 'Commander · Counter Game House',
      htmlAttrs: { lang: 'pt-br' },
    },
  },

  // Google Analytics (GA4, G-JJYJMSPH33), só no site publicado: `nuxt dev` não conta
  // visitas. Sem internet o script não carrega e o app segue funcionando normalmente.
  // App de página única: no GA4, a medição otimizada ("mudanças de página com base
  // em eventos do histórico do navegador") conta a troca de páginas sem recarregar.
  $production: {
    app: {
      head: {
        // Um só script inline, como no snippet oficial: prepara o dataLayer e só então
        // carrega o gtag.js (o Nuxt reordena tags async, então não ficam separados).
        script: [
          {
            innerHTML: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', 'G-JJYJMSPH33');
(function () {
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=G-JJYJMSPH33';
  document.head.appendChild(s);
})();`,
          },
        ],
      },
    },
  },
})
