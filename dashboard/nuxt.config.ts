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
      apiBase: (globalThis as any).process?.env?.NUXT_PUBLIC_API_BASE || 'http://localhost:8000/api',
      apiUrl: (globalThis as any).process?.env?.NUXT_PUBLIC_API_BASE || 'http://localhost:8000/api',
      // Clé navigateur Google Maps (restreinte par domaine dans Google Cloud Console).
      // Jamais écrite dans le code : variable NUXT_PUBLIC_GOOGLE_MAPS_API_KEY au moment du build.
      googleMapsApiKey: (globalThis as any).process?.env?.NUXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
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