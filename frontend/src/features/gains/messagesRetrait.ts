/**
 * ==============================================================
 * Fichier : messagesRetrait.ts
 *
 * Description :
 * Explication simple d'un retrait Mobile Money échoué. Le serveur envoie
 * déjà une phrase claire ; ceci protège contre un message technique de
 * l'opérateur (« IP_NOT_ALLOWED », « Validation failed », « HTTP 500 »…)
 * qui n'aurait aucun sens pour un conducteur.
 *
 * Projet : Zemy
 * ==============================================================
 */

const INDISPONIBLE =
  'Le service de retrait est momentanément indisponible. Réessayez dans quelques minutes : votre argent reste sur votre solde.';
const NUMERO =
  "Le retrait n'a pas été accepté : vérifiez votre numéro Mobile Money (10 chiffres commençant par 01) et l'opérateur choisi, puis réessayez.";
const PAR_DEFAUT =
  "Le retrait n'a pas pu être effectué. Votre argent reste sur votre solde : réessayez plus tard ou contactez le support Zemy.";

/** Vrai si le texte ressemble à un message technique (anglais, code, adresse IP…). */
function estTechnique(texte: string): boolean {
  return /\b(ip address|not allowed|validation|http|error|exception|timeout|unauthori|forbidden|null|undefined)\b/i.test(texte)
    || /\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/.test(texte) // adresse IP
    || /\b[A-Z]+_[A-Z_]+\b/.test(texte) // code du type IP_NOT_ALLOWED
    || !/[àâçéèêëîïôûùüÿœ]|\b(le|la|les|votre|vous|est|pas)\b/i.test(texte); // pas du français
}

export function messageRetraitClair(texte?: string | null, code?: string | null): string {
  const t = (texte || '').trim();
  if (t && !estTechnique(t)) return t; // déjà une phrase claire (envoyée par le serveur)
  const tout = `${code || ''} ${t}`.toLowerCase();
  if (/ip|allowed|timeout|network|5\d\d|unauthori|forbidden|balance|insufficient|configured/.test(tout)) return INDISPONIBLE;
  if (/phone|numéro|numero|validation|400|invalid_phone/.test(tout)) return NUMERO;
  return PAR_DEFAUT;
}
