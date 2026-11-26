/**
 * ==============================================================
 * Fichier :
 * tailwind.config.ts
 *
 * Description :
 * Thème du dashboard Zemy : fond bleu lavande, panneaux blancs très
 * arrondis, ombres bleutées douces ; police Figtree (aussi utilisée dans
 * l'application mobile).
 * - bleu Zemy : la couleur du logo (#2563EB) ;
 * - jaune zém : les chemises des zémidjans, réservé aux repères (route,
 *   élément actif) — jamais pour du texte sur fond clair ;
 * - encre : texte principal et surfaces sombres.
 * Les teintes de texte et d'état sont choisies pour rester lisibles sur
 * fond blanc (contraste ≥ 4,5:1).
 *
 * Projet :
 * Zemy
 * ==============================================================
 */
import type { Config } from 'tailwindcss'

export default <Partial<Config>>{
  theme: {
    extend: {
      fontFamily: {
        sans: ['Figtree', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      borderRadius: {
        panel: '1.75rem', // cadre et grands panneaux
        card: '1.25rem', // cartes
      },
      boxShadow: {
        card: '0 12px 32px -18px rgba(37, 99, 235, 0.28)',
        frame: '0 30px 80px -40px rgba(19, 32, 59, 0.35)',
        active: '0 10px 22px -8px rgba(37, 99, 235, 0.65)',
      },
      colors: {
        primary: {
          light: '#E3ECFE',
          DEFAULT: '#2563EB', // bleu du logo Zemy
          dark: '#1A4BC2',
        },
        secondary: {
          light: '#DDF3EA',
          DEFAULT: '#0E8A5F', // vert lisible avec un texte blanc
          dark: '#0A6B49',
        },
        accent: {
          light: '#FFF4CC',
          DEFAULT: '#FFC20E', // jaune zém
          dark: '#8A6400',
        },
        ink: {
          DEFAULT: '#13203B',
          soft: '#25345A',
        },
        canvas: '#E6EDFC', // fond autour du cadre de l'application
        background: '#F4F7FE', // zone de contenu
        card: '#FFFFFF',
        text: '#13203B',
        textLight: '#46506A',
        textMuted: '#667089',
        border: '#E1E7F3',
        success: {
          light: '#DDF3EA',
          DEFAULT: '#0E8A5F',
        },
        error: {
          light: '#FCE4E2',
          DEFAULT: '#C9372C',
        },
        danger: '#C9372C',
        warning: {
          light: '#FEF1D3',
          DEFAULT: '#C2850F',
          dark: '#8A5A00',
        },
      },
    },
  },
}
