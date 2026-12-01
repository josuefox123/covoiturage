/**
 * ==============================================================
 * Fichier : PhotoMessage.tsx
 *
 * Description :
 * Photo dans une bulle de discussion (proportions respectées) et
 * visionneuse plein écran au toucher. Pendant l'envoi, la photo
 * est grisée avec un indicateur ; en cas d'échec, « Réessayer ».
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Taille fixe dans la bulle : la liste ne « saute » pas quand la photo se charge.
// La photo entière s'affiche au toucher.
const LARGEUR = 230;
const HAUTEUR = 250;

interface PhotoProps {
  uri: string;
  envoiEnCours?: boolean;
  echec?: boolean;
  onReessayer?: () => void;
}

export function PhotoMessage({ uri, envoiEnCours, echec, onReessayer }: PhotoProps) {
  const [ouverte, setOuverte] = useState(false);
  const [erreurChargement, setErreurChargement] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => (echec ? onReessayer?.() : !envoiEnCours && setOuverte(true))}
        accessibilityRole="imagebutton"
        accessibilityLabel={echec ? 'Photo non envoyée. Toucher pour réessayer' : 'Photo. Toucher pour agrandir'}
        style={[styles.cadre, { width: LARGEUR, height: HAUTEUR }]}
      >
        {erreurChargement ? (
          <View style={styles.indisponible}>
            <Ionicons name="image-outline" size={30} color="#94A3B8" />
            <Text style={styles.indisponibleTexte}>Photo indisponible</Text>
          </View>
        ) : (
          <Image source={{ uri }} style={styles.image} resizeMode="cover" onError={() => setErreurChargement(true)} />
        )}
        {(envoiEnCours || echec) && (
          <View style={styles.voile}>
            {envoiEnCours ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <View style={styles.reessayer}>
                <Ionicons name="refresh" size={18} color="#FFFFFF" />
                <Text style={styles.reessayerTexte}>Réessayer</Text>
              </View>
            )}
          </View>
        )}
      </Pressable>
      <VisionneusePhoto uri={uri} visible={ouverte} onFermer={() => setOuverte(false)} />
    </>
  );
}

/** Photo en plein écran sur fond noir. */
export function VisionneusePhoto({ uri, visible, onFermer, legende }: { uri: string; visible: boolean; onFermer: () => void; legende?: string | null }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onFermer} statusBarTranslucent>
      <StatusBar barStyle="light-content" />
      <View style={styles.plein}>
        <Image source={{ uri }} style={styles.imagePleine} resizeMode="contain" />
        <Pressable
          onPress={onFermer}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Fermer la photo"
          style={[styles.fermer, { top: insets.top + 12 }]}
        >
          <Ionicons name="close" size={26} color="#FFFFFF" />
        </Pressable>
        {legende ? (
          <View style={[styles.legende, { paddingBottom: insets.bottom + 16 }]}>
            <Text style={styles.legendeTexte}>{legende}</Text>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  cadre: { borderRadius: 14, overflow: 'hidden', backgroundColor: '#E2E8F0' },
  image: { width: '100%', height: '100%' },
  indisponible: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  indisponibleTexte: { fontSize: 12, color: '#64748B' },
  voile: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15,23,42,0.45)', alignItems: 'center', justifyContent: 'center' },
  reessayer: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.55)' },
  reessayerTexte: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  plein: { flex: 1, backgroundColor: '#000000', justifyContent: 'center' },
  imagePleine: { width: '100%', height: '100%' },
  fermer: { position: 'absolute', right: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  legende: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 14, paddingHorizontal: 20, backgroundColor: 'rgba(0,0,0,0.55)' },
  legendeTexte: { color: '#FFFFFF', fontSize: 15, lineHeight: 21 },
});
