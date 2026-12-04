/**
 * ==============================================================
 * Fichier : etat-carte.ts
 *
 * Description :
 * Ce que montre une carte de « Mes trajets », pour un passager (une réservation)
 * ou un conducteur (un trajet publié) : où la ranger (en ce moment, à venir,
 * historique), son statut en clair, une phrase qui dit quoi faire, et au plus
 * deux boutons. Une seule règle par situation, les mêmes mots partout.
 *
 * Projet : Zemy
 * ==============================================================
 */
import { formatPrice } from '../../../utils/money';

export type RoleTrajet = 'passenger' | 'driver';
export type GroupeTrajet = 'maintenant' | 'avenir' | 'historique';
/** Couleur du statut : à faire, en route, confirmé, en attente, neutre, échec */
export type TonTrajet = 'action' | 'direct' | 'confirme' | 'attente' | 'neutre' | 'echec';
export type TypeActionTrajet =
  | 'payer' | 'accepter_offre' | 'refuser_offre' | 'annuler_demande'
  | 'billet' | 'suivre' | 'message' | 'noter' | 'gerer' | 'chercher';

export interface ActionTrajet {
  type: TypeActionTrajet;
  libelle: string;
  primaire?: boolean;
}

export interface EtatTrajet {
  cle: string;
  role: RoleTrajet;
  groupe: GroupeTrajet;
  ton: TonTrajet;
  statut: string;
  message?: string;
  actions: ActionTrajet[];
  rideId: string;
  bookingId?: string;
  /** Jour du départ (AAAA-MM-JJ) */
  date: string;
  /** Montée du passager, ou départ du conducteur (HH:MM:SS) */
  heureDepart?: string;
  heureArrivee?: string;
  dureeMin?: number;
  /** Passager monté en cours de route sans heure de passage connue : heure de départ du conducteur */
  heureDepartConducteur?: string;
  depart: string;
  arrivee: string;
  montant?: number;
  libelleMontant?: string;
  /** Pour le tri */
  instant: number;
  minutesAvantDepart: number;
  // Passager
  conducteurId?: string;
  conducteurNom?: string;
  conducteurAvatar?: string | null;
  conducteurNote?: number;
  vehicule?: string;
  places?: number;
  billet?: string;
  departureWaypointOrder?: number | null;
  arrivalWaypointOrder?: number | null;
  // Conducteur
  placesReservees?: number;
  placesTotal?: number;
  demandes?: number;
}

const PAYE = ['escrow', 'paid'];

/** Instant local (téléphone = heure du Bénin) d'un jour AAAA-MM-JJ et d'une heure HH:MM. */
function instantLocal(date?: string, heure?: string): number {
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(date || '');
  if (!d) return 0;
  const [h, m] = (heure || '00:00').split(':').map(Number);
  return new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]), h || 0, m || 0).getTime();
}

/** HH:MM:SS + minutes → HH:MM:SS (passé minuit compris). */
function ajouterMinutes(heure: string, minutes: number): string {
  const [h, m] = heure.split(':').map(Number);
  const total = ((h * 60 + m + Math.round(minutes)) % 1440 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}:00`;
}

function vehiculeTexte(v: any): string | undefined {
  if (!v) return undefined;
  return [v.brand_model, v.color].filter(Boolean).join(' · ') || undefined;
}

function minutesAvant(instant: number, maintenant: number): number {
  return instant ? Math.round((instant - maintenant) / 60000) : 0;
}

function memeLieu(a?: string, b?: string): boolean {
  const n = (s?: string) => (s || '').split('|||')[0].split(',')[0].trim().toLowerCase();
  return !!a && !!b && n(a) === n(b);
}

// ─── Passager : une réservation ──────────────────────────────────────────────
export function etatReservation(b: any, options: { maintenant?: number; dejaNote?: boolean } = {}): EtatTrajet {
  const maintenant = options.maintenant ?? Date.now();
  const r = b?.ride_details || {};
  const bs = String(b?.status || '').toLowerCase();
  const ps = String(b?.payment_status || '').toLowerCase();
  const rs = String(r.status || '').toLowerCase();
  const paye = PAYE.includes(ps);
  const places = b?.seats_booked || 1;
  const montant = Number(b?.portion_price ?? b?.total_amount ?? 0) || undefined;

  // Heures du passager : celles de sa montée et de sa descente (comme dans la recherche)
  const depart = b?.departure_location || r.departure_location || '';
  const arrivee = b?.arrival_location || r.arrival_location || '';
  let heureDepart: string | undefined = b?.passenger_departure_time;
  let heureArrivee: string | undefined = b?.passenger_arrival_time;
  let dureeMin: number | undefined = b?.passenger_duration_min;
  let heureDepartConducteur: string | undefined;
  if (!heureDepart && r.departure_time) {
    if (memeLieu(depart, r.departure_location) && memeLieu(arrivee, r.arrival_location)) {
      heureDepart = r.departure_time;
      dureeMin = r.duration_min || undefined;
      heureArrivee = dureeMin ? ajouterMinutes(r.departure_time, dureeMin) : undefined;
    } else {
      // Montée en cours de route, heure de passage inconnue : on n'invente pas d'heure
      heureDepartConducteur = r.departure_time;
    }
  }
  const instant = instantLocal(r.departure_date, heureDepart || r.departure_time);
  const minutes = minutesAvant(instant, maintenant);
  const billet = paye && b?.id ? `T-${String(b.id).substring(0, 8).toUpperCase()}` : undefined;

  const base = {
    cle: `p-${b?.id}`,
    role: 'passenger' as const,
    rideId: String(r.id || b?.ride || ''),
    bookingId: b?.id ? String(b.id) : undefined,
    date: r.departure_date || '',
    heureDepart, heureArrivee, dureeMin, heureDepartConducteur,
    depart, arrivee,
    montant,
    libelleMontant: paye ? 'Payé' : 'Total',
    instant,
    minutesAvantDepart: minutes,
    conducteurId: r.driver ? String(r.driver) : r.driver_details?.id ? String(r.driver_details.id) : undefined,
    conducteurNom: r.driver_details?.full_name,
    conducteurAvatar: r.driver_details?.avatar,
    conducteurNote: r.driver_details?.rating ? Number(r.driver_details.rating) : undefined,
    vehicule: vehiculeTexte(r.vehicle_details),
    places,
    billet,
    departureWaypointOrder: b?.departure_waypoint_order,
    arrivalWaypointOrder: b?.arrival_waypoint_order,
  };
  const etat = (e: Pick<EtatTrajet, 'groupe' | 'ton' | 'statut' | 'message' | 'actions'> & Partial<EtatTrajet>): EtatTrajet => ({ ...base, ...e });
  const chercher: ActionTrajet = { type: 'chercher', libelle: 'Chercher un autre trajet' };

  // Fin de parcours
  if (rs === 'cancelled' || bs === 'driver_cancelled') {
    return etat({ groupe: 'historique', ton: 'echec', statut: 'Annulé par le conducteur',
      message: 'Si vous avez payé, votre remboursement est automatique.', actions: [chercher] });
  }
  if (bs === 'cancelled' || bs === 'passenger_cancelled') {
    return etat({ groupe: 'historique', ton: 'neutre', statut: 'Annulée', message: 'Vous avez annulé cette réservation.', actions: [] });
  }
  if (bs === 'payment_refunded' || ps === 'refunded') {
    return etat({ groupe: 'historique', ton: 'neutre', statut: 'Remboursée', message: 'Le montant payé vous a été remboursé.', actions: [], libelleMontant: 'Remboursé' });
  }
  if (bs === 'expired') {
    return etat({ groupe: 'historique', ton: 'neutre', statut: 'Expirée', message: 'Le délai de réponse ou de paiement est passé.', actions: [chercher] });
  }
  if (bs === 'rejected' || bs === 'refused') {
    return etat({ groupe: 'historique', ton: 'echec', statut: 'Refusée', message: "Le conducteur n'a pas accepté votre demande.", actions: [chercher] });
  }
  if (bs === 'payment_failed') {
    return etat({ groupe: 'historique', ton: 'echec', statut: 'Paiement échoué',
      message: "Le paiement n'a pas abouti : cette réservation n'est pas valable.", actions: [chercher] });
  }
  if (rs === 'completed' || bs === 'completed') {
    // Comme le serveur pour la note : voyage fait si la réservation est terminée, ou
    // confirmée / démarrée sur un trajet terminé. Sinon, elle n'a jamais été confirmée.
    if (bs !== 'completed' && bs !== 'confirmed' && bs !== 'started') {
      return etat({ groupe: 'historique', ton: 'neutre', statut: 'Non confirmée',
        message: "Le trajet a eu lieu sans que votre réservation soit confirmée.", actions: [] });
    }
    return etat({ groupe: 'historique', ton: 'neutre', statut: 'Terminé',
      actions: options.dejaNote || !base.conducteurId ? [] : [{ type: 'noter', libelle: 'Noter le conducteur', primaire: true }] });
  }

  // En route
  if (rs === 'started' || rs === 'in_progress' || bs === 'started') {
    if (paye || bs === 'started') {
      return etat({ groupe: 'maintenant', ton: 'direct', statut: 'En route', message: 'Le trajet a commencé.',
        actions: [{ type: 'suivre', libelle: 'Suivre le trajet', primaire: true }, { type: 'message', libelle: 'Message' }] });
    }
    return etat({ groupe: 'historique', ton: 'neutre', statut: 'Non confirmée',
      message: 'Le trajet est parti avant la confirmation de votre réservation.', actions: [] });
  }

  // Avant le départ
  if (bs === 'payment_processing') {
    return etat({ groupe: 'avenir', ton: 'attente', statut: 'Paiement en cours', message: 'Votre paiement est en cours de vérification.', actions: [] });
  }
  if (bs === 'pending_payment' || (bs === 'confirmed' && !paye)) {
    return etat({ groupe: minutes <= 30 ? 'maintenant' : 'avenir', ton: 'action', statut: 'Paiement requis',
      message: 'Le conducteur a accepté. Payez pour confirmer votre place.',
      libelleMontant: 'À payer',
      actions: [{ type: 'payer', libelle: montant ? `Payer ${formatPrice(montant)}` : 'Payer', primaire: true }] });
  }
  if (bs === 'pending_passenger') {
    const offre = b?.driver_counter_price ?? b?.custom_price;
    const message = offre
      ? `Il propose ${formatPrice(offre)} par place${b?.passenger_proposed_price ? ` au lieu de ${formatPrice(b.passenger_proposed_price)}` : ''}, hors frais Zemy.`
      : 'Le conducteur vous fait une nouvelle offre.';
    return etat({ groupe: minutes <= 30 ? 'maintenant' : 'avenir', ton: 'action', statut: 'Offre du conducteur', message,
      libelleMontant: 'Total à payer',
      actions: [{ type: 'accepter_offre', libelle: "Accepter l'offre", primaire: true }, { type: 'refuser_offre', libelle: 'Refuser' }] });
  }
  if (bs === 'pending' || bs === 'pending_driver') {
    return etat({ groupe: minutes <= 30 ? 'maintenant' : 'avenir', ton: 'attente', statut: 'En attente du conducteur',
      message: 'Vous serez prévenu dès sa réponse.', actions: [{ type: 'annuler_demande', libelle: 'Annuler la demande' }] });
  }
  if (paye) {
    if (minutes <= 30) {
      return etat({ groupe: 'maintenant', ton: 'direct',
        statut: minutes > 0 ? `Départ dans ${minutes} min` : 'Départ imminent',
        message: minutes > 0 ? 'Soyez au point de montée à l’heure.' : "Le conducteur n'a pas encore démarré le trajet.",
        actions: [{ type: 'suivre', libelle: 'Suivre le conducteur', primaire: true }, { type: 'message', libelle: 'Message' }] });
    }
    return etat({ groupe: 'avenir', ton: 'confirme', statut: 'Confirmée',
      message: billet ? `Billet ${billet} : à montrer au conducteur.` : undefined,
      actions: [{ type: 'billet', libelle: 'Voir le billet', primaire: true }, { type: 'message', libelle: 'Message' }] });
  }
  return etat({ groupe: 'avenir', ton: 'neutre', statut: 'Réservation', actions: [] });
}

/** « Aucune place réservée sur 4 », « 1 place réservée sur 4 », « 2 places réservées sur 4 ». */
export function textePlacesReservees(reservees: number, total: number): string {
  const sur = total > 0 ? ` sur ${total}` : '';
  if (reservees <= 0) return `Aucune place réservée${sur}`;
  return `${reservees} place${reservees > 1 ? 's' : ''} réservée${reservees > 1 ? 's' : ''}${sur}`;
}

// ─── Conducteur : un trajet publié ───────────────────────────────────────────
export function etatTrajetPublie(r: any, options: { maintenant?: number; demandes?: number } = {}): EtatTrajet {
  const maintenant = options.maintenant ?? Date.now();
  const rs = String(r?.status || '').toLowerCase();
  const total = Number(r?.total_seats) || 0;
  const reservees = Math.max(0, total - (Number(r?.seats_available) || 0));
  const demandes = options.demandes || 0;
  const instant = instantLocal(r?.departure_date, r?.departure_time);
  const minutes = minutesAvant(instant, maintenant);

  const base = {
    cle: `c-${r?.id}`,
    role: 'driver' as const,
    rideId: String(r?.id || ''),
    date: r?.departure_date || '',
    heureDepart: r?.departure_time,
    dureeMin: r?.duration_min || undefined,
    heureArrivee: r?.departure_time && r?.duration_min ? ajouterMinutes(r.departure_time, r.duration_min) : undefined,
    depart: r?.departure_location || '',
    arrivee: r?.arrival_location || '',
    montant: Number(r?.driver_payout) || undefined,
    libelleMontant: 'Par place, pour vous',
    instant,
    minutesAvantDepart: minutes,
    placesReservees: reservees,
    placesTotal: total,
    demandes,
  };
  const etat = (e: Pick<EtatTrajet, 'groupe' | 'ton' | 'statut' | 'actions'> & Partial<EtatTrajet>): EtatTrajet => ({ ...base, ...e });
  const gerer = (libelle = 'Gérer le trajet'): ActionTrajet => ({ type: 'gerer', libelle, primaire: true });

  if (rs === 'completed') {
    return etat({ groupe: 'historique', ton: 'neutre', statut: 'Terminé', actions: [] });
  }
  if (rs === 'cancelled') {
    return etat({ groupe: 'historique', ton: 'echec', statut: 'Annulé', message: 'Vous avez annulé ce trajet.', actions: [] });
  }
  if (rs === 'started' || rs === 'in_progress') {
    return etat({ groupe: 'maintenant', ton: 'direct', statut: 'En route', message: "Terminez le trajet à l'arrivée.", actions: [gerer()] });
  }
  if (demandes > 0) {
    return etat({ groupe: minutes <= 30 ? 'maintenant' : 'avenir', ton: 'action',
      statut: `${demandes} demande${demandes > 1 ? 's' : ''} à traiter`,
      message: 'Acceptez ou refusez avant le départ.', actions: [gerer('Voir les demandes')] });
  }
  if (minutes <= 30) {
    const statut = minutes > 0 ? `Départ dans ${minutes} min` : minutes > -60 ? "C'est l'heure du départ" : 'Départ passé';
    const message = minutes > -60
      ? 'Démarrez le trajet depuis sa page.'
      : "Démarrez le trajet, ou annulez-le s'il n'a pas eu lieu.";
    return etat({ groupe: 'maintenant', ton: minutes > -60 ? 'direct' : 'action', statut, message, actions: [gerer()] });
  }
  // Les places réservées sont déjà sur la carte : pas de message en double
  return etat({ groupe: 'avenir', ton: 'confirme', statut: 'Publié', actions: [] });
}
