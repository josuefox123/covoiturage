/**
 * ==============================================================
 * Fichier : rappelsMasques.ts
 *
 * Description :
 * Rappels que l'utilisateur a fermés (croix du bandeau), par compte.
 * Un rappel masqué le reste jusqu'à son échéance (départ, fin du délai de
 * paiement) ou, à défaut, pendant 7 jours ; ses notifications programmées
 * sont annulées. Les entrées expirées sont nettoyées à la lecture.
 *
 * Projet : Zemy
 * ==============================================================
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Rappel } from './calculRappels';

/** Clé du rappel → date (ms) jusqu'à laquelle il reste masqué. */
export type RappelsMasques = Record<string, number>;

const DUREE_PAR_DEFAUT_MS = 7 * 24 * 60 * 60 * 1000;
const cleStockage = (userId: string) => `zemy-rappels-masques:${userId}`;

export async function lireMasques(userId: string, maintenant: number = Date.now()): Promise<RappelsMasques> {
  try {
    const brut = await AsyncStorage.getItem(cleStockage(userId));
    const tous: RappelsMasques = brut ? JSON.parse(brut) : {};
    return Object.fromEntries(Object.entries(tous).filter(([, jusqua]) => jusqua > maintenant));
  } catch {
    return {};
  }
}

export async function ecrireMasques(userId: string, masques: RappelsMasques): Promise<void> {
  try {
    await AsyncStorage.setItem(cleStockage(userId), JSON.stringify(masques));
  } catch {
    // stockage indisponible : le rappel reviendra au prochain lancement, sans autre conséquence
  }
}

/** Jusqu'à quand masquer ce rappel. */
export function finMasquage(rappel: Rappel, maintenant: number = Date.now()): number {
  return rappel.echeance && rappel.echeance > maintenant ? rappel.echeance : maintenant + DUREE_PAR_DEFAUT_MS;
}

export function sansMasques(rappels: Rappel[], masques: RappelsMasques, maintenant: number = Date.now()): Rappel[] {
  return rappels.filter((r) => !(masques[r.cle] && masques[r.cle] > maintenant));
}
