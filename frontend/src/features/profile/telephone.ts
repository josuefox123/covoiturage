/**
 * Numéros de téléphone du profil : mêmes règles que le serveur
 * (api/utilisateurs/views/helpers.py normalize_phone et api/utilisateurs/identifiants.py).
 */
import { formatPhoneNumber } from '../../utils/phoneFormatter';

/** '01 61 00 00 99' → '+2290161000099' ; '+33 6 12…' → '+3361…' ; '00229…' → '+229…'. */
export function numeroInternational(saisie: string): string {
  const brut = (saisie || '').trim().replace(/[\s\-().]/g, '');
  const chiffres = brut.replace(/\D/g, '');
  if (!chiffres) return '';
  if (brut.startsWith('+')) return `+${chiffres}`;
  if (brut.startsWith('00')) return `+${chiffres.slice(2)}`;
  if (chiffres.startsWith('229')) return `+${chiffres}`;
  return `+229${chiffres}`;
}

/** Bénin : 10 chiffres (01 XX XX XX XX) ou l'ancien format à 8 ; ailleurs 8 à 15 chiffres avec l'indicatif. */
export function numeroValide(international: string): boolean {
  const chiffres = international.replace(/\D/g, '');
  if (!international.startsWith('+') || chiffres.length < 8 || chiffres.length > 15) return false;
  if (chiffres.startsWith('229')) return [8, 10].includes(chiffres.length - 3);
  return true;
}

/** '+2290161000099' → '+229 01 61 00 00 99' (affichage). */
export function numeroLisible(international: string): string {
  if (!international) return '';
  if (international.startsWith('+229')) return `+229 ${formatPhoneNumber(international.slice(4), 'BJ')}`.trim();
  return international;
}
