/**
 * ==============================================================
 * Fichier : useAppUpdates.ts
 *
 * Description :
 * Mises à jour de l'application sans passer par le Play Store (EAS Update / OTA),
 * avec le Play Store en priorité quand une nouvelle version native existe.
 *
 * Parcours :
 * 1. Au démarrage puis au retour dans l'app (au plus toutes les 30 min), on vérifie
 *    s'il existe une mise à jour OTA et on la TÉLÉCHARGE EN ARRIÈRE-PLAN, sans bloquer.
 * 2. Quand elle est prête, on propose de redémarrer. « Plus tard » : elle s'installe
 *    toute seule au prochain lancement de l'application.
 * 3. Le Play Store (nouvelle version native) est vérifié au plus toutes les 12 h.
 *
 * Projet : Zemy
 * ==============================================================
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { AppState, Platform } from 'react-native';
import * as Updates from 'expo-updates';
// Google Play sur Android, sans effet ailleurs (fichiers .android.ts / .ts choisis par Metro)
import { createStoreUpdater, StoreUpdater } from './storeUpdates';

const OTA_CHECK_INTERVAL_MS = 30 * 60 * 1000;
const STORE_CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;

export interface AppUpdateState {
  /** Une mise à jour est téléchargée et prête à être installée. */
  isAvailable: boolean;
  /** Installation en cours (redémarrage de l'application). */
  isDownloading: boolean;
  progress: number;
  statusText: string;
  error: string | null;
  startUpdate: () => Promise<void>;
  dismissUpdate: () => void;
  retryUpdate: () => Promise<void>;
}

// useUpdates() n'a pas de sens sur le web : état neutre constant (choix fixé au chargement).
const useUpdatesState: () => Pick<Updates.UseUpdatesReturnType, 'isUpdatePending' | 'downloadedUpdate'> =
  Platform.OS === 'web'
    ? () => ({ isUpdatePending: false, downloadedUpdate: undefined })
    : Updates.useUpdates;

export function useAppUpdates(): AppUpdateState {
  const { isUpdatePending, downloadedUpdate } = useUpdatesState();

  const [isInstalling, setIsInstalling] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [dismissedId, setDismissedId] = useState<string | null>(null);

  const lastOtaCheck = useRef(0);
  const lastStoreCheck = useRef(0);
  const busy = useRef(false);
  const storeRef = useRef<StoreUpdater | null>(null);

  /** Play Store : nouvelle version native (téléchargement flexible, sans bloquer l'app). */
  const checkStore = useCallback(async () => {
    if (Platform.OS !== 'android' || __DEV__) return false;
    if (Date.now() - lastStoreCheck.current < STORE_CHECK_INTERVAL_MS) return false;
    lastStoreCheck.current = Date.now();
    try {
      if (!storeRef.current) storeRef.current = createStoreUpdater();
      return await storeRef.current.check();
    } catch {
      // Application installée hors Play Store (APK interne) : on passe à l'OTA.
      return false;
    }
  }, []);

  /** OTA : vérifie puis télécharge en arrière-plan ; useUpdates() signale quand c'est prêt. */
  const checkOta = useCallback(async (force = false) => {
    if (__DEV__ || !Updates.isEnabled) return;
    if (!force && Date.now() - lastOtaCheck.current < OTA_CHECK_INTERVAL_MS) return;
    lastOtaCheck.current = Date.now();
    const result = await Updates.checkForUpdateAsync();
    if (result.isAvailable) await Updates.fetchUpdateAsync();
  }, []);

  const runChecks = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const storeUpdating = await checkStore();
      if (!storeUpdating) await checkOta();
    } catch (err) {
      // Réseau absent ou serveur indisponible : nouvel essai au prochain retour dans l'app.
      console.log('[Updates] Vérification impossible :', err);
    } finally {
      busy.current = false;
    }
  }, [checkStore, checkOta]);

  useEffect(() => {
    runChecks();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') runChecks();
    });
    return () => {
      subscription.remove();
      storeRef.current?.dispose();
    };
  }, [runChecks]);

  /** Installe la mise à jour téléchargée : redémarrage de l'application. */
  const startUpdate = useCallback(async () => {
    setError(null);
    setIsInstalling(true);
    setProgress(100);
    setStatusText('Installation de la mise à jour…');
    try {
      // Courte pause pour que l'écran d'installation soit visible avant le redémarrage.
      await new Promise((resolve) => setTimeout(resolve, 500));
      await Updates.reloadAsync();
    } catch (err: any) {
      setError("Le redémarrage n'a pas abouti. La mise à jour s'installera au prochain lancement de Zemy.");
      console.warn('[Updates] Redémarrage impossible :', err);
    }
  }, []);

  /** « Plus tard » : ne plus proposer cette mise à jour ; elle s'installera au prochain lancement. */
  const dismissUpdate = useCallback(() => {
    setDismissedId(downloadedUpdate?.updateId ?? 'pending');
    setIsInstalling(false);
    setProgress(0);
    setError(null);
  }, [downloadedUpdate?.updateId]);

  const retryUpdate = useCallback(async () => {
    try {
      await checkOta(true);
    } catch {
      // l'erreur sera reproposée au prochain essai
    }
    await startUpdate();
  }, [checkOta, startUpdate]);

  const currentId = downloadedUpdate?.updateId ?? 'pending';

  return {
    isAvailable: isUpdatePending && dismissedId !== currentId,
    isDownloading: isInstalling,
    progress,
    statusText,
    error,
    startUpdate,
    dismissUpdate,
    retryUpdate,
  };
}
