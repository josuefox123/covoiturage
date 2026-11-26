/**
 * ==============================================================
 * Fichier : money.ts
 *
 * Description :
 * Affichage unique des montants en francs CFA : « 6 500 FCFA ».
 *
 * Pourquoi ne pas utiliser toLocaleString() :
 * - sans langue précisée, le résultat dépend du téléphone (« 6,500 » en anglais) ;
 * - avec 'fr-FR', le séparateur est une espace fine (U+202F) absente de certaines
 *   polices Android, qui s'affiche alors comme un carré.
 * Ici, les milliers sont séparés par une espace insécable classique (U+00A0) :
 * le montant ne se coupe jamais en fin de ligne et s'affiche partout.
 *
 * Projet : Zemy
 * ==============================================================
 */

const ESPACE_INSECABLE = ' ';

/** Convertit une valeur reçue de l'API (nombre, texte « 6500.00 », vide) en entier FCFA. */
export function toAmount(value: unknown): number {
  const n = typeof value === 'number' ? value : parseFloat(String(value ?? '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n) : 0;
}

/** « 6 500 » : nombre entier groupé par milliers, sans devise. */
export function formatNumber(value: unknown): string {
  const n = toAmount(value);
  const digits = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ESPACE_INSECABLE);
  return n < 0 ? `-${digits}` : digits;
}

/** « 6 500 FCFA » (ou « 6 500 F » en version courte). */
export function formatPrice(value: unknown, currency: 'FCFA' | 'F' = 'FCFA'): string {
  return `${formatNumber(value)}${ESPACE_INSECABLE}${currency}`;
}
