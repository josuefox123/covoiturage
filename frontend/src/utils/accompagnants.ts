/**
 * ==============================================================
 * Fichier : accompagnants.ts
 *
 * Description :
 * Lecture de la liste des accompagnants d'une réservation, qu'elle vienne de
 * l'API (tableau) ou d'une notification push (texte JSON).
 *
 * Projet : Zemy
 * ==============================================================
 */
import type { Accompagnant } from '../types/booking';

export function lireAccompagnants(valeur: unknown): Accompagnant[] {
  let liste: unknown = valeur;
  if (typeof valeur === 'string') {
    try {
      liste = JSON.parse(valeur);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(liste)) return [];
  return liste
    .filter((p): p is { nom?: unknown; enfant?: unknown } => !!p && typeof p === 'object')
    .map((p) => ({ nom: String(p.nom ?? '').trim(), enfant: p.enfant === true }))
    .filter((p) => p.nom.length > 0);
}
