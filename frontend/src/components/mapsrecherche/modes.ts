/**
 * Allure de l'écran de choix d'un lieu selon ce que l'on choisit.
 * Mêmes couleurs que sur les autres cartes : départ vert, arrivée rouge, étape ambre.
 */
import type { ModeChoixLieu } from './types';

export interface AllureMode {
  /** Couleur de l'épingle et des repères */
  couleur: string;
  /** Texte coloré sur fond clair */
  fonce: string;
  /** Fond clair */
  teinte: string;
  /** Nom du lieu choisi (« Point de départ ») */
  libelle: string;
  /** Texte d'aide de la recherche */
  question: string;
  /** Bouton de confirmation */
  confirmer: string;
}

export const MODES: Record<ModeChoixLieu, AllureMode> = {
  depart: {
    couleur: '#10B981',
    fonce: '#047857',
    teinte: '#ECFDF5',
    libelle: 'Point de départ',
    question: "D'où partez-vous ?",
    confirmer: 'Confirmer le départ',
  },
  arrivee: {
    couleur: '#EF4444',
    fonce: '#B91C1C',
    teinte: '#FEF2F2',
    libelle: 'Destination',
    question: 'Où allez-vous ?',
    confirmer: 'Confirmer la destination',
  },
  etape: {
    couleur: '#F59E0B',
    fonce: '#B45309',
    teinte: '#FFFBEB',
    libelle: 'Étape',
    question: "Ville ou point d'arrêt",
    confirmer: "Confirmer l'étape",
  },
};
