/**
 * ==============================================================
 * Fichier : EcranDocument.tsx
 *
 * Description :
 * Écran de lecture d'un document légal, accessible à tout moment
 * (Profil > Support, inscription, réservation) : barre avec retour,
 * puis le document complet.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../../theme';
import { DOCUMENTS_LEGAUX, DocumentId } from './documents';
import VueDocument from './VueDocument';

export default function EcranDocument({ id }: { id: DocumentId }) {
  const router = useRouter();
  const document = DOCUMENTS_LEGAUX[id] ?? DOCUMENTS_LEGAUX.cgu;

  const retour = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <SafeAreaView style={styles.ecran} edges={['top', 'bottom']}>
      <View style={styles.barre}>
        <Pressable onPress={retour} style={styles.boutonRetour} accessibilityRole="button" accessibilityLabel="Retour" hitSlop={8}>
          <Ionicons name="arrow-back" size={24} color={theme.colors.ink} />
        </Pressable>
        <Text style={styles.titreBarre} numberOfLines={1}>{document.titreCourt}</Text>
        <View style={styles.boutonRetour} />
      </View>
      <VueDocument document={document} style={styles.flex} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ecran: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  barre: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    backgroundColor: theme.colors.card,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  boutonRetour: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titreBarre: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
    color: theme.colors.ink,
  },
});
