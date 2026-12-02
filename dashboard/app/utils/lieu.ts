/**
 * ==============================================================
 * Fichier : lieu.ts
 *
 * Description :
 * Un lieu peut être enregistré avec la précision saisie dans l'app, séparée par
 * « ||| » : « Calavi kpota|||Carrefour ». Le séparateur ne doit jamais apparaître :
 * on affiche « Calavi kpota · Carrefour », ou le nom et la précision séparément.
 *
 * Projet : Zemy
 * ==============================================================
 */
const SEPARATEUR = '|||'

/** Nom du lieu sans la précision. */
export const nomLieu = (v?: string | null) => String(v ?? '').split(SEPARATEUR)[0].trim()

/** Précision saisie (ou chaîne vide). */
export const precisionLieu = (v?: string | null) => {
  const s = String(v ?? '')
  const i = s.indexOf(SEPARATEUR)
  return i < 0 ? '' : s.slice(i + SEPARATEUR.length).replace(/\|{2,}/g, ' ').trim()
}

/** « Calavi kpota|||Carrefour » → « Calavi kpota · Carrefour » */
export const lieuLisible = (v?: string | null) => {
  const nom = nomLieu(v)
  const precision = precisionLieu(v)
  return precision && nom ? `${nom} · ${precision}` : nom || precision
}
