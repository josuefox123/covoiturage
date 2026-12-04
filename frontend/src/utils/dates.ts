/**
 * ==============================================================
 * Fichier : dates.ts
 *
 * Description :
 * Date et heure de départ lisibles, en français, quelle que soit la langue
 * du téléphone : « Aujourd'hui à 17:14 », « Demain à 07:30 »,
 * « Sam. 14 déc. à 07:30 ». L'heure saisie par le conducteur est une heure
 * locale : elle est affichée telle quelle.
 *
 * Projet : Zemy
 * ==============================================================
 */

const JOURS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** « 2026-12-04 » : le jour (heure du téléphone) d'une date. toISOString() donnerait le jour en UTC,
 *  la veille entre minuit et 1 h au Bénin. */
export function jourLocal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** « 17:14 » à partir de « 17:14:18 » ou « 17:14 ». */
export function heureCourte(heure?: string | null): string {
  if (!heure) return '';
  const [h, m] = heure.split(':');
  return h && m ? `${h.padStart(2, '0')}:${m.padStart(2, '0')}` : heure;
}

/** Date (AAAA-MM-JJ) et heure de départ en clair ; renvoie le texte d'origine s'il est inattendu. */
export function formaterDepart(date?: string | null, heure?: string | null, maintenant: number = Date.now()): string {
  const h = heureCourte(heure);
  const m = typeof date === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(date) : null;
  if (!m) return [date, h].filter(Boolean).join(' à ');
  const jour = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const aujourdhui = new Date(maintenant);
  aujourdhui.setHours(0, 0, 0, 0);
  const ecart = Math.round((jour.getTime() - aujourdhui.getTime()) / (24 * 60 * 60 * 1000));
  let libelle: string;
  if (ecart === 0) libelle = "Aujourd'hui";
  else if (ecart === 1) libelle = 'Demain';
  else if (ecart === -1) libelle = 'Hier';
  else {
    libelle = `${JOURS[jour.getDay()]} ${jour.getDate()} ${MOIS[jour.getMonth()]}`;
    if (jour.getFullYear() !== aujourdhui.getFullYear()) libelle += ` ${jour.getFullYear()}`;
  }
  return h ? `${libelle} à ${h}` : libelle;
}
