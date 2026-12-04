/**
 * ==============================================================
 * Fichier : useAppUpdates.ts
 *
 * Description :
 * Mises à jour de l'application sans passer par le Play Store (EAS Update / OTA),
 * entièrement discrètes : aucune fenêtre, aucune question à l'utilisateur.
 *
 * Téléchargement (en arrière-plan, sans bloquer) :
 *   au lancement, au retour dans l'application, et toutes les 30 min tant qu'elle est ouverte.
 *
 * Installation, au premier de ces moments :
 *   1. au prochain lancement de l'application ;
 *   2. quand l'application passe en veille (écran éteint, touche accueil, autre application) :
 *      elle se met à jour pendant la veille et la prochaine ouverture se fait directement sur
 *      la nouvelle version. Pas si l'écran a été touché dans les 5 dernières secondes : c'est
 *      alors l'application qui a ouvert autre chose (autorisation, photo, partage, appel) et
 *      la personne va revenir tout de suite ;
 *   3. au retour après au moins 30 min d'absence, si elle n'a pas pu s'installer en veille.
 * Seulement depuis un écran sans saisie ni paiement (accueil, trajets, messages, profil,
 * notifications) et jamais pendant un trajet en direct. L'application repart de l'accueil.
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
/** Écran touché il y a moins que ça au passage en veille : action lancée par l'application */
const TOUCHER_RECENT_MS = 5 * 1000;
/** Au retour, absence minimale avant d'installer (personne n'est en pleine action) */
const ABSENCE_MIN_MS = 30 * 60 * 1000;
/** Écrans où repartir de l'accueil ne fait rien perdre */
const ECRANS_SANS_RISQUE = ['/', '/home', '/trips', '/messages', '/profile', '/notifications'];

let trajetEnDirect = false;
/** Appelé par le suivi en direct : pas d'installation tant qu'un trajet est en cours. */
export function signalerTrajetEnDirect(actif: boolean) {
  trajetEnDirect = actif;
}

let dernierToucher = 0;
/**
 * À brancher sur la vue racine (onStartShouldSetResponderCapture) : note chaque contact
 * avec l'écran, sans jamais prendre la main sur le geste (renvoie false).
 */
export function noterToucher(): boolean {
  dernierToucher = Date.now();
  return false;
}

// useUpdates() n'a pas de sens sur le web : état neutre constant (choix fixé au chargement).
const useUpdatesState: () => Pick<Updates.UseUpdatesReturnType, 'isUpdatePending'> =
  Platform.OS === 'web'
    ? () => ({ isUpdatePending: false })
    : Updates.useUpdates;

/**
 * @param pathname écran affiché (expo-router), pour ne jamais installer au mauvais moment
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
  const checkOta = useCallback(async (force = false) => {
    if (__DEV__ || !Updates.isEnabled) return;
    if (busy.current) return;
    if (!force && Date.now() - lastOtaCheck.current < OTA_CHECK_INTERVAL_MS) return;
    busy.current = true;
    lastOtaCheck.current = Date.now();
    try {
      const result = await Updates.checkForUpdateAsync();
      if (result.isAvailable) await Updates.fetchUpdateAsync();
    } catch (err) {
      // Réseau absent ou serveur indisponible : nouvel essai plus tard.
      console.log('[Updates] Vérification impossible :', err);
    } finally {
      busy.current = false;
    }
  }, []);

  /** Une mise à jour est prête et rien ne serait perdu en repartant de l'accueil. */
  const peutInstaller = useCallback(
    () => enAttente.current && !trajetEnDirect && ECRANS_SANS_RISQUE.includes(ecran.current),
    [],
  );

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
    // Pendant que l'application est ouverte (les minuteries s'arrêtent en veille)
    const verification = setInterval(() => {
      if (AppState.currentState === 'active') checkOta(true);
    }, OTA_CHECK_INTERVAL_MS);

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        departArrierePlan.current = Date.now();
        // En veille : installer tout de suite, la prochaine ouverture sera à jour
        if (Date.now() - dernierToucher >= TOUCHER_RECENT_MS && peutInstaller()) installerDiscretement();
        return;
      }
      if (state !== 'active') return;

      const absence = departArrierePlan.current ? Date.now() - departArrierePlan.current : 0;
      departArrierePlan.current = null;
      if (absence >= ABSENCE_MIN_MS && peutInstaller()) {
        installerDiscretement();
        return;
      }
      checkOta();
    });

    return () => {
      subscription.remove();
      clearInterval(verification);
    };
  }, [checkOta, peutInstaller, installerDiscretement]);
}
