/**
 * ==============================================================
 * Fichier : dateNaissance.ts
 *
 * Description :
 * Lecture et contrôle de la date de naissance saisie en trois champs
 * (jour, mois, année). Les CGU (article 3) réservent Zemy aux personnes
 * de 18 ans ou plus ; le serveur refait le même contrôle.
 *
 * Projet : Zemy
 * ==============================================================
 */

export const AGE_MINIMUM = 18;
const AGE_MAXIMUM = 110;

export const MOIS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];

export interface SaisieDate {
  jour: string;
  /** 1 à 12, ou 0 si aucun mois n'est choisi. */
  mois: number;
  annee: string;
}

export const SAISIE_VIDE: SaisieDate = { jour: '', mois: 0, annee: '' };

/** Âge en années révolues au jour donné. */
export function ageAu(annee: number, mois: number, jour: number, aujourdhui = new Date()): number {
  const a = aujourdhui.getFullYear();
  const m = aujourdhui.getMonth() + 1;
  const j = aujourdhui.getDate();
  return a - annee - (m < mois || (m === mois && j < jour) ? 1 : 0);
}

/**
 * Contrôle la saisie. Renvoie la date au format AAAA-MM-JJ, ou le message à afficher.
 * `incomplete` est vrai quand des champs restent vides (pas encore une erreur à montrer).
 */
export function lireDateNaissance(
  saisie: SaisieDate,
  aujourdhui = new Date()
): { iso: string; erreur?: undefined; incomplete?: false } | { iso?: undefined; erreur: string; incomplete: boolean } {
  const jour = Number(saisie.jour);
  const annee = Number(saisie.annee);
  const mois = saisie.mois;

  if (!saisie.jour || !mois || saisie.annee.length < 4) {
    return { erreur: 'Indiquez votre date de naissance complète.', incomplete: true };
  }
  if (!Number.isInteger(jour) || !Number.isInteger(annee) || jour < 1 || jour > 31) {
    return { erreur: "Cette date n'existe pas.", incomplete: false };
  }
  const date = new Date(annee, mois - 1, jour);
  if (date.getFullYear() !== annee || date.getMonth() !== mois - 1 || date.getDate() !== jour) {
    return { erreur: "Cette date n'existe pas.", incomplete: false };
  }
  const age = ageAu(annee, mois, jour, aujourdhui);
  if (date.getTime() > aujourdhui.getTime()) {
    return { erreur: 'La date de naissance ne peut pas être dans le futur.', incomplete: false };
  }
  if (age > AGE_MAXIMUM) {
    return { erreur: "Vérifiez l'année de naissance.", incomplete: false };
  }
  if (age < AGE_MINIMUM) {
    return { erreur: `Zemy est réservé aux personnes de ${AGE_MINIMUM} ans ou plus.`, incomplete: false };
  }
  const deux = (n: number) => String(n).padStart(2, '0');
  return { iso: `${annee}-${deux(mois)}-${deux(jour)}` };
}

/** « 12 avril 1995 » à partir de « 1995-04-12 ». */
export function dateNaissanceLisible(iso?: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return '';
  return `${Number(m[3])} ${MOIS[Number(m[2]) - 1]} ${m[1]}`;
}
