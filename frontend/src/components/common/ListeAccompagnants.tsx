/**
 * ==============================================================
 * Fichier : ListeAccompagnants.tsx
 *
 * Description :
 * Côté conducteur : qui voyage avec le passager (nom et prénom, mention
 * « enfant »). Rien n'est affiché si la réservation n'en a pas.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { lireAccompagnants } from '../../utils/accompagnants';

interface Props {
  liste?: unknown;
  /** Version plus petite pour les cartes de passagers */
  compact?: boolean;
}

export default function ListeAccompagnants({ liste, compact }: Props) {
  const personnes = lireAccompagnants(liste);
  if (personnes.length === 0) return null;

  return (
    <View style={[styles.bloc, compact && styles.blocCompact]} accessibilityLabel={`Avec : ${personnes.map((p) => p.nom + (p.enfant ? ', enfant' : '')).join(' ; ')}`}>
      <View style={styles.entete}>
        <Ionicons name="people-outline" size={compact ? 13 : 15} color="#475569" />
        <Text style={[styles.titre, compact && styles.titreCompact]}>Avec</Text>
      </View>
      <View style={styles.noms}>
        {personnes.map((p, i) => (
          <View key={`${p.nom}-${i}`} style={styles.personne}>
            <Text style={[styles.nom, compact && styles.nomCompact]} numberOfLines={1}>{p.nom}</Text>
            {p.enfant && (
              <View style={styles.enfant}>
                <Text style={styles.enfantTexte}>enfant</Text>
              </View>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 8 },
  blocCompact: { marginTop: 4, gap: 6 },
  entete: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 1 },
  titre: { fontSize: 13, fontWeight: '700', color: '#475569' },
  titreCompact: { fontSize: 11 },
  noms: { flex: 1, minWidth: 0, gap: 3 },
  personne: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nom: { flexShrink: 1, fontSize: 13, fontWeight: '600', color: '#0F172A' },
  nomCompact: { fontSize: 11, color: '#334155' },
  enfant: { backgroundColor: '#FEF3C7', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  enfantTexte: { fontSize: 10, fontWeight: '800', color: '#92400E' },
});
