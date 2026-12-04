/**
 * ==============================================================
 * Fichier : useAppUpdates.ts
 *
 * Description :
 * Mises à jour de l'application sans passer par le Play Store (EAS Update / OTA),
 * entièrement discrètes : aucune fenêtre, aucune question à l'utilisateur.
 *
 * Parcours :
 * 1. Au démarrage puis au retour dans l'app (au plus toutes les 30 min), on vérifie
 *    s'il existe une mise à jour et on la TÉLÉCHARGE EN ARRIÈRE-PLAN, sans bloquer.
 * 2. Elle s'installe toute seule au prochain lancement de l'application.
 * 3. Si l'application reste ouverte longtemps, elle s'installe aussi quand l'utilisateur
 *    revient après au moins 30 min d'absence, sur un écran sans saisie ni paiement en
 *    cours (accueil, trajets, messages, profil, notifications) : l'application repart
 *    de l'accueil, comme après un lancement normal.
 * Jamais pendant un paiement, une réservation, une publication ou un trajet en direct.
 *
 * Les nouvelles versions du Play Store (code natif) arrivent par la mise à jour
 * automatique du Play Store, sans fenêtre dans l'application.
 *
 * Projet : Zemy
 * ==============================================================
 */

import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import * as Updates from 'expo-updates';

const OTA_CHECK_INTERVAL_MS = 30 * 60 * 1000;
/** Absence minimale avant d'installer à la reprise (personne n'est en pleine action) */
const ABSENCE_MIN_MS = 30 * 60 * 1000;
/** Écrans où repartir de l'accueil ne fait rien perdre */
const ECRANS_SANS_RISQUE = ['/', '/home', '/trips', '/messages', '/profile', '/notifications'];

// useUpdates() n'a pas de sens sur le web : état neutre constant (choix fixé au chargement).
const useUpdatesState: () => Pick<Updates.UseUpdatesReturnType, 'isUpdatePending'> =
  Platform.OS === 'web'
    ? () => ({ isUpdatePending: false })
    : Updates.useUpdates;

/**
 * @param pathname écran affiché (expo-router), pour ne jamais redémarrer au mauvais moment
 */
export function useAppUpdates(pathname: string | null | undefined): void {
  const { isUpdatePending } = useUpdatesState();

  const lastOtaCheck = useRef(0);
  const busy = useRef(false);
  const enAttente = useRef(isUpdatePending);
  enAttente.current = isUpdatePending;
  const ecran = useRef(pathname || '');
  ecran.current = pathname || '';
  const departArrierePlan = useRef<number | null>(null);

  /** Vérifie puis télécharge en arrière-plan ; rien n'est affiché. */
  const checkOta = useCallback(async () => {
    if (__DEV__ || !Updates.isEnabled) return;
    if (busy.current || Date.now() - lastOtaCheck.current < OTA_CHECK_INTERVAL_MS) return;
    busy.current = true;
    lastOtaCheck.current = Date.now();
    try {
      const result = await Updates.checkForUpdateAsync();
      if (result.isAvailable) await Updates.fetchUpdateAsync();
    } catch (err) {
      // Réseau absent ou serveur indisponible : nouvel essai au prochain retour dans l'app.
      console.log('[Updates] Vérification impossible :', err);
    } finally {
      busy.current = false;
    }
  }, []);

  /** Installe la mise à jour téléchargée : l'application repart de l'accueil. */
  const installerDiscretement = useCallback(async () => {
    try {
      await Updates.reloadAsync({
        // Fond bleu de l'écran de lancement de Zemy, sans roue de chargement
        reloadScreenOptions: { backgroundColor: '#2563eb', spinner: { enabled: false }, fade: true },
      });
    } catch (err) {
      // Elle s'installera au prochain lancement de l'application.
      console.log('[Updates] Installation reportée :', err);
    }
  }, []);

  useEffect(() => {
    checkOta();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        departArrierePlan.current = Date.now();
        return;
      }
      if (state !== 'active') return;
      const absence = departArrierePlan.current ? Date.now() - departArrierePlan.current : 0;
      departArrierePlan.current = null;
      if (enAttente.current && absence >= ABSENCE_MIN_MS && ECRANS_SANS_RISQUE.includes(ecran.current)) {
        installerDiscretement();
        return;
      }
      checkOta();
    });
    return () => subscription.remove();
  }, [checkOta, installerDiscretement]);
}
