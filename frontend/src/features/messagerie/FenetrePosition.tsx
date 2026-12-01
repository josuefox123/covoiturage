/**
 * ==============================================================
 * Fichier : FenetrePosition.tsx
 *
 * Description :
 * Avant d'envoyer sa position (comme WhatsApp) : on affiche la carte
 * de la position actuelle, l'adresse et la précision, puis
 * « Envoyer ma position ». Gère le refus d'accès et le GPS coupé.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CartePosition from './CartePosition';
import { ErreurPosition, obtenirPositionActuelle, PositionPartagee } from './position';

interface Props {
  visible: boolean;
  onFermer: () => void;
  onEnvoyer: (position: PositionPartagee) => void;
}

export default function FenetrePosition({ visible, onFermer, onEnvoyer }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [position, setPosition] = useState<PositionPartagee | null>(null);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState<ErreurPosition | null>(null);

  const localiser = useCallback(async () => {
    setChargement(true);
    setErreur(null);
    setPosition(null);
    try {
      setPosition(await obtenirPositionActuelle());
    } catch (e: any) {
      setErreur(e instanceof ErreurPosition ? e : new ErreurPosition('indisponible', 'Position introuvable. Réessayez dans un instant.'));
    } finally {
      setChargement(false);
    }
  }, []);

  useEffect(() => {
    if (visible) localiser();
  }, [visible, localiser]);

  const largeurCarte = Math.min(width, 520) - 40;
  const precision = position?.precision ? Math.round(position.precision) : null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onFermer} statusBarTranslucent>
      <Pressable style={styles.fond} onPress={onFermer} accessibilityLabel="Fermer" />
      <View style={[styles.feuille, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
        <View style={styles.poignee} />
        <Text style={styles.titre}>Envoyer votre position</Text>
        <Text style={styles.sousTitre}>Votre correspondant pourra l’ouvrir dans Google Maps pour vous retrouver.</Text>

        <View style={styles.zone}>
          {chargement && (
            <View style={[styles.attente, { width: largeurCarte }]}>
              <ActivityIndicator color="#2563EB" />
              <Text style={styles.attenteTexte}>Recherche de votre position…</Text>
            </View>
          )}
          {!chargement && erreur && (
            <View style={[styles.attente, { width: largeurCarte }]}>
              <Ionicons name={erreur.raison === 'permission' ? 'lock-closed-outline' : 'locate-outline'} size={28} color="#B45309" />
              <Text style={styles.erreurTexte}>{erreur.message}</Text>
              {erreur.raison === 'permission' && (
                <Pressable onPress={() => Linking.openSettings().catch(() => {})} accessibilityRole="button">
                  <Text style={styles.lien}>Ouvrir les réglages</Text>
                </Pressable>
              )}
            </View>
          )}
          {!chargement && position && (
            <CartePosition lat={position.lat} lng={position.lng} adresse={position.adresse} largeur={largeurCarte} hauteurCarte={170} apercu />
          )}
        </View>

        {precision !== null && !chargement && (
          <Text style={styles.precision}>Précision : environ {precision} m</Text>
        )}

        <View style={styles.actions}>
          <Pressable onPress={onFermer} accessibilityRole="button" style={({ pressed }) => [styles.bouton, styles.secondaire, pressed && { opacity: 0.8 }]}>
            <Text style={styles.secondaireTexte}>Annuler</Text>
          </Pressable>
          {erreur ? (
            <Pressable onPress={localiser} accessibilityRole="button" style={({ pressed }) => [styles.bouton, styles.principal, pressed && { opacity: 0.85 }]}>
              <Ionicons name="refresh" size={18} color="#FFFFFF" />
              <Text style={styles.principalTexte}>Réessayer</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => position && onEnvoyer(position)}
              disabled={!position}
              accessibilityRole="button"
              accessibilityState={{ disabled: !position }}
              style={({ pressed }) => [styles.bouton, styles.principal, !position && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
            >
              <Ionicons name="send" size={16} color="#FFFFFF" />
              <Text style={styles.principalTexte}>Envoyer ma position</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)' },
  feuille: {
    backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingTop: 10, alignItems: 'center',
  },
  poignee: { width: 40, height: 5, borderRadius: 3, backgroundColor: '#CBD5E1', marginBottom: 14 },
  titre: { fontSize: 18, fontWeight: '800', color: '#0F172A', alignSelf: 'flex-start' },
  sousTitre: { fontSize: 14, lineHeight: 20, color: '#475569', marginTop: 4, alignSelf: 'flex-start' },
  zone: { marginTop: 16, minHeight: 170, alignItems: 'center', justifyContent: 'center' },
  attente: { minHeight: 170, borderRadius: 14, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 16 },
  attenteTexte: { fontSize: 14, color: '#475569' },
  erreurTexte: { fontSize: 14, lineHeight: 20, color: '#7C2D12', textAlign: 'center' },
  lien: { fontSize: 14, fontWeight: '700', color: '#2563EB', paddingVertical: 4 },
  precision: { alignSelf: 'flex-start', fontSize: 12, color: '#64748B', marginTop: 8 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18, alignSelf: 'stretch' },
  bouton: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  secondaire: { backgroundColor: '#F1F5F9' },
  secondaireTexte: { fontSize: 15, fontWeight: '700', color: '#334155' },
  principal: { flex: 1, backgroundColor: '#2563EB' },
  principalTexte: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
});
