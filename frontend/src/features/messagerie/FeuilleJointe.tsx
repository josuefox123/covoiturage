/**
 * ==============================================================
 * Fichier : FeuilleJointe.tsx
 *
 * Description :
 * Menu « Joindre » de la messagerie (comme WhatsApp) : une rangée
 * de grands boutons ronds — Galerie, Appareil photo, Position…
 *
 * Projet : Zemy
 * ==============================================================
 */
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface OptionJointe {
  cle: string;
  libelle: string;
  icone: keyof typeof Ionicons.glyphMap;
  couleur: string;
  onPress: () => void;
}

export default function FeuilleJointe({ visible, onFermer, options }: { visible: boolean; onFermer: () => void; options: OptionJointe[] }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onFermer} statusBarTranslucent>
      <Pressable style={styles.fond} onPress={onFermer} accessibilityLabel="Fermer le menu" />
      <View style={[styles.feuille, { paddingBottom: Math.max(insets.bottom, 12) + 10 }]}>
        <View style={styles.poignee} />
        <Text style={styles.titre}>Joindre</Text>
        <View style={styles.grille}>
          {options.map((o) => (
            <Pressable
              key={o.cle}
              onPress={() => { onFermer(); setTimeout(o.onPress, 250); }}
              accessibilityRole="button"
              accessibilityLabel={o.libelle}
              style={({ pressed }) => [styles.option, pressed && { opacity: 0.7 }]}
            >
              <View style={[styles.rond, { backgroundColor: o.couleur }]}>
                <Ionicons name={o.icone} size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.libelle} numberOfLines={1}>{o.libelle}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, backgroundColor: 'rgba(15,23,42,0.4)' },
  feuille: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10 },
  poignee: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#CBD5E1', marginBottom: 12 },
  titre: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginBottom: 16 },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { width: 88, alignItems: 'center', gap: 8, paddingVertical: 6 },
  rond: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  libelle: { fontSize: 13, fontWeight: '600', color: '#334155' },
});
