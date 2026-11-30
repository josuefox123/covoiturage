/**
 * ==============================================================
 * Fichier : RappelsContext.tsx
 *
 * Description :
 * Source unique des rappels de l'utilisateur (paiement à faire, offre à
 * accepter, demande à traiter, départ imminent) :
 * - charge ses réservations au démarrage, au retour dans l'application
 *   et toutes les 2 minutes tant qu'elle est ouverte ;
 * - calcule les rappels (calculRappels.ts) ;
 * - programme les notifications locales correspondantes ;
 * - laisse l'utilisateur masquer un rappel (croix du bandeau) : il disparaît
 *   jusqu'à son échéance et ses notifications sont annulées ;
 * - annule tout à la déconnexion.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { calculerRappels, rappelsVisibles, Rappel } from './calculRappels';
import { annulerRappels, notifierMaintenant, synchroniserRappels } from './planificateurRappels';
import { evenementsEnRappels, suivreReservationsConducteur } from './suiviConducteur';
import { ecrireMasques, finMasquage, lireMasques, RappelsMasques, sansMasques } from './rappelsMasques';

const INTERVALLE_MS = 2 * 60 * 1000;

interface RappelsValeur {
  /** Rappels à montrer maintenant (actions et départs dans les 24 h), du plus urgent au moins urgent. */
  rappels: Rappel[];
  /** Recharge les réservations (après un paiement, une réponse...). */
  rafraichir: () => Promise<void>;
  /** Masque un rappel jusqu'à son échéance (et annule ses notifications). */
  masquer: (rappel: Rappel) => void;
}

const RappelsContext = createContext<RappelsValeur>({ rappels: [], rafraichir: async () => {}, masquer: () => {} });

const enListe = (d: any): any[] => (Array.isArray(d) ? d : Array.isArray(d?.results) ? d.results : []);

export function RappelsProvider({ children }: { children: React.ReactNode }) {
  const { authFetch, user } = useAuth();
  const userId = user?.id ? String(user.id) : null;
  const [tous, setTous] = useState<Rappel[]>([]);
  const [horloge, setHorloge] = useState(Date.now());
  const enCours = useRef(false);
  const dernieres = useRef<{ passager: any[]; conducteur: any[] }>({ passager: [], conducteur: [] });
  const [masques, setMasques] = useState<RappelsMasques>({});
  const masquesRef = useRef<RappelsMasques>({});
  const evenementsRef = useRef<Rappel[]>([]);

  const rafraichir = useCallback(async () => {
    if (!userId || enCours.current) return;
    enCours.current = true;
    try {
      const [passager, conducteur] = await Promise.all([
        authFetch(`/bookings/?passenger=${userId}`).then(enListe).catch(() => null),
        authFetch(`/bookings/?ride_driver=${userId}`).then(enListe).catch(() => null),
      ]);
      // Réseau coupé : on garde les dernières données connues plutôt que d'effacer les rappels.
      if (passager) dernieres.current.passager = passager;
      if (conducteur) dernieres.current.conducteur = conducteur;
      const calcules = calculerRappels(dernieres.current.passager, dernieres.current.conducteur);
      // Conducteur : passagers qui ont payé ou annulé depuis la dernière actualisation
      let evenements: Rappel[] = [];
      if (conducteur) {
        const { nouveaux, affiches } = await suivreReservationsConducteur(userId, conducteur);
        evenements = evenementsEnRappels(affiches);
        evenementsRef.current = evenements;
        for (const e of nouveaux) {
          notifierMaintenant(e.type === 'paye' ? `💰 ${e.titre}` : `⚠️ ${e.titre}`, e.message, { screen: 'rides', ride_id: e.rideId });
        }
      } else {
        evenements = evenementsRef.current; // réseau coupé : on garde les derniers connus
      }
      setTous([...calcules, ...evenements]);
      setHorloge(Date.now());
      // Pas de notification pour un rappel que l'utilisateur a masqué.
      if (passager || conducteur) await synchroniserRappels(sansMasques(calcules, masquesRef.current));
    } finally {
      enCours.current = false;
    }
  }, [authFetch, userId]);

  // Connexion / déconnexion
  useEffect(() => {
    if (!userId) {
      dernieres.current = { passager: [], conducteur: [] };
      evenementsRef.current = [];
      masquesRef.current = {};
      setMasques({});
      setTous([]);
      annulerRappels();
      return;
    }
    let actif = true;
    // Rappels masqués de ce compte d'abord, pour ne pas reprogrammer leurs notifications.
    lireMasques(userId).then((m) => {
      if (!actif) return;
      masquesRef.current = m;
      setMasques(m);
      rafraichir();
    });
    return () => { actif = false; };
  }, [userId, rafraichir]);

  const masquer = useCallback((rappel: Rappel) => {
    if (!userId) return;
    const suivants = { ...masquesRef.current, [rappel.cle]: finMasquage(rappel) };
    masquesRef.current = suivants;
    setMasques(suivants);
    ecrireMasques(userId, suivants);
    synchroniserRappels(sansMasques(tous, suivants)).catch(() => {});
  }, [userId, tous]);

  // Retour dans l'application + rafraîchissement régulier tant qu'elle est ouverte
  useEffect(() => {
    if (!userId) return;
    let minuterie: ReturnType<typeof setInterval> | null = setInterval(rafraichir, INTERVALLE_MS);
    const abonnement = AppState.addEventListener('change', (etat) => {
      if (etat === 'active') {
        rafraichir();
        if (!minuterie) minuterie = setInterval(rafraichir, INTERVALLE_MS);
      } else if (minuterie) {
        clearInterval(minuterie);
        minuterie = null;
      }
    });
    return () => {
      abonnement.remove();
      if (minuterie) clearInterval(minuterie);
    };
  }, [userId, rafraichir]);

  const valeur = useMemo(
    () => ({ rappels: rappelsVisibles(sansMasques(tous, masques, horloge), horloge), rafraichir, masquer }),
    [tous, masques, horloge, rafraichir, masquer],
  );

  return <RappelsContext.Provider value={valeur}>{children}</RappelsContext.Provider>;
}

export function useRappels(): RappelsValeur {
  return useContext(RappelsContext);
}
