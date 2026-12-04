/**
 * Carte du haut de l'écran de choix d'un lieu : le trajet en deux lignes.
 * La ligne du lieu que l'on choisit est le champ de recherche ; l'autre extrémité
 * du trajet (si elle est connue) est rappelée au-dessus ou en dessous.
 */
import React from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Keyboard,
  LayoutChangeEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { nomLieu } from '../../utils/lieu';
import { MODES } from './modes';
import type { ModeChoixLieu } from './types';

interface FloatingSearchCardProps {
  cardTopMargin: number;
  isSearchFocused: boolean;
  setIsSearchFocused: (focused: boolean) => void;
  searchQuery: string;
  handleSearchChange: (text: string) => void;
  handleFocusSearch: () => void;
  isSearching: boolean;
  searchInputRef: React.RefObject<TextInput | null>;
  snapTo: (target: 'expanded' | 'lowered' | 'closed') => void;
  mode: ModeChoixLieu;
  /** Nom de l'autre extrémité du trajet (départ en mode arrivée, arrivée en mode départ) */
  autreLieu?: string | null;
  /** Hauteur de la carte, pour placer la liste des suggestions juste en dessous */
  onHauteur?: (hauteur: number) => void;
}

/** Repère d'un lieu : rond vert (départ), carré rouge (arrivée), rond ambre (étape) */
export function RepereLieu({ role }: { role: ModeChoixLieu }) {
  const allure = MODES[role];
  return (
    <View style={[styles.repereHalo, { backgroundColor: allure.teinte }]}>
      <View style={[role === 'arrivee' ? styles.repereCarre : styles.repereRond, { backgroundColor: allure.couleur }]} />
    </View>
  );
}

export default function FloatingSearchCard({
  cardTopMargin,
  isSearchFocused,
  setIsSearchFocused,
  searchQuery,
  handleSearchChange,
  handleFocusSearch,
  isSearching,
  searchInputRef,
  snapTo,
  mode,
  autreLieu,
  onHauteur,
}: FloatingSearchCardProps) {
  const allure = MODES[mode];
  const autre = autreLieu ? nomLieu(autreLieu) : '';
  const roleAutre: ModeChoixLieu = mode === 'arrivee' ? 'depart' : 'arrivee';
  const autreAuDessus = !!autre && mode === 'arrivee';
  const autreEnDessous = !!autre && mode === 'depart';

  const fermerRecherche = () => {
    Keyboard.dismiss();
    setIsSearchFocused(false);
  };

  const ligneAutre = (
    <View style={styles.ligneAutre}>
      <RepereLieu role={roleAutre} />
      <Text style={styles.texteAutre} numberOfLines={1}>{autre}</Text>
    </View>
  );

  return (
    <View
      style={[styles.carte, { top: cardTopMargin }]}
      onLayout={(e: LayoutChangeEvent) => onHauteur?.(e.nativeEvent.layout.height)}
    >
      <TouchableOpacity
        style={styles.retour}
        onPress={isSearchFocused ? fermerRecherche : () => snapTo('closed')}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityRole="button"
        aria-label={isSearchFocused ? 'Fermer la recherche' : 'Retour'}
      >
        <Ionicons name="arrow-back" size={21} color="#0F172A" />
      </TouchableOpacity>

      <View style={styles.lignes}>
        {autreAuDessus && (
          <>
            {ligneAutre}
            <View style={styles.liaison} />
          </>
        )}

        <View style={styles.ligneRecherche}>
          <RepereLieu role={mode} />
          <View
            style={[
              styles.champ,
              isSearchFocused && { borderColor: allure.couleur, backgroundColor: '#FFFFFF' },
            ]}
          >
            <TextInput
              ref={searchInputRef}
              style={styles.saisie}
              placeholder={allure.question}
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={handleSearchChange}
              onFocus={handleFocusSearch}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              autoFocus={true}
              aria-label={allure.question}
            />
            {isSearching ? (
              <ActivityIndicator size="small" color={allure.couleur} />
            ) : searchQuery.length > 0 ? (
              <TouchableOpacity
                onPress={() => handleSearchChange('')}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                aria-label="Effacer la recherche"
              >
                <Ionicons name="close-circle" size={19} color="#94A3B8" />
              </TouchableOpacity>
            ) : isSearchFocused ? (
              <TouchableOpacity
                onPress={fermerRecherche}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                aria-label="Voir la carte"
              >
                <Ionicons name="map-outline" size={19} color={allure.fonce} />
              </TouchableOpacity>
            ) : (
              <Ionicons name="search" size={17} color="#94A3B8" />
            )}
          </View>
        </View>

        {autreEnDessous && (
          <>
            <View style={styles.liaison} />
            {ligneAutre}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  carte: {
    position: 'absolute',
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingVertical: 10,
    paddingLeft: 8,
    paddingRight: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 18,
    elevation: 10,
    zIndex: 100,
  },
  retour: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    marginRight: 4,
  },
  lignes: {
    flex: 1,
  },
  ligneAutre: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 32,
    gap: 10,
  },
  texteAutre: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#475569',
  },
  liaison: {
    marginLeft: 10,
    width: 2,
    height: 8,
    borderRadius: 1,
    backgroundColor: '#CBD5E1',
  },
  ligneRecherche: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  champ: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 14,
    paddingHorizontal: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1.5,
    borderColor: 'transparent',
    gap: 8,
  },
  saisie: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '600',
    color: '#0F172A',
    paddingVertical: 8,
  },
  repereHalo: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repereRond: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  repereCarre: {
    width: 11,
    height: 11,
    borderRadius: 3,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
});
