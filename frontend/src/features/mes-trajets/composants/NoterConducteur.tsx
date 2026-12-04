/**
 * ==============================================================
 * Fichier : NoterConducteur.tsx
 *
 * Description :
 * Fenêtre « Noter le conducteur » après un trajet terminé : 1 à 5 étoiles,
 * envoyées à /users/<conducteur>/rate/ (une note par trajet, vérifiée par le serveur).
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../../../styles/theme';

const LIBELLES = ['', 'Mauvais', 'Moyen', 'Bien', 'Très bien', 'Excellent'];

interface Props {
  visible: boolean;
  nomConducteur?: string;
  envoi: boolean;
  onEnvoyer: (note: number) => void;
  onFermer: () => void;
}

export function NoterConducteur({ visible, nomConducteur, envoi, onEnvoyer, onFermer }: Props) {
  const [note, setNote] = useState(0);
  useEffect(() => { if (visible) setNote(0); }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onFermer}>
      <Pressable style={styles.fond} onPress={envoi ? undefined : onFermer}>
        <Pressable style={styles.fenetre} onPress={() => {}}>
          <Text style={styles.titre}>Noter {nomConducteur || 'le conducteur'}</Text>
          <Text style={styles.sousTitre}>Comment s'est passé votre trajet ?</Text>
          <View style={styles.etoiles} accessibilityRole="adjustable" accessibilityLabel={`Note : ${note} sur 5`}>
            {[1, 2, 3, 4, 5].map((n) => (
              <TouchableOpacity key={n} onPress={() => setNote(n)} hitSlop={6} accessibilityLabel={`${n} étoile${n > 1 ? 's' : ''}`}>
                <Ionicons name={n <= note ? 'star' : 'star-outline'} size={38} color={n <= note ? '#EAB308' : '#CBD5E1'} />
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.libelle}>{LIBELLES[note] || ' '}</Text>
          <TouchableOpacity
            style={[styles.bouton, (!note || envoi) && styles.boutonInactif]}
            disabled={!note || envoi}
            onPress={() => onEnvoyer(note)}
          >
            {envoi ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.boutonTexte}>Envoyer la note</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={styles.plusTard} onPress={onFermer} disabled={envoi}>
            <Text style={styles.plusTardTexte}>Plus tard</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'center', padding: 24 },
  fenetre: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 24, alignItems: 'center' },
  titre: { fontSize: 18, fontWeight: '800', color: theme.colors.text, textAlign: 'center' },
  sousTitre: { fontSize: 14, color: theme.colors.textLight, marginTop: 6, textAlign: 'center' },
  etoiles: { flexDirection: 'row', gap: 8, marginTop: 20 },
  libelle: { fontSize: 13, fontWeight: '600', color: theme.colors.textLight, marginTop: 10, minHeight: 18 },
  bouton: {
    alignSelf: 'stretch', minHeight: 48, borderRadius: 12, backgroundColor: theme.colors.primary,
    alignItems: 'center', justifyContent: 'center', marginTop: 18,
  },
  boutonInactif: { opacity: 0.45 },
  boutonTexte: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  plusTard: { paddingVertical: 12, marginTop: 4 },
  plusTardTexte: { fontSize: 14, fontWeight: '600', color: theme.colors.textLight },
});
