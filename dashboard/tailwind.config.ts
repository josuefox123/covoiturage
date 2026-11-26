/**
 * ==============================================================
 * Fichier :
 * tailwind.config.ts
 *
 * Description :
 * Thème du dashboard Zemy.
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
        sans: ['Archivo', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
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
        background: '#F3F5F9',
        card: '#FFFFFF',
        text: '#13203B',
        textLight: '#46506A',
        textMuted: '#667089',
        border: '#DDE2EC',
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
