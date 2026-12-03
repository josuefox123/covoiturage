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
 * Tant qu'on ne sait pas encore si le compte a signé (nouveau téléphone :
 * réponse du serveur attendue), l'application est bloquée derrière un écran
 * d'attente : il bloque tout de suite les touches et n'apparaît qu'après
 * 400 ms, pour ne pas clignoter quand la réponse est immédiate.
 *
 * Attente, date de naissance et conditions passent par une seule fenêtre
 * (Modal) : sur iOS, ouvrir une fenêtre pendant qu'une autre se ferme peut
 * échouer, et la page d'acceptation ne s'afficherait pas.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, Modal, StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';
import { usePathname } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { CustomAlert } from '../../utils/CustomAlert';
import { useConsentement } from './ConsentementContext';
import EcranDateNaissance from './EcranDateNaissance';
import PageConditions, { PageConditionsRef } from './PageConditions';

export default function EcranConsentement() {
  const { aAccepter, verificationEnCours, dejaAccepteAvant, accepter } = useConsentement();
  const { user, logout, authFetch, updateUser } = useAuth();
  const pathname = usePathname();
  const refPage = useRef<PageConditionsRef>(null);
  const [envoi, setEnvoi] = useState(false);

  const pendantPaiement = /^\/payment/.test(pathname || '');
  // null = le serveur confirme qu'elle manque ; undefined = profil pas encore relu (on attend)
  const dateManquante = !!user && user.date_of_birth === null;
  const signatureManquante = !!user && aAccepter.length > 0;

  const etape = dateManquante ? 'date' : signatureManquante ? 'conditions' : verificationEnCours ? 'attente' : null;
  if (!user || pendantPaiement || !etape) return null;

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
      transparent
      animationType={etape === 'attente' ? 'none' : 'slide'}
      statusBarTranslucent
      onRequestClose={() => {
        // Retour Android : ferme le texte complet d'un document, jamais l'étape elle-même.
        refPage.current?.retour();
      }}
    >
      {etape === 'attente' ? (
        <EcranAttente />
      ) : (
        <View style={attente.page}>
          {etape === 'date' ? (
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
        </View>
      )}
    </Modal>
  );
}

/** Bloque l'application pendant la vérification de la signature ; visible seulement si elle dure. */
function EcranAttente() {
  const opacite = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(opacite, { toValue: 1, duration: 200, delay: 400, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [opacite]);

  // La fenêtre (transparente) bloque déjà les touches ; ce contenu apparaît en fondu s'il le faut.
  return (
    <Animated.View style={[attente.fond, { opacity: opacite }]} accessibilityLiveRegion="polite">
      <Image source={require('../../../assets/images/logozemy.png')} style={attente.logo} resizeMode="contain" />
      <ActivityIndicator color={theme.colors.primary} />
      <Text style={attente.texte}>Vérification de votre compte…</Text>
    </Animated.View>
  );
}

const attente = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.colors.white },
  fond: {
    ...StyleSheet.absoluteFill,
    backgroundColor: theme.colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  logo: { width: 110, height: 40, marginBottom: 8 },
  texte: { fontSize: 14, color: theme.colors.textMuted },
});
