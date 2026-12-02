/**
 * ==============================================================
 * Fichier : lieu.ts
 *
 * Description :
 * Un lieu peut être enregistré avec une précision saisie par l'utilisateur,
 * séparée par « ||| » : « Calavi kpota|||Carrefour ». Ce séparateur technique
 * ne doit jamais apparaître à l'écran : on affiche le nom du lieu (titre) et,
 * en dessous, la précision (sous-titre). Composant d'affichage : NomLieu.
 *
 * Projet : Zemy
 * ==============================================================
 */

export const SEPARATEUR_PRECISION = '|||';

export interface LieuDecoupe {
  /** Nom du lieu, sans la précision (ex. « Calavi kpota, Bénin ») */
  lieu: string;
  /** Précision saisie par l'utilisateur (ex. « Carrefour »), ou chaîne vide */
  precision: string;
}

/** « Calavi kpota|||Carrefour » → { lieu: 'Calavi kpota', precision: 'Carrefour' } */
export function decouperLieu(valeur?: string | null): LieuDecoupe {
  const brut = String(valeur ?? '');
  const i = brut.indexOf(SEPARATEUR_PRECISION);
  if (i < 0) return { lieu: brut.trim(), precision: '' };
  return {
    lieu: brut.slice(0, i).trim(),
    precision: brut.slice(i + SEPARATEUR_PRECISION.length).replace(/\|{2,}/g, ' ').trim(),
  };
}

/**
 * Nom du lieu sans la précision. court : seulement avant la première virgule
 * (« Calavi kpota, Abomey-Calavi, Bénin » → « Calavi kpota »).
 */
export function nomLieu(valeur?: string | null, options: { court?: boolean; defaut?: string } = {}): string {
  const { lieu } = decouperLieu(valeur);
  const nom = options.court ? lieu.split(',')[0].trim() : lieu;
  return nom || options.defaut || '';
}

/** Précision seule (ou chaîne vide). */
export function precisionLieu(valeur?: string | null): string {
  return decouperLieu(valeur).precision;
}

/** Sur une seule ligne (textes, notifications, voix) : « Calavi kpota · Carrefour ». */
export function lieuSurUneLigne(valeur?: string | null, options: { court?: boolean; defaut?: string } = {}): string {
  const nom = nomLieu(valeur, options);
  const precision = precisionLieu(valeur);
  return precision && nom ? `${nom} · ${precision}` : nom;
}

/** Remplace tout séparateur restant dans un texte libre (ex. message venant du serveur). */
export function sansSeparateurLieu(texte?: string | null): string {
  return String(texte ?? '').replace(/\s*\|\|\|\s*/g, ' · ');
}

/**
 * Raccourcit le nom (avant la première virgule) en gardant la précision :
 * « Calavi kpota, Bénin|||Carrefour » → « Calavi kpota|||Carrefour ».
 * À afficher ensuite avec NomLieu.
 */
export function raccourcirLieu(valeur?: string | null): string {
  const { lieu, precision } = decouperLieu(valeur);
  const court = lieu.split(',')[0].trim();
  return precision ? `${court}${SEPARATEUR_PRECISION}${precision}` : court;
}
