/**
 * ==============================================================
 * Fichier : suiviConducteur.ts
 *
 * Description :
 * Informe le conducteur de ce que font ses passagers, au fil des
 * actualisations de l'application (ouverture, retour, toutes les 2 min) :
 * - un passager a payé sa place ;
 * - un passager a annulé, ou sa réservation a expiré faute de paiement
 *   (le serveur supprime une réservation non payée au bout de 30 min).
 *
 * On compare l'état des réservations de ses trajets avec celui de la
 * dernière actualisation (mémorisé sur le téléphone). Chaque changement
 * devient un « événement » : notification immédiate + carte dans le
 * bandeau de l'accueil pendant 24 h (masquable).
 *
 * Projet : Zemy
 * ==============================================================
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { formatPrice } from '../../utils/money';
import type { Rappel } from './calculRappels';
import { villeCourte } from './calculRappels';

const DUREE_AFFICHAGE_MS = 24 * 60 * 60 * 1000;
const STATUTS_ATTENTE = ['pending', 'pending_driver', 'pending_passenger', 'pending_payment', 'payment_processing'];
const STATUTS_FIN = ['cancelled', 'expired', 'payment_failed', 'payment_refunded'];
const PAYE = ['escrow', 'paid'];

interface EtatReservation {
  status: string;
  payment_status: string;
  passager: string;
  trajet: string;
  rideId: string;
  montant: number;
}
type Instantane = Record<string, EtatReservation>;

export interface EvenementConducteur {
  cle: string;
  type: 'paye' | 'annule';
  quand: number;
  titre: string;
  message: string;
  rideId: string;
}

const cleInstantane = (userId: string) => `zemy-suivi-conducteur:${userId}`;
const cleEvenements = (userId: string) => `zemy-evenements-conducteur:${userId}`;

function etat(b: any): EtatReservation | null {
  const ride = b?.ride_details;
  if (!b?.id || !ride?.id) return null;
  const depart = villeCourte(b.departure_location || ride.departure_location);
  const arrivee = villeCourte(b.arrival_location || ride.arrival_location);
  return {
    status: String(b.status || ''),
    payment_status: String(b.payment_status || 'pending'),
    passager: b.passenger_details?.full_name || b.passenger_details?.phone || 'Un passager',
    trajet: depart && arrivee ? `${depart} → ${arrivee}` : 'votre trajet',
    rideId: String(ride.id),
    montant: Number(b.pricing_breakdown?.driver_amount ?? 0) || 0,
  };
}

/** Compare deux états et renvoie les événements (fonction pure, testable). */
export function detecterEvenements(precedent: Instantane | null, reservations: any[], maintenant: number) {
  const actuel: Instantane = {};
  for (const b of reservations) {
    const e = etat(b);
    if (e) actuel[String(b.id)] = e;
  }
  const evenements: EvenementConducteur[] = [];
  if (!precedent) return { actuel, evenements }; // première fois : on mémorise sans rien annoncer

  for (const [id, avant] of Object.entries(precedent)) {
    const apres = actuel[id];
    const etaitPaye = PAYE.includes(avant.payment_status);

    if (apres && !etaitPaye && PAYE.includes(apres.payment_status)) {
      evenements.push({
        cle: `paye-${id}`,
        type: 'paye',
        quand: maintenant,
        titre: `${apres.passager} a payé sa place`,
        message: `${apres.trajet}${apres.montant ? ` : ${formatPrice(apres.montant)} pour vous` : ''}. La réservation est confirmée.`,
        rideId: apres.rideId,
      });
      continue;
    }

    const annuleMaintenant = apres && STATUTS_FIN.includes(apres.status) && !STATUTS_FIN.includes(avant.status);
    const disparueSansPaiement = !apres && STATUTS_ATTENTE.includes(avant.status) && !etaitPaye;
    if (annuleMaintenant || disparueSansPaiement) {
      const sansPaiement = !etaitPaye && (avant.status === 'pending_payment' || disparueSansPaiement);
      evenements.push({
        cle: `annule-${id}`,
        type: 'annule',
        quand: maintenant,
        titre: sansPaiement ? `${avant.passager} n'a pas payé` : `${avant.passager} a annulé`,
        message: sansPaiement
          ? `${avant.trajet} : la réservation est annulée, sa place est de nouveau libre.`
          : `${avant.trajet} : la réservation est annulée${etaitPaye ? ' et le passager est remboursé' : ''}. Sa place est de nouveau libre.`,
        rideId: avant.rideId,
      });
    }
  }
  return { actuel, evenements };
}

/** Actualise le suivi : renvoie les nouveaux événements et tous ceux encore affichés. */
export async function suivreReservationsConducteur(userId: string, reservations: any[], maintenant: number = Date.now()) {
  let precedent: Instantane | null = null;
  let anciens: EvenementConducteur[] = [];
  try {
    const brut = await AsyncStorage.getItem(cleInstantane(userId));
    precedent = brut ? JSON.parse(brut) : null;
    const brutEv = await AsyncStorage.getItem(cleEvenements(userId));
    anciens = brutEv ? JSON.parse(brutEv) : [];
  } catch {
    // mémoire illisible : on repart de zéro
  }
  const { actuel, evenements } = detecterEvenements(precedent, reservations, maintenant);
  const dejaConnus = new Set(anciens.map((e) => e.cle));
  const nouveaux = evenements.filter((e) => !dejaConnus.has(e.cle));
  const affiches = [...nouveaux, ...anciens].filter((e) => maintenant - e.quand < DUREE_AFFICHAGE_MS).slice(0, 30);
  try {
    await AsyncStorage.setItem(cleInstantane(userId), JSON.stringify(actuel));
    await AsyncStorage.setItem(cleEvenements(userId), JSON.stringify(affiches));
  } catch {
    // sans effet : les événements seront peut-être annoncés deux fois
  }
  return { nouveaux, affiches };
}

/** Événements → cartes du bandeau (information, masquables). */
export function evenementsEnRappels(evenements: EvenementConducteur[]): Rappel[] {
  return evenements.map((e) => ({
    cle: e.cle,
    urgence: 'info' as const,
    titre: e.titre,
    message: e.message,
    echeance: e.quand + DUREE_AFFICHAGE_MS,
    action: { libelle: 'Voir le trajet', route: `/ride-management/${e.rideId}` },
    donnees: { screen: 'rides', ride_id: e.rideId },
    notifications: [],
  }));
}
