/**
 * ==============================================================
 * Fichier :
 * booking.ts
 *
 * Description :
 * Composant ou logique de l'application Zemy.
 *
 * Projet :
 * Zemy
 * ==============================================================
 */
import { Ride } from './ride';

export interface BookingPassenger {
  id?: string;
  full_name: string;
  avatar: string | null;
  phone?: string;
}

/** Personne qui voyage avec le passager qui réserve (2 places ou plus). */
export interface Accompagnant {
  /** Nom et prénom */
  nom: string;
  enfant: boolean;
}

export interface Booking {
  id: string;
  ride: string | Ride;
  passenger: string;
  passenger_details: BookingPassenger;
  seats_booked: number;
  status: string;
  payment_status?: string;
  transaction_id?: string | null;
  amount_paid_online?: number;
  departure_location?: string;
  arrival_location?: string;
  departure_latitude?: number | string | null;
  departure_longitude?: number | string | null;
  arrival_latitude?: number | string | null;
  arrival_longitude?: number | string | null;
  price?: number;
  portion_price?: number;
  passenger_proposed_price?: number;
  driver_counter_price?: number;
  negotiation_message?: string;
  custom_price?: number;
  departure_waypoint_order?: number | null;
  arrival_waypoint_order?: number | null;
  /** Détail renvoyé par l'API : driver_price, commission, total_to_pay, driver_amount, zemy_amount, seats. */
  pricing_breakdown?: any;
  /** @deprecated N'existe pas sur une réservation : utiliser pricing_breakdown.driver_amount. */
  driver_payout?: number;
  pickup_surcharge?: number;
  dropoff_surcharge?: number;
  pickup_location_extra?: string;
  dropoff_location_extra?: string;
  total_amount?: number;
  /** Qui voyage avec le passager (nom et prénom, enfant ou non). */
  accompagnants?: Accompagnant[];
}
