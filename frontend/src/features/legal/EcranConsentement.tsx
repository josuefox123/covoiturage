/**
 * ==============================================================
 * Fichier : EcranConsentement.tsx
 *
 * Description :
 * Étapes obligatoires affichées par-dessus l'application, pour un
 * utilisateur connecté, avant de continuer son parcours :
 * 1. sa date de naissance, si le compte a été créé avant qu'elle soit
 *    demandée (le serveur renvoie date_of_birth: null) ;
 * 2. la page « Confidentialité et conditions », tant que la version en
 *    vigueur des CGU et de la politique de confidentialité n'est pas
 *    acceptée. L'acceptation est enregistrée avec sa date (preuve).
 *
 * On ne peut pas les fermer sans les remplir ; se déconnecter reste
 * possible. Elles ne s'affichent jamais pendant un paiement (elles
 * attendent l'écran suivant).
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useRef, useState } from 'react';
import { Modal } from 'react-native';
import { usePathname } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { CustomAlert } from '../../utils/CustomAlert';
import { useConsentement } from './ConsentementContext';
import EcranDateNaissance from './EcranDateNaissance';
import PageConditions, { PageConditionsRef } from './PageConditions';

export default function EcranConsentement() {
  const { aAccepter, dejaAccepteAvant, accepter } = useConsentement();
  const { user, logout, authFetch, updateUser } = useAuth();
  const pathname = usePathname();
  const refPage = useRef<PageConditionsRef>(null);
  const [envoi, setEnvoi] = useState(false);

  const pendantPaiement = /^\/payment/.test(pathname || '');
  // null = le serveur confirme qu'elle manque ; undefined = profil pas encore relu (on attend)
  const dateManquante = !!user && user.date_of_birth === null;
  const signatureManquante = !!user && aAccepter.length > 0;

  if (!user || pendantPaiement || (!dateManquante && !signatureManquante)) return null;

  const enregistrerDate = async (iso: string) => {
    const reponse = await authFetch('/auth/date-naissance/', {
      method: 'POST',
      body: JSON.stringify({ date_of_birth: iso }),
    });
    updateUser({ date_of_birth: reponse?.date_of_birth ?? iso });
  };

  const valider = async () => {
    if (envoi) return;
    setEnvoi(true);
    try {
      await accepter();
    } finally {
      setEnvoi(false);
    }
  };

  const refuser = () => {
    CustomAlert.alert(
      'Refuser les conditions ?',
      "Sans votre accord, vous ne pouvez pas utiliser Zemy. Vous serez déconnecté ; vous pourrez accepter à votre prochaine connexion.",
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Me déconnecter', style: 'destructive', onPress: () => logout() },
      ]
    );
  };

  return (
    <Modal
      visible
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => {
        // Retour Android : ferme le texte complet d'un document, jamais l'étape elle-même.
        refPage.current?.retour();
      }}
    >
      {dateManquante ? (
        <EcranDateNaissance onValider={enregistrerDate} onDeconnexion={() => logout()} />
      ) : (
        <PageConditions
          ref={refPage}
          mode={dejaAccepteAvant ? 'mise_a_jour' : 'connexion'}
          onAccepter={valider}
          onRefuser={refuser}
          envoi={envoi}
        />
      )}
    </Modal>
  );
}
