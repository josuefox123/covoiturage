/**
 * ==============================================================
 * Fichier : calculRappels.ts
 *
 * Description :
 * Calcule, à partir des réservations de l'utilisateur, ce qu'il doit faire
 * maintenant (payer, répondre, partir) et les notifications locales à
 * programmer pour le lui rappeler, même application fermée.
 *
 * Règles alignées sur le backend :
 * - une réservation « pending_payment » non payée est supprimée 30 min après
 *   sa création (departure_check.py) : c'est l'échéance affichée ;
 * - une demande « pending_driver » attend la réponse du conducteur jusqu'au départ ;
 * - aucun rappel pour un trajet terminé, annulé ou dont l'heure de départ est
 *   passée (même si la réservation est restée « en attente » côté serveur).
 *
 * Fonctions pures : aucun appel réseau ici (voir RappelsContext).
 *
 * Projet : Zemy
 * ==============================================================
 */
import { formatPrice } from '../../utils/money';
import { nomLieu } from '@/src/utils/lieu';

export type Urgence = 'critique' | 'haute' | 'info';

export interface NotificationPlanifiee {
  /** Date d'envoi (ms). */
  quand: number;
  titre: string;
  corps: string;
}

export interface Rappel {
  /** Identifiant stable (sert aussi aux identifiants de notification). */
  cle: string;
  urgence: Urgence;
  titre: string;
  message: string;
  /** Fin du délai (paiement) ou heure de départ, en ms. */
  echeance?: number;
  libelleEcheance?: string;
  action: { libelle: string; route: string };
  /** Données jointes aux notifications (ouverture du bon écran au toucher). */
  donnees: Record<string, string>;
  notifications: NotificationPlanifiee[];
}

const MINUTE = 60 * 1000;
const HEURE = 60 * MINUTE;
export const DELAI_PAIEMENT_MS = 30 * MINUTE;

const ORDRE_URGENCE: Record<Urgence, number> = { critique: 0, haute: 1, info: 2 };

/** Ville courte : « Cotonou » pour « Étoile Rouge, Cotonou, Bénin ». */
export function villeCourte(lieu?: string | null): string {
  if (!lieu) return '';
  const parties = nomLieu(lieu).split(',').map((p) => p.trim()).filter(Boolean);
  const pays = /^(b[ée]nin|togo|nigeria|ghana)$/i;
  const utiles = parties.filter((p) => !pays.test(p));
  return (utiles[0] || parties[0] || '').slice(0, 40);
}

/** Date de départ locale à partir de departure_date (AAAA-MM-JJ) et departure_time (HH:MM[:SS]). */
export function dateDepart(ride: any): Date | null {
  const jour = ride?.departure_date;
  if (!jour || typeof jour !== 'string') return null;
  const heure = typeof ride?.departure_time === 'string' ? ride.departure_time.slice(0, 8) : '00:00';
  const [a, m, j] = jour.split('-').map(Number);
  const [h, min, s] = heure.split(':').map(Number);
  if (!a || !m || !j) return null;
  const date = new Date(a, m - 1, j, h || 0, min || 0, s || 0);
  return Number.isNaN(date.getTime()) ? null : date;
}

function heureCourte(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** « aujourd'hui à 07:30 », « demain à 07:30 », « le 12/12 à 07:30 ». */
export function quandRelatif(date: Date, maintenant: number): string {
  const debutJour = new Date(maintenant);
  debutJour.setHours(0, 0, 0, 0);
  const jours = Math.floor((date.getTime() - debutJour.getTime()) / (24 * HEURE));
  if (jours === 0) return `aujourd'hui à ${heureCourte(date)}`;
  if (jours === 1) return `demain à ${heureCourte(date)}`;
  return `le ${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')} à ${heureCourte(date)}`;
}

/** « 12 min », « 2 h 05 », « 1 j 3 h » : temps restant lisible. */
export function dureeRestante(ms: number): string {
  if (ms <= 0) return 'maintenant';
  const minutes = Math.ceil(ms / MINUTE);
  if (minutes < 60) return `${minutes} min`;
  const heures = Math.floor(minutes / 60);
  if (heures < 24) return `${heures} h ${String(minutes % 60).padStart(2, '0')}`;
  return `${Math.floor(heures / 24)} j ${heures % 24} h`;
}

function notif(quand: number, titre: string, corps: string, maintenant: number): NotificationPlanifiee[] {
  // On ne programme que l'avenir (marge de 30 s).
  return quand > maintenant + 30 * 1000 ? [{ quand, titre, corps }] : [];
}

function trajetTexte(ride: any, booking?: any): string {
  const depart = villeCourte(booking?.departure_location || ride?.departure_location);
  const arrivee = villeCourte(booking?.arrival_location || ride?.arrival_location);
  return depart && arrivee ? `${depart} → ${arrivee}` : 'votre trajet';
}

/** Rappels côté passager (réservations dont l'utilisateur est le passager). */
function rappelsPassager(bookings: any[], maintenant: number): Rappel[] {
  const rappels: Rappel[] = [];
  for (const b of bookings) {
    const ride = b?.ride_details;
    if (!ride?.id || !b?.id) continue;
    const trajet = trajetTexte(ride, b);
    const montant = b.pricing_breakdown?.total_to_pay ?? b.portion_price;
    const depart = dateDepart(ride);
    const route = `/ride/${ride.id}`;
    const donnees = { ride_id: String(ride.id), booking_id: String(b.id) };

    // Trajet terminé, annulé ou déjà parti : plus rien à payer ni à répondre.
    const trajetPasse = ride.status === 'cancelled' || ride.status === 'completed'
      || (depart !== null && depart.getTime() <= maintenant);
    if (trajetPasse) continue;

    if (b.status === 'pending_payment' && (b.payment_status || 'pending') === 'pending') {
      const cree = Date.parse(b.created_at);
      if (Number.isNaN(cree)) continue;
      const echeance = cree + DELAI_PAIEMENT_MS;
      if (echeance <= maintenant) continue;
      rappels.push({
        cle: `payer-${b.id}`,
        urgence: 'critique',
        titre: 'Payez votre place',
        message: `${trajet} : ${montant ? formatPrice(montant) : 'paiement en attente'}. Sans paiement, la place est libérée pour un autre voyageur.`,
        echeance,
        libelleEcheance: 'Expire dans',
        action: { libelle: 'Payer maintenant', route },
        donnees,
        notifications: [
          ...notif(echeance - 15 * MINUTE, '⏳ Votre place vous attend', `${trajet} : payez dans les 15 prochaines minutes pour la garder.`, maintenant),
          ...notif(echeance - 5 * MINUTE, '🚨 Plus que 5 minutes pour payer', `${trajet} : sans paiement, votre place sera libérée.`, maintenant),
        ],
      });
      continue;
    }

    if (b.status === 'pending_passenger') {
      rappels.push({
        cle: `offre-${b.id}`,
        urgence: 'haute',
        titre: 'Le conducteur vous fait une offre',
        message: `${trajet} : répondez à sa proposition${montant ? `, ${formatPrice(montant)} au total` : ''}.`,
        echeance: depart?.getTime(),
        libelleEcheance: depart ? 'Départ dans' : undefined,
        action: { libelle: 'Répondre', route },
        donnees,
        notifications: [
          ...notif(maintenant + 20 * MINUTE, '💬 Une offre attend votre réponse', `${trajet} : acceptez ou refusez la proposition du conducteur.`, maintenant),
          ...notif(maintenant + 2 * HEURE, '💬 Toujours sans réponse', `${trajet} : le conducteur attend votre décision.`, maintenant),
        ],
      });
      continue;
    }

    if (b.status === 'confirmed' && depart && depart.getTime() > maintenant) {
      const t = depart.getTime();
      const conducteur = ride.driver_details?.full_name;
      const lieu = villeCourte(b.departure_location || ride.departure_location);
      rappels.push({
        cle: `depart-${b.id}`,
        urgence: t - maintenant <= 3 * HEURE ? 'haute' : 'info',
        titre: `Départ ${quandRelatif(depart, maintenant)}`,
        message: `${trajet}${conducteur ? ` avec ${conducteur}` : ''}. Soyez au point de rendez-vous 10 minutes avant.`,
        echeance: t,
        libelleEcheance: 'Départ dans',
        action: { libelle: 'Voir le trajet', route },
        donnees,
        // Hors bandeau si le départ est dans plus de 24 h, mais les notifications restent programmées.
        notifications: [
          ...notif(t - 24 * HEURE, '🗓️ Demain, vous partez', `${trajet} ${quandRelatif(depart, t - 24 * HEURE)}.`, maintenant),
          ...notif(t - 2 * HEURE, '🚗 Départ dans 2 heures', `${trajet} : préparez-vous${lieu ? `, rendez-vous à ${lieu}` : ''}.`, maintenant),
          ...notif(t - 30 * MINUTE, '📍 Départ dans 30 minutes', `${trajet} : rejoignez le point de rendez-vous maintenant.`, maintenant),
        ],
      });
    }
  }
  return rappels;
}

/** Rappels côté conducteur (réservations reçues sur ses trajets). */
function rappelsConducteur(bookings: any[], maintenant: number): Rappel[] {
  const parTrajet = new Map<string, { ride: any; demandes: any[]; confirmes: any[] }>();
  for (const b of bookings) {
    const ride = b?.ride_details;
    if (!ride?.id) continue;
    const groupe = parTrajet.get(String(ride.id)) || { ride, demandes: [], confirmes: [] };
    if (b.status === 'pending_driver' || b.status === 'pending') groupe.demandes.push(b);
    if (b.status === 'confirmed') groupe.confirmes.push(b);
    parTrajet.set(String(ride.id), groupe);
  }

  const rappels: Rappel[] = [];
  for (const [rideId, { ride, demandes, confirmes }] of parTrajet) {
    const depart = dateDepart(ride);
    if (ride.status === 'cancelled' || ride.status === 'completed') continue;
    if (depart && depart.getTime() <= maintenant) continue;
    const trajet = trajetTexte(ride);
    const route = `/ride-management/${rideId}`;
    const donnees = { screen: 'rides', ride_id: rideId };

    if (demandes.length > 0) {
      const premier = demandes[0]?.passenger_details?.full_name || 'Un voyageur';
      const n = demandes.length;
      rappels.push({
        cle: `demandes-${rideId}`,
        urgence: 'critique',
        titre: n > 1 ? `${n} demandes de réservation` : 'Une demande de réservation',
        message: n > 1
          ? `${trajet} : ${n} voyageurs attendent votre réponse.`
          : `${trajet} : ${premier} attend votre réponse.`,
        echeance: depart?.getTime(),
        libelleEcheance: depart ? 'Départ dans' : undefined,
        action: { libelle: 'Répondre', route },
        donnees,
        notifications: [
          ...notif(maintenant + 15 * MINUTE, '🔔 Des voyageurs attendent votre réponse', `${trajet} : acceptez ou refusez les demandes.`, maintenant),
          ...notif(maintenant + HEURE, '🔔 Demandes toujours en attente', `${trajet} : sans réponse, les voyageurs iront voir ailleurs.`, maintenant),
        ],
      });
    }

    if (confirmes.length > 0 && depart && depart.getTime() - maintenant <= 24 * HEURE) {
      const t = depart.getTime();
      const n = confirmes.length;
      rappels.push({
        cle: `conduite-${rideId}`,
        urgence: t - maintenant <= 3 * HEURE ? 'haute' : 'info',
        titre: `Votre trajet part ${quandRelatif(depart, maintenant)}`,
        message: `${trajet} : ${n} passager${n > 1 ? 's' : ''} confirmé${n > 1 ? 's' : ''}. Confirmez votre départ dans l'application 30 minutes avant.`,
        echeance: t,
        libelleEcheance: 'Départ dans',
        action: { libelle: 'Gérer le trajet', route },
        donnees,
        notifications: [
          ...notif(t - 2 * HEURE, '🚗 Votre trajet part dans 2 heures', `${trajet} : ${n} passager${n > 1 ? 's vous attendent' : ' vous attend'}.`, maintenant),
        ],
      });
    }
  }
  return rappels;
}

/** Tous les rappels, du plus urgent au moins urgent. */
export function calculerRappels(
  reservationsPassager: any[],
  reservationsConducteur: any[],
  maintenant: number = Date.now(),
): Rappel[] {
  const tous = [
    ...rappelsPassager(reservationsPassager || [], maintenant),
    ...rappelsConducteur(reservationsConducteur || [], maintenant),
  ];
  return tous.sort((a, b) =>
    ORDRE_URGENCE[a.urgence] - ORDRE_URGENCE[b.urgence]
    || (a.echeance ?? Infinity) - (b.echeance ?? Infinity));
}

/** Rappels à montrer dans le bandeau : actions à faire et départs dans les 24 h. */
export function rappelsVisibles(rappels: Rappel[], maintenant: number = Date.now()): Rappel[] {
  return rappels.filter((r) => r.urgence !== 'info' || (r.echeance !== undefined && r.echeance - maintenant <= 24 * HEURE));
}
