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
 * - annule tout à la déconnexion.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { calculerRappels, rappelsVisibles, Rappel } from './calculRappels';
import { annulerRappels, synchroniserRappels } from './planificateurRappels';

const INTERVALLE_MS = 2 * 60 * 1000;

interface RappelsValeur {
  /** Rappels à montrer maintenant (actions et départs dans les 24 h), du plus urgent au moins urgent. */
  rappels: Rappel[];
  /** Recharge les réservations (après un paiement, une réponse...). */
  rafraichir: () => Promise<void>;
}

const RappelsContext = createContext<RappelsValeur>({ rappels: [], rafraichir: async () => {} });

const enListe = (d: any): any[] => (Array.isArray(d) ? d : Array.isArray(d?.results) ? d.results : []);

export function RappelsProvider({ children }: { children: React.ReactNode }) {
  const { authFetch, user } = useAuth();
  const userId = user?.id ? String(user.id) : null;
  const [tous, setTous] = useState<Rappel[]>([]);
  const [horloge, setHorloge] = useState(Date.now());
  const enCours = useRef(false);
  const dernieres = useRef<{ passager: any[]; conducteur: any[] }>({ passager: [], conducteur: [] });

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
      setTous(calcules);
      setHorloge(Date.now());
      if (passager || conducteur) await synchroniserRappels(calcules);
    } finally {
      enCours.current = false;
    }
  }, [authFetch, userId]);

  // Connexion / déconnexion
  useEffect(() => {
    if (!userId) {
      dernieres.current = { passager: [], conducteur: [] };
      setTous([]);
      annulerRappels();
      return;
    }
    rafraichir();
  }, [userId, rafraichir]);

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
    () => ({ rappels: rappelsVisibles(tous, horloge), rafraichir }),
    [tous, horloge, rafraichir],
  );

  return <RappelsContext.Provider value={valeur}>{children}</RappelsContext.Provider>;
}

export function useRappels(): RappelsValeur {
  return useContext(RappelsContext);
}
