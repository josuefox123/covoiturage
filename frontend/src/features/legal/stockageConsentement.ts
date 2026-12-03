/**
 * ==============================================================
 * Fichier : stockageConsentement.ts
 *
 * Description :
 * Mémoire locale des acceptations des documents légaux, par utilisateur.
 * Elle évite de redemander l'accord à chaque lancement et garde une
 * acceptation « en attente » quand le serveur n'a pas pu l'enregistrer
 * (pas de réseau, serveur pas encore à jour) : elle sera renvoyée plus tard.
 *
 * L'acceptation cochée à l'inscription est notée avant la création du
 * compte (l'utilisateur n'a pas encore d'identifiant), puis rattachée au
 * compte à la première connexion qui suit.
 *
 * Projet : Zemy
 * ==============================================================
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DocumentId } from './documents';

export type SourceConsentement = 'inscription' | 'connexion' | 'mise_a_jour';

export interface ConsentementLocal {
  /** Version acceptée de chaque document. */
  versions: Partial<Record<DocumentId, string>>;
  /** Vrai tant que le serveur n'a pas confirmé l'enregistrement. */
  enAttente: boolean;
  source: SourceConsentement;
  /** Date de l'acceptation sur le téléphone (ISO). */
  acceptéLe: string;
}

const cleUtilisateur = (userId: string) => `zemy-consentements:${userId}`;
const CLE_INSCRIPTION = 'zemy-consentement-inscription';
/** Une acceptation cochée à l'inscription n'est rattachée qu'à une connexion qui suit de près. */
const VALIDITE_INSCRIPTION_MS = 24 * 60 * 60 * 1000;

export async function lireConsentement(userId: string): Promise<ConsentementLocal | null> {
  try {
    const brut = await AsyncStorage.getItem(cleUtilisateur(userId));
    return brut ? (JSON.parse(brut) as ConsentementLocal) : null;
  } catch {
    return null;
  }
}

export async function ecrireConsentement(userId: string, valeur: ConsentementLocal): Promise<void> {
  try {
    await AsyncStorage.setItem(cleUtilisateur(userId), JSON.stringify(valeur));
  } catch {
    // stockage indisponible : l'accord sera redemandé, sans autre conséquence
  }
}

/** Case cochée sur l'écran d'inscription, au moment d'envoyer le formulaire. */
export async function noterAcceptationInscription(versions: Partial<Record<DocumentId, string>>): Promise<void> {
  try {
    await AsyncStorage.setItem(
      CLE_INSCRIPTION,
      JSON.stringify({ versions, acceptéLe: new Date().toISOString() })
    );
  } catch {
    // sans effet : l'écran d'acceptation sera présenté après la connexion
  }
}

/** L'inscription a échoué : l'acceptation notée ne doit pas profiter à un autre compte. */
export async function oublierAcceptationInscription(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CLE_INSCRIPTION);
  } catch {
    // rien à faire
  }
}

/** Récupère (et efface) l'acceptation faite à l'inscription, si elle est récente. */
export async function prendreAcceptationInscription(): Promise<{
  versions: Partial<Record<DocumentId, string>>;
  acceptéLe: string;
} | null> {
  try {
    const brut = await AsyncStorage.getItem(CLE_INSCRIPTION);
    if (!brut) return null;
    await AsyncStorage.removeItem(CLE_INSCRIPTION);
    const valeur = JSON.parse(brut);
    const age = Date.now() - new Date(valeur.acceptéLe).getTime();
    return age >= 0 && age < VALIDITE_INSCRIPTION_MS ? valeur : null;
  } catch {
    return null;
  }
}
