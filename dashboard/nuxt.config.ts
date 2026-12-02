/**
 * ==============================================================
 * Fichier :
 * nuxt.config.ts
 *
 * Description :
 * Composant ou logique de l'application Zemy.
 *
 * Projet :
 * Zemy
 * ==============================================================
 */
// https://nuxt.com/docs/api/configuration/nuxt-config

const env = ((globalThis as any).process?.env || {}) as Record<string, string | undefined>

// Le site en ligne (zemy.sinustic.com) est construit par la CI GitLab, sans fichier .env
// ni variable : il doit viser directement le serveur Zemy. En local, le fichier .env
// (NUXT_PUBLIC_API_BASE=http://localhost:8000/api) garde la priorité.
const API_PRODUCTION = 'https://zemybackend.sinustic.com/api'
const buildDeProduction = Boolean(env.GITLAB_CI || env.CI) || env.NODE_ENV === 'production'
const apiParDefaut = buildDeProduction ? API_PRODUCTION : 'http://localhost:8000/api'

// Clé navigateur Google Maps : variable NUXT_PUBLIC_GOOGLE_MAPS_API_KEY, fournie à la build
// par les variables CI/CD du projet GitLab (en local : fichier .env). Jamais écrite ici.

export default defineNuxtConfig({
  ssr: false,
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  modules: ['@nuxtjs/tailwindcss', '@nuxt/icon'],

  tailwindcss: {
    // Feuille du projet (app/assets avec Nuxt 4). Sans ce réglage, le module
    // cherchait assets/ à la racine et chargeait sa feuille par défaut.
    cssPath: '~/assets/css/tailwind.css',
  },

  app: {
    head: {
      title: 'Zemy Admin',
      meta: [
        // Les URL internes du dashboard ne sont jamais transmises en entier aux sites externes.
        { name: 'referrer', content: 'strict-origin-when-cross-origin' },
      ],
      link: [
        { rel: 'icon', type: 'image/png', href: '/images/logozemy.png' },
        // Police Figtree (la même que dans l'application mobile)
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&display=swap' },
      ]
    }
  },



  runtimeConfig: {
    public: {
      apiBase: env.NUXT_PUBLIC_API_BASE || apiParDefaut,
      apiUrl: env.NUXT_PUBLIC_API_BASE || apiParDefaut,
      googleMapsApiKey: env.NUXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
    },
  },

  icon: {
    serverBundle: {
      collections: ['ph']
    }
  },

  vite: {
    optimizeDeps: {
      include: [
        '@vue/devtools-core',
        '@vue/devtools-kit',
        'fabric',
      ]
    }
  }
})