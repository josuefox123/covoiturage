/**
 * ==============================================================
 * Fichier : ConsentementContext.tsx
 *
 * Description :
 * Fait accepter les documents légaux en vigueur (CGU et politique de
 * confidentialité) à chaque utilisateur connecté, une fois par version.
 *
 * À la connexion :
 * 1. version déjà acceptée sur ce téléphone → rien à afficher (et on renvoie
 *    au serveur une acceptation restée en attente) ;
 * 2. case cochée à l'inscription juste avant → rattachée au nouveau compte ;
 * 3. sinon on demande au serveur ; s'il n'a rien (ou ne répond pas), l'écran
 *    « J'accepte » s'affiche par-dessus l'application.
 *
 * Le clic sur « J'accepte » est noté tout de suite sur le téléphone puis
 * envoyé au serveur (POST /legal/consents/), qui garde la preuve. Sans
 * réseau, l'envoi est retenté au retour dans l'application.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import { useAuth } from '../../context/AuthContext';
import { DocumentId, VERSIONS_EN_VIGUEUR } from './documents';
import {
  ConsentementLocal,
  SourceConsentement,
  ecrireConsentement,
  lireConsentement,
  prendreAcceptationInscription,
} from './stockageConsentement';

interface ConsentementState {
  /** Documents dont la version en vigueur reste à accepter (vide si tout est en ordre). */
  aAccepter: DocumentId[];
  /**
   * Vrai tant qu'on ne sait pas encore si l'utilisateur connecté a signé : l'application
   * reste bloquée derrière un écran d'attente, personne n'y accède avant d'avoir accepté.
   */
  verificationEnCours: boolean;
  /** Vrai si l'utilisateur a déjà accepté une version précédente (texte « nos conditions évoluent »). */
  dejaAccepteAvant: boolean;
  accepter: () => Promise<void>;
}

const ConsentementContext = createContext<ConsentementState>({
  aAccepter: [],
  verificationEnCours: false,
  dejaAccepteAvant: false,
  accepter: async () => {},
});

const TOUS: DocumentId[] = ['cgu', 'confidentialite'];
/** Au-delà, on considère le serveur injoignable : la page d'acceptation s'affiche. */
const DELAI_SERVEUR_MS = 8000;

function avecDelai<T>(promesse: Promise<T>, ms: number): Promise<T> {
  return new Promise((resoudre, rejeter) => {
    const minuteur = setTimeout(() => rejeter(new Error('délai dépassé')), ms);
    promesse.then(
      (v) => { clearTimeout(minuteur); resoudre(v); },
      (e) => { clearTimeout(minuteur); rejeter(e); },
    );
  });
}

function manquants(versions: Partial<Record<DocumentId, string>>): DocumentId[] {
  return TOUS.filter((doc) => versions[doc] !== VERSIONS_EN_VIGUEUR[doc]);
}

export function ConsentementProvider({ children }: { children: React.ReactNode }) {
  const { user, authFetch } = useAuth();
  const userId = user?.id ? String(user.id) : null;
  const [aAccepter, setAAccepter] = useState<DocumentId[]>([]);
  const [dejaAccepteAvant, setDejaAccepteAvant] = useState(false);
  /** Compte dont la vérification est terminée (dérivé : aucun instant sans blocage après la connexion). */
  const [verifiePour, setVerifiePour] = useState<string | null>(null);
  const envoiEnCours = useRef(false);

  /** Envoie au serveur une acceptation notée sur le téléphone ; la marque comme enregistrée si tout va bien. */
  const envoyer = useCallback(async (id: string, local: ConsentementLocal) => {
    if (envoiEnCours.current) return;
    envoiEnCours.current = true;
    try {
      const documents = TOUS.filter((doc) => local.versions[doc]).map((doc) => ({
        document: doc,
        version: local.versions[doc],
      }));
      await authFetch('/legal/consents/', {
        method: 'POST',
        body: JSON.stringify({
          documents,
          source: local.source,
          platform: Platform.OS,
          app_version: Constants.expoConfig?.version ?? '',
        }),
      });
      await ecrireConsentement(id, { ...local, enAttente: false });
    } catch {
      // pas de réseau ou serveur pas encore à jour : nouvel essai plus tard
    } finally {
      envoiEnCours.current = false;
    }
  }, [authFetch]);

  /** Met à jour `aAccepter` pour ce compte (téléphone, inscription, puis serveur). */
  const lireEtat = useCallback(async (id: string) => {
    const local = await lireConsentement(id);
    if (local && manquants(local.versions).length === 0) {
      setAAccepter([]);
      if (local.enAttente) envoyer(id, local);
      return;
    }

    // Case cochée sur l'écran d'inscription, juste avant la création de ce compte
    const inscription = await prendreAcceptationInscription();
    if (inscription && manquants(inscription.versions).length === 0) {
      const nouveau: ConsentementLocal = {
        versions: inscription.versions,
        enAttente: true,
        source: 'inscription',
        acceptéLe: inscription.acceptéLe,
      };
      await ecrireConsentement(id, nouveau);
      setAAccepter([]);
      envoyer(id, nouveau);
      return;
    }

    // Le serveur connaît-il déjà l'acceptation (autre téléphone, réinstallation) ?
    try {
      const reponse = await avecDelai(authFetch('/legal/consents/'), DELAI_SERVEUR_MS);
      const versions: Partial<Record<DocumentId, string>> = {};
      for (const c of reponse?.consents ?? []) {
        if (c.version === VERSIONS_EN_VIGUEUR[c.document as DocumentId]) versions[c.document as DocumentId] = c.version;
      }
      if (manquants(versions).length === 0) {
        await ecrireConsentement(id, {
          versions,
          enAttente: false,
          source: 'mise_a_jour',
          acceptéLe: new Date().toISOString(),
        });
        setAAccepter([]);
        return;
      }
      setDejaAccepteAvant((reponse?.consents ?? []).length > 0 || !!local);
    } catch {
      setDejaAccepteAvant(!!local);
    }
    setAAccepter(manquants(local?.versions ?? {}));
  }, [authFetch, envoyer]);

  const verifier = useCallback(async (id: string) => {
    try {
      await lireEtat(id);
    } catch {
      // lecture locale impossible : on demande l'acceptation plutôt que de laisser passer
      setAAccepter(TOUS);
    } finally {
      setVerifiePour(id);
    }
  }, [lireEtat]);

  // À chaque connexion (ou changement de compte)
  useEffect(() => {
    if (!userId) {
      setAAccepter([]);
      setVerifiePour(null);
      return;
    }
    verifier(userId);
  }, [userId, verifier]);

  // Au retour dans l'application : renvoyer une acceptation restée en attente
  useEffect(() => {
    if (!userId) return;
    const abonnement = AppState.addEventListener('change', async (etat) => {
      if (etat !== 'active') return;
      const local = await lireConsentement(userId);
      if (local?.enAttente) envoyer(userId, local);
    });
    return () => abonnement.remove();
  }, [userId, envoyer]);

  const accepter = useCallback(async () => {
    if (!userId) return;
    // Première signature d'un compte déjà créé, ou nouvelle version des documents
    const source: SourceConsentement = dejaAccepteAvant ? 'mise_a_jour' : 'connexion';
    const local: ConsentementLocal = {
      versions: { ...VERSIONS_EN_VIGUEUR },
      enAttente: true,
      source,
      acceptéLe: new Date().toISOString(),
    };
    await ecrireConsentement(userId, local);
    setAAccepter([]);
    envoyer(userId, local);
  }, [userId, envoyer, dejaAccepteAvant]);

  const verificationEnCours = !!userId && verifiePour !== userId;
  const valeur = useMemo(
    () => ({ aAccepter, verificationEnCours, dejaAccepteAvant, accepter }),
    [aAccepter, verificationEnCours, dejaAccepteAvant, accepter],
  );

  return <ConsentementContext.Provider value={valeur}>{children}</ConsentementContext.Provider>;
}

export function useConsentement() {
  return useContext(ConsentementContext);
}

/**
 * Vrai tant qu'une étape obligatoire (date de naissance, signature des documents, ou
 * vérification en cours) est affichée par-dessus l'application. Les fenêtres de l'accueil
 * (vérification d'identité, bienvenue) attendent : sinon elles s'ouvriraient par-dessus.
 */
export function useEtapesObligatoires(): boolean {
  const { user } = useAuth();
  const { aAccepter, verificationEnCours } = useConsentement();
  return !!user && (user.date_of_birth === null || aAccepter.length > 0 || verificationEnCours);
}
