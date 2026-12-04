/**
 * ==============================================================
 * Fichier : ChampsAccompagnants.tsx
 *
 * Description :
 * « Qui voyage avec vous ? » dans la fenêtre de réservation, dès 2 places :
 * pour chaque place en plus, le nom et prénom de la personne et un choix
 * « Enfant ». Le conducteur sait ainsi qui monte dans son véhicule.
 * Aucune pièce d'identité n'est demandée.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../../../styles/theme';
import type { Accompagnant } from '../../../types/booking';

export const LONGUEUR_MIN_NOM = 2;

/** Un accompagnant est complet quand son nom et prénom est indiqué. */
export const accompagnantComplet = (a?: Accompagnant) => !!a && a.nom.trim().length >= LONGUEUR_MIN_NOM;

interface Props {
  valeurs: Accompagnant[];
  onChange: (valeurs: Accompagnant[]) => void;
  /** Affiche les champs vides en rouge (après un essai de validation) */
  montrerErreurs?: boolean;
  /** Sans titre ni explication : l'écran qui l'affiche les donne déjà (réservation par étapes) */
  sansEntete?: boolean;
}

export default function ChampsAccompagnants({ valeurs, onChange, montrerErreurs, sansEntete }: Props) {
  if (valeurs.length === 0) return null;

  const modifier = (index: number, changement: Partial<Accompagnant>) =>
    onChange(valeurs.map((a, i) => (i === index ? { ...a, ...changement } : a)));

  return (
    <View style={styles.section}>
      {!sansEntete && (
        <>
          <View style={styles.titreLigne}>
            <Text style={styles.titre}>QUI VOYAGE AVEC VOUS ?</Text>
            <View style={styles.badge}>
              <Text style={styles.badgeTexte}>OBLIGATOIRE</Text>
            </View>
          </View>
          <Text style={styles.aide}>
            Indiquez le nom et prénom de chaque personne. Le conducteur saura qui monte dans son véhicule.
            Aucune pièce d'identité n'est demandée.
          </Text>
        </>
      )}

      {valeurs.map((a, index) => {
        const enErreur = montrerErreurs && !accompagnantComplet(a);
        return (
          <View key={index} style={styles.ligne}>
            <Text style={styles.libelle}>Passager {index + 2}</Text>
            <View style={styles.rangee}>
              <View style={[styles.champ, enErreur && styles.champErreur]}>
                <Ionicons name="person-outline" size={18} color={enErreur ? theme.colors.error : theme.colors.textLight} />
                <TextInput
                  style={styles.saisie}
                  placeholder="Nom et prénom"
                  placeholderTextColor={theme.colors.textMuted}
                  value={a.nom}
                  onChangeText={(nom) => modifier(index, { nom })}
                  autoCapitalize="words"
                  autoCorrect={false}
                  maxLength={80}
                  returnKeyType="next"
                  accessibilityLabel={`Nom et prénom du passager ${index + 2}`}
                />
              </View>
              <TouchableOpacity
                style={[styles.enfant, a.enfant && styles.enfantActif]}
                onPress={() => modifier(index, { enfant: !a.enfant })}
                activeOpacity={0.8}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: a.enfant }}
                accessibilityLabel={`Passager ${index + 2} : enfant`}
              >
                <Ionicons
                  name={a.enfant ? 'checkbox' : 'square-outline'}
                  size={18}
                  color={a.enfant ? theme.colors.white : theme.colors.textLight}
                />
                <Text style={[styles.enfantTexte, a.enfant && styles.enfantTexteActif]}>Enfant</Text>
              </TouchableOpacity>
            </View>
            {enErreur && <Text style={styles.erreur}>Indiquez son nom et prénom.</Text>}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 22 },
  titreLigne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titre: { fontSize: 11, fontWeight: '800', color: theme.colors.textLight, letterSpacing: 0.8, marginBottom: 10 },
  badge: { backgroundColor: theme.colors.primary + '18', borderRadius: 7, paddingHorizontal: 7, paddingVertical: 4, marginBottom: 10 },
  badgeTexte: { fontSize: 8, fontWeight: '800', color: theme.colors.primary, letterSpacing: 0.5 },
  aide: { fontSize: 12, color: theme.colors.textLight, marginTop: -3, lineHeight: 17 },
  ligne: { marginTop: 14 },
  libelle: { fontSize: 11, fontWeight: '700', color: theme.colors.textLight, marginBottom: 7 },
  rangee: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  champ: {
    flex: 1,
    minWidth: 0,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  champErreur: { borderColor: theme.colors.error },
  saisie: { flex: 1, fontSize: 15, fontWeight: '700', color: theme.colors.text, marginLeft: 9 },
  enfant: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  enfantActif: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  enfantTexte: { fontSize: 13, fontWeight: '700', color: theme.colors.textLight },
  enfantTexteActif: { color: theme.colors.white },
  erreur: { fontSize: 12, fontWeight: '600', color: theme.colors.error, marginTop: 5 },
});
