/**
 * ==============================================================
 * Fichier : PiedDePageTrajet.tsx
 *
 * Description :
 * Pied de page fixe de l'écran « Détail du trajet » : une phrase d'aide
 * (où en est la réservation), puis le prix, la messagerie et les boutons
 * de réservation (passés en children).
 *
 * Projet : Zemy
 * ==============================================================
 */
import { formatNumber } from '../../../utils/money';
import React from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CustomAlert } from '../../../utils/CustomAlert';
import { C, SHmd } from './theme-trajet';
import type { TonAide } from './BoutonReservation';

interface PiedDePageTrajetProps {
  prixParPlace: number | undefined;
  isMid: boolean;
  canChat: boolean;
  chatLoading: boolean;
  isOwnRide: boolean;
  myBooking: any;
  paddingBottom: number;
  onOpenChat: () => void;
  children: React.ReactNode; // Le BoutonReservation
  /** Masque le prix (déjà visible sur le bouton « Payer … » ou dans la page) pour laisser la place aux boutons. */
  masquerPrix?: boolean;
  /** Phrase d'aide au-dessus des boutons (voir aideReservation). */
  aide?: { texte: string; ton: TonAide } | null;
}

const TONS_AIDE: Record<TonAide, { fond: string; texte: string; icone: keyof typeof Ionicons.glyphMap }> = {
  info: { fond: '#EBF4FF', texte: '#1E4E9C', icone: 'information-circle' },
  succes: { fond: '#ECFDF3', texte: '#166534', icone: 'checkmark-circle' },
  attention: { fond: '#FFF7E6', texte: '#92400E', icone: 'time' },
  neutre: { fond: '#F1F5F9', texte: '#475569', icone: 'information-circle' },
};

export function PiedDePageTrajet({
  prixParPlace,
  isMid,
  canChat,
  chatLoading,
  isOwnRide,
  myBooking,
  paddingBottom,
  onOpenChat,
  children,
  masquerPrix = false,
  aide,
}: PiedDePageTrajetProps) {
  const { width } = useWindowDimensions();
  const etroit = width < 360;

  const handleChat = () => {
    if (isOwnRide) {
      onOpenChat();
    } else if (myBooking && (myBooking.payment_status === 'paid' || myBooking.payment_status === 'escrow')) {
      onOpenChat();
    } else if (myBooking) {
      CustomAlert.alert('Messagerie', 'La discussion avec le conducteur s’ouvre dès que votre place est payée.');
    } else {
      CustomAlert.alert('Messagerie', 'Réservez une place pour pouvoir écrire au conducteur.');
    }
  };

  const ton = aide ? TONS_AIDE[aide.ton] : null;

  return (
    <View style={[styles.footer, { paddingBottom: Math.max(14, paddingBottom + 8) }]}>
      {aide && ton && (
        <View style={[styles.aide, { backgroundColor: ton.fond }]} accessibilityLiveRegion="polite">
          <Ionicons name={ton.icone} size={16} color={ton.texte} style={styles.aideIcone} />
          <Text style={[styles.aideTexte, { color: ton.texte }]}>{aide.texte}</Text>
        </View>
      )}

      <View style={styles.ligne}>
        {!masquerPrix && (
          <View style={styles.prix} accessible accessibilityLabel={`${formatNumber(prixParPlace)} francs CFA ${isMid ? 'pour votre parcours' : 'par place'}`}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              <Text style={[styles.prixMontant, etroit && { fontSize: 18 }]}>{formatNumber(prixParPlace)}</Text>
              <Text style={styles.prixDevise}> FCFA</Text>
            </Text>
            <Text style={styles.prixUnite} numberOfLines={1}>
              {isMid ? 'votre parcours' : 'par place'}
            </Text>
          </View>
        )}

        <Pressable
          style={({ pressed }) => [styles.chat, !canChat && styles.chatInactif, pressed && { opacity: 0.7 }]}
          onPress={handleChat}
          disabled={chatLoading}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Écrire au conducteur"
          accessibilityState={{ disabled: !canChat, busy: chatLoading }}
        >
          {chatLoading
            ? <ActivityIndicator color={C.primary} size="small" />
            : <Ionicons name="chatbubble-ellipses-outline" size={22} color={canChat ? C.primary : C.textLight} />}
        </Pressable>

        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingTop: 12,
    borderTopWidth: 1, borderTopColor: '#EEF2F6',
    borderTopLeftRadius: 22, borderTopRightRadius: 22,
    ...SHmd,
  },
  aide: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, marginBottom: 10,
  },
  aideIcone: { marginTop: 1 },
  aideTexte: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  prix: { maxWidth: '34%', paddingRight: 2 },
  prixMontant: { fontSize: 20, fontWeight: '900', color: C.text },
  prixDevise: { fontSize: 13, color: C.textSec, fontWeight: '700' },
  prixUnite: { fontSize: 12, color: C.textSec, marginTop: 1 },
  chat: {
    width: 52, height: 52, borderRadius: 16,
    borderWidth: 1.5, borderColor: C.primary + '40',
    backgroundColor: C.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },
  chatInactif: { borderColor: C.borderMid, backgroundColor: '#F8FAFC' },
});
