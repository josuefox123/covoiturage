/**
 * Mises à jour natives via le store : version sans effet (web et iOS).
 * La version Android (Google Play) est dans storeUpdates.android.ts.
 */
export interface StoreUpdater {
  /** Lance la mise à jour du store si une nouvelle version native existe ; true si lancée. */
  check: () => Promise<boolean>;
  dispose: () => void;
}

export function createStoreUpdater(): StoreUpdater {
  return {
    check: async () => false,
    dispose: () => {},
  };
}
