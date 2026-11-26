/**
 * Mises à jour natives via Google Play (Android uniquement).
 * Metro choisit ce fichier sur Android ; storeUpdates.ts sert au web et à iOS,
 * où sp-react-native-in-app-updates n'existe pas (son import cassait le bundle web).
 */
import SpInAppUpdates, { IAUInstallStatus, IAUUpdateKind } from 'sp-react-native-in-app-updates';
import type { StoreUpdater } from './storeUpdates';

export function createStoreUpdater(): StoreUpdater {
  const store = new SpInAppUpdates(false);
  let listener: ((status: any) => void) | null = null;

  return {
    async check() {
      const result = await store.checkNeedsUpdate();
      if (!result?.shouldUpdate) return false;
      if (!listener) {
        listener = (status: any) => {
          if (status?.status === IAUInstallStatus.DOWNLOADED) store.installUpdate();
        };
        store.addStatusUpdateListener(listener);
      }
      await store.startUpdate({ updateType: IAUUpdateKind.FLEXIBLE });
      return true;
    },
    dispose() {
      if (listener) {
        try {
          store.removeStatusUpdateListener(listener);
        } catch {
          // rien à retirer
        }
        listener = null;
      }
    },
  };
}
