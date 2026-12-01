/**
 * ==============================================================
 * Fichier : BoutonReservation.tsx
 *
 * Description :
 * Boutons du pied de page de l'écran « Détail du trajet » côté passager.
 * Un seul bouton principal par état de la réservation, plus « Annuler »
 * quand c'est possible, et une phrase d'aide (aideReservation) qui dit
 * en clair où en est la réservation et ce qu'il reste à faire.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C } from './theme-trajet';

interface ActionTrajet {
  action: string;
  label?: string;
  isFull?: boolean;
  canCancel?: boolean;
}

interface BoutonReservationProps {
  rideAction: ActionTrajet;
  bookingLoading: boolean;
  isStarted: boolean;
  scaleAnim: Animated.Value;
  onBooking: () => void;
  onRetryPayment: () => void;
  onCancel: () => void;
  onShowNegModal: () => void;
}

export type TonAide = 'info' | 'succes' | 'attention' | 'neutre';

/** États où le pied de page affiche le prix à côté du bouton (avant toute réservation). */
export const ETATS_AVEC_PRIX = ['reserve', 'expired', 'cancelled', 'own_ride'];

const reservationFermee = (a: ActionTrajet, isStarted: boolean) => isStarted || !!a.isFull;

/** Phrase d'aide affichée au-dessus des boutons : où en est la réservation, quoi faire ensuite. */
export function aideReservation(a: ActionTrajet, isStarted: boolean): { texte: string; ton: TonAide } | null {
  switch (a.action) {
    case 'reserve':
    case 'expired':
    case 'cancelled':
      if (a.isFull) return { texte: 'Il ne reste plus de place libre sur ce trajet.', ton: 'neutre' };
      if (isStarted) return { texte: 'Ce trajet a déjà commencé : il n’est plus possible de réserver.', ton: 'neutre' };
      if (a.action === 'expired') return { texte: 'Votre demande précédente a expiré. Vous pouvez réserver de nouveau.', ton: 'neutre' };
      if (a.action === 'cancelled') return { texte: 'Votre réservation a été annulée. Vous pouvez réserver de nouveau.', ton: 'neutre' };
      return null;
    case 'waiting_driver':
      return { texte: 'Demande envoyée. Le conducteur doit l’accepter : vous recevrez une notification.', ton: 'attention' };
    case 'offer_received':
      return { texte: 'Le conducteur vous propose un autre prix. Acceptez-le ou refusez-le.', ton: 'attention' };
    case 'pay':
      return { texte: 'Le conducteur a accepté votre demande. Payez pour confirmer votre place.', ton: 'info' };
    case 'payment_processing':
      return { texte: 'Paiement envoyé, vérification en cours. Vous serez prévenu(e) dès sa validation.', ton: 'info' };
    case 'confirmed':
      return isStarted
        ? { texte: 'Le trajet est en cours. Bon voyage !', ton: 'succes' }
        : { texte: 'Votre place est payée et confirmée. Vous pouvez écrire au conducteur.', ton: 'succes' };
    default:
      return null;
  }
}

type Variante = 'primaire' | 'attention';

/** Bouton d'action pleine couleur, avec un léger enfoncement au toucher. */
function BoutonAction({
  libelle, icone, iconeApres, variante = 'primaire', chargement, desactive, onPress, scaleAnim, compact,
}: {
  libelle: string;
  icone?: keyof typeof Ionicons.glyphMap;
  iconeApres?: keyof typeof Ionicons.glyphMap;
  variante?: Variante;
  chargement?: boolean;
  desactive?: boolean;
  onPress: () => void;
  scaleAnim: Animated.Value;
  /** Tout petit écran : sans icône, texte un peu plus petit. */
  compact?: boolean;
}) {
  const inactif = !!desactive || !!chargement;
  const presser = (valeur: number) =>
    Animated.spring(scaleAnim, { toValue: valeur, useNativeDriver: true, speed: 40, bounciness: 4 }).start();

  return (
    <Animated.View style={[styles.flex, { transform: [{ scale: scaleAnim }] }]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => !inactif && presser(0.97)}
        onPressOut={() => presser(1)}
        disabled={inactif}
        accessibilityRole="button"
        accessibilityLabel={libelle}
        accessibilityState={{ disabled: inactif, busy: !!chargement }}
        style={[
          styles.bouton,
          variante === 'attention' ? styles.boutonAttention : styles.boutonPrimaire,
          desactive && styles.boutonDesactive,
          compact && styles.boutonCompact,
        ]}
      >
        {chargement ? (
          <ActivityIndicator color={C.white} />
        ) : (
          <View style={styles.contenu}>
            {icone && !compact && <Ionicons name={icone} size={18} color={C.white} />}
            <Text style={[styles.texteBouton, compact && styles.texteCompact]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {libelle}
            </Text>
            {iconeApres && !compact && <Ionicons name={iconeApres} size={18} color={C.white} />}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const TONS_STATUT = {
  neutre: { fond: '#F1F5F9', bord: '#E2E8F0', texte: '#475569' },
  attention: { fond: '#FFF7E6', bord: '#FCD9A0', texte: '#92400E' },
  succes: { fond: '#ECFDF3', bord: '#A7F0C4', texte: '#166534' },
  info: { fond: '#EBF4FF', bord: '#BFDBFE', texte: '#1E4E9C' },
};

/** Pastille d'état (non cliquable) : montre où en est la réservation. */
function Statut({ libelle, icone, ton, chargement, compact }: {
  libelle: string;
  icone?: keyof typeof Ionicons.glyphMap;
  ton: keyof typeof TONS_STATUT;
  chargement?: boolean;
  compact?: boolean;
}) {
  const t = TONS_STATUT[ton];
  return (
    <View
      style={[styles.bouton, styles.flex, { backgroundColor: t.fond, borderColor: t.bord, borderWidth: 1.5 }, compact && styles.boutonCompact]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={libelle}
    >
      <View style={styles.contenu}>
        {chargement ? <ActivityIndicator size="small" color={t.texte} /> : icone && !compact && <Ionicons name={icone} size={18} color={t.texte} />}
        <Text style={[styles.texteBouton, { color: t.texte }, compact && styles.texteCompact]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {libelle}
        </Text>
      </View>
    </View>
  );
}

/** « Annuler » : action secondaire, contour rouge, jamais plus large que nécessaire. */
function BoutonAnnuler({ onPress, desactive, iconeSeule }: { onPress: () => void; desactive?: boolean; iconeSeule?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={desactive}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel="Annuler la réservation"
      accessibilityState={{ disabled: !!desactive }}
      style={({ pressed }) => [
        styles.annuler,
        iconeSeule && styles.annulerIcone,
        pressed && { backgroundColor: '#FEE2E2' },
        desactive && styles.boutonDesactive,
      ]}
    >
      {iconeSeule ? <Ionicons name="close" size={22} color={C.error} /> : <Text style={styles.annulerTexte}>Annuler</Text>}
    </Pressable>
  );
}

/**
 * Bouton principal de l'écran détail trajet passager, selon l'état de la réservation.
 */
export function BoutonReservation({
  rideAction,
  bookingLoading,
  isStarted,
  scaleAnim,
  onBooking,
  onRetryPayment,
  onCancel,
  onShowNegModal,
}: BoutonReservationProps) {
  const { width } = useWindowDimensions();
  const large = width >= 390; // libellés complets sur les grands écrans
  const tresEtroit = width < 340; // « Annuler » réduit à une croix sur les tout petits écrans

  const annuler = rideAction.canCancel !== false && (
    <BoutonAnnuler onPress={onCancel} desactive={bookingLoading} iconeSeule={tresEtroit} />
  );

  switch (rideAction.action) {
    case 'own_ride':
      return <Statut compact={tresEtroit} libelle={large ? 'C’est votre trajet' : 'Votre trajet'} icone="car-outline" ton="neutre" />;

    case 'completed':
      return <Statut compact={tresEtroit} libelle="Trajet terminé" icone="checkmark-done" ton="neutre" />;

    case 'reserve':
    case 'expired':
    case 'cancelled': {
      if (reservationFermee(rideAction, isStarted)) {
        return (
          <Statut
            compact={tresEtroit}
            libelle={rideAction.isFull ? 'Trajet complet' : 'Déjà parti'}
            icone={rideAction.isFull ? 'people-outline' : 'navigate-outline'}
            ton="neutre"
          />
        );
      }
      const deNouveau = rideAction.action !== 'reserve';
      return (
        <BoutonAction
          compact={tresEtroit}
          libelle={deNouveau ? (large ? 'Réserver de nouveau' : 'Réserver') : large ? 'Réserver ma place' : 'Réserver'}
          iconeApres="arrow-forward"
          chargement={bookingLoading}
          onPress={onBooking}
          scaleAnim={scaleAnim}
        />
      );
    }

    case 'waiting_driver':
      return (
        <View style={styles.ligne}>
          <Statut compact={tresEtroit} libelle={large ? 'Demande envoyée' : 'En attente'} icone="time-outline" ton="attention" />
          {annuler}
        </View>
      );

    case 'offer_received':
      return (
        <BoutonAction
          compact={tresEtroit}
          libelle={large ? 'Voir la proposition' : 'Voir l’offre'}
          icone="pricetag-outline"
          variante="attention"
          onPress={onShowNegModal}
          scaleAnim={scaleAnim}
        />
      );

    case 'pay':
      return (
        <View style={styles.ligne}>
          <BoutonAction
          compact={tresEtroit}
            libelle={rideAction.label || 'Payer'}
            icone="card-outline"
            chargement={bookingLoading}
            onPress={onRetryPayment}
            scaleAnim={scaleAnim}
          />
          {annuler}
        </View>
      );

    case 'payment_processing':
      return <Statut compact={tresEtroit} libelle={large ? 'Paiement en vérification' : 'Vérification…'} ton="info" chargement />;

    case 'confirmed':
      return (
        <View style={styles.ligne}>
          <Statut compact={tresEtroit} libelle={isStarted ? 'Trajet en cours' : 'Place confirmée'} icone="checkmark-circle" ton="succes" />
          {annuler}
        </View>
      );

    default:
      return null;
  }
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ligne: { flex: 1, flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  bouton: {
    minHeight: 52,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boutonPrimaire: {
    backgroundColor: C.primary,
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 6,
  },
  boutonAttention: {
    backgroundColor: '#D97706',
    shadowColor: '#D97706',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 6,
  },
  boutonDesactive: { opacity: 0.55 },
  boutonCompact: { paddingHorizontal: 10 },
  contenu: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, maxWidth: '100%' },
  texteBouton: { flexShrink: 1, fontSize: 16, fontWeight: '800', color: C.white, textAlign: 'center' },
  texteCompact: { fontSize: 15 },
  annuler: {
    minHeight: 52,
    minWidth: 52,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#F5B5B5',
    backgroundColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  annulerIcone: { paddingHorizontal: 0, width: 52 },
  annulerTexte: { fontSize: 15, fontWeight: '700', color: '#DC2626' },
});
