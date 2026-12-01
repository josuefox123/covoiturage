/**
 * ==============================================================
 * Fichier : FenetrePhoto.tsx
 *
 * Description :
 * Aperçu d'une photo avant envoi (comme WhatsApp) : la photo en
 * grand, une légende facultative et le bouton d'envoi.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface Props {
  uri: string | null;
  onFermer: () => void;
  onEnvoyer: (legende: string) => void;
}

export default function FenetrePhoto({ uri, onFermer, onEnvoyer }: Props) {
  const insets = useSafeAreaInsets();
  const [legende, setLegende] = useState('');

  useEffect(() => {
    if (uri) setLegende('');
  }, [uri]);

  return (
    <Modal visible={!!uri} animationType="slide" onRequestClose={onFermer} statusBarTranslucent>
      <StatusBar barStyle="light-content" />
      <KeyboardAvoidingView style={styles.ecran} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.entete, { paddingTop: insets.top + 8 }]}>
          <Pressable onPress={onFermer} hitSlop={10} accessibilityRole="button" accessibilityLabel="Annuler l'envoi" style={styles.rond}>
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={styles.titre}>Envoyer une photo</Text>
          <View style={{ width: 44 }} />
        </View>

        {uri ? <Image source={{ uri }} style={styles.photo} resizeMode="contain" /> : null}

        <View style={[styles.pied, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <TextInput
            style={styles.legende}
            placeholder="Ajouter une légende…"
            placeholderTextColor="rgba(255,255,255,0.6)"
            value={legende}
            onChangeText={setLegende}
            multiline
            maxLength={500}
          />
          <Pressable
            onPress={() => onEnvoyer(legende.trim())}
            accessibilityRole="button"
            accessibilityLabel="Envoyer la photo"
            style={({ pressed }) => [styles.envoyer, pressed && { opacity: 0.85 }]}
          >
            <Ionicons name="send" size={20} color="#FFFFFF" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: '#000000' },
  entete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 8 },
  rond: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  titre: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  photo: { flex: 1, width: '100%' },
  pied: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 12, paddingTop: 10, backgroundColor: 'rgba(0,0,0,0.85)' },
  legende: {
    flex: 1, minHeight: 46, maxHeight: 110, borderRadius: 23, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12,
    backgroundColor: 'rgba(255,255,255,0.14)', color: '#FFFFFF', fontSize: 15,
  },
  envoyer: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center' },
});
