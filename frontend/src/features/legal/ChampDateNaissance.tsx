/**
 * ==============================================================
 * Fichier : ChampDateNaissance.tsx
 *
 * Description :
 * Saisie de la date de naissance en trois champs, comme à la création
 * d'un compte Google : Jour (chiffres), Mois (liste), Année (chiffres).
 * Utilisé à l'inscription et sur l'écran qui la demande aux comptes
 * créés avant qu'elle soit obligatoire.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useRef, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../../theme';
import { MOIS, SaisieDate } from './dateNaissance';

interface Props {
  valeur: SaisieDate;
  onChange: (valeur: SaisieDate) => void;
  /** Message affiché sous les champs (date incomplète, moins de 18 ans…). */
  erreur?: string | null;
  /** Fond des champs (blanc sur une page blanche, gris clair dans un formulaire). */
  fondChamp?: string;
}

export default function ChampDateNaissance({ valeur, onChange, erreur, fondChamp = '#FFFFFF' }: Props) {
  const insets = useSafeAreaInsets();
  const [listeMois, setListeMois] = useState(false);
  const refAnnee = useRef<React.ComponentRef<typeof TextInput>>(null);
  const enErreur = !!erreur;
  const bordure = enErreur ? theme.colors.error : theme.colors.border;

  const choisirMois = (mois: number) => {
    onChange({ ...valeur, mois });
    setListeMois(false);
    if (!valeur.annee) setTimeout(() => refAnnee.current?.focus(), 250);
  };

  return (
    <View>
      <View style={styles.ligne}>
        <View style={styles.colJour}>
          <Text style={styles.etiquette}>Jour</Text>
          <TextInput
            style={[styles.champ, { borderColor: bordure, backgroundColor: fondChamp }]}
            value={valeur.jour}
            onChangeText={(t) => onChange({ ...valeur, jour: t.replace(/\D/g, '').slice(0, 2) })}
            keyboardType="number-pad"
            maxLength={2}
            placeholder="JJ"
            placeholderTextColor={theme.colors.textMuted}
            accessibilityLabel="Jour de naissance"
          />
        </View>

        <View style={styles.colMois}>
          <Text style={styles.etiquette}>Mois</Text>
          <Pressable
            onPress={() => setListeMois(true)}
            style={[styles.champ, styles.champMois, { borderColor: bordure, backgroundColor: fondChamp }]}
            accessibilityRole="button"
            accessibilityLabel={valeur.mois ? `Mois de naissance : ${MOIS[valeur.mois - 1]}` : 'Choisir le mois de naissance'}
          >
            <Text style={[styles.texteMois, !valeur.mois && styles.texteVide]} numberOfLines={1}>
              {valeur.mois ? MOIS[valeur.mois - 1] : 'Mois'}
            </Text>
            <Ionicons name="chevron-down" size={18} color={theme.colors.textLight} />
          </Pressable>
        </View>

        <View style={styles.colAnnee}>
          <Text style={styles.etiquette}>Année</Text>
          <TextInput
            ref={refAnnee}
            style={[styles.champ, { borderColor: bordure, backgroundColor: fondChamp }]}
            value={valeur.annee}
            onChangeText={(t) => onChange({ ...valeur, annee: t.replace(/\D/g, '').slice(0, 4) })}
            keyboardType="number-pad"
            maxLength={4}
            placeholder="AAAA"
            placeholderTextColor={theme.colors.textMuted}
            accessibilityLabel="Année de naissance"
          />
        </View>
      </View>

      {enErreur && (
        <View style={styles.ligneErreur} accessibilityLiveRegion="polite">
          <Ionicons name="alert-circle" size={16} color={theme.colors.error} />
          <Text style={styles.texteErreur}>{erreur}</Text>
        </View>
      )}

      <Modal visible={listeMois} transparent animationType="fade" onRequestClose={() => setListeMois(false)}>
        <Pressable style={styles.voile} onPress={() => setListeMois(false)} accessibilityLabel="Fermer la liste des mois">
          <Pressable style={[styles.feuille, { paddingBottom: insets.bottom + 8 }]} onPress={() => {}}>
            <Text style={styles.titreFeuille}>Mois de naissance</Text>
            <FlatList
              data={MOIS}
              keyExtractor={(m) => m}
              renderItem={({ item, index }) => {
                const choisi = valeur.mois === index + 1;
                return (
                  <Pressable
                    onPress={() => choisirMois(index + 1)}
                    style={({ pressed }) => [styles.optionMois, pressed && styles.optionPressee]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: choisi }}
                  >
                    <Text style={[styles.texteOption, choisi && styles.texteOptionChoisie]}>{item}</Text>
                    {choisi && <Ionicons name="checkmark" size={20} color={theme.colors.primary} />}
                  </Pressable>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  ligne: {
    flexDirection: 'row',
    gap: 10,
  },
  colJour: { flex: 0.9 },
  colMois: { flex: 1.6 },
  colAnnee: { flex: 1.15 },
  etiquette: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.textLight,
    marginBottom: 6,
  },
  champ: {
    height: 54,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 17,
    color: theme.colors.text,
  },
  champMois: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 10,
  },
  texteMois: {
    flex: 1,
    fontSize: 17,
    color: theme.colors.text,
    textTransform: 'capitalize',
  },
  texteVide: {
    color: theme.colors.textMuted,
  },
  ligneErreur: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  texteErreur: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
    color: theme.colors.error,
  },
  voile: {
    flex: 1,
    backgroundColor: 'rgba(19, 32, 59, 0.45)',
    justifyContent: 'flex-end',
  },
  feuille: {
    maxHeight: '75%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 20,
  },
  titreFeuille: {
    fontSize: 17,
    fontWeight: '700',
    color: theme.colors.ink,
    paddingHorizontal: 24,
    marginBottom: 8,
  },
  optionMois: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    minHeight: 50,
  },
  optionPressee: {
    backgroundColor: theme.colors.grayLighter,
  },
  texteOption: {
    fontSize: 16,
    color: theme.colors.text,
    textTransform: 'capitalize',
  },
  texteOptionChoisie: {
    fontWeight: '700',
    color: theme.colors.primary,
  },
});
