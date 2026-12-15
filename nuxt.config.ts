// https://nuxt.com/docs/api/configuration/nuxt-config
// O timer do Counter-Time-Walk entra como layer pelo npm
// (@countergamehouse/time-walk): componentes (Timer, PiPView) e composables
// (useTimerList, useTimer, usePiP, useSound, ...) ficam disponíveis aqui sem
// copiar código.
import pkg from './package.json'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  // App 100% no navegador (dados em localStorage), publicável como site estático.
  ssr: false,

  // Bibliotecas comuns da Counter Game House: a identidade visual (fontes, cores,
  // tema do Nuxt UI, classes cg-*, imagens da marca) e a parte funcional (nuvem,
  // ao vivo, tags, sorteio, novidades, foco da arte). Repositórios counter-components
  // e counter-libs; a versão de cada um está no package.json.
  extends: ['@countergamehouse/components', '@countergamehouse/libs', '@countergamehouse/time-walk'],

  modules: ['@nuxt/eslint', '@nuxt/ui', '@nuxt/fonts', '@nuxt/image'],

  css: ['~/assets/css/main.css'],

  // Tema claro único da Counter; só a chave do navegador é do pareador.
  colorMode: { storageKey: 'commander-color-mode' },

  // Ícones: o layer de identidade já empacota os internos do Nuxt UI e procura no
  // código os que o app usa; aqui só o limite de tamanho do pacote.
  icon: { clientBundle: { sizeLimitKb: 512 } },

  runtimeConfig: {
    public: {
      // No deploy, a versão vem da tag da release (APP_VERSION); fora dele, do package.json.
      version: (process.env.APP_VERSION || pkg.version).replace(/^v/, ''),
      // Histórico online (opcional). No build: NUXT_PUBLIC_SUPABASE_URL e
      // NUXT_PUBLIC_SUPABASE_KEY (chave pública "anon"/"publishable"; a
      // segurança fica nas regras RLS do banco). Veja docs/SUPABASE.md.
      supabaseUrl: '',
      supabaseKey: '',
      supabaseAuthKey: 'pareador-commander:auth',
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
