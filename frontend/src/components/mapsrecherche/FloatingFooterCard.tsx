/**
 * Carte du bas de l'écran de choix d'un lieu : le lieu visé, la route jusqu'à
 * l'autre extrémité du trajet, le repère précis et la confirmation.
 */
import React from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Animated,
  Dimensions,
  Keyboard,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LocationData, ModeChoixLieu } from './types';
import { MODES } from './modes';
import type { TypeVehicule } from '../carte/vehiculeCarte';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

/** Route entre les deux extrémités : en calcul, trouvée, ou pas de route */
export type InfoTrajet = { etat: 'calcul' } | { etat: 'ok'; distance: string; duree: string } | { etat: 'echec' };

const ICONE_VEHICULE: Record<TypeVehicule, React.ComponentProps<typeof MaterialCommunityIcons>['name']> = {
  voiture: 'car',
  moto: 'motorbike',
  tricycle: 'rickshaw',
};

interface FloatingFooterCardProps {
  panY: Animated.Value;
  panResponder: any;
  isLoadingAddress: boolean;
  selectedLocation: LocationData | null;
  isFavorite: boolean;
  setIsFavorite: (fav: boolean) => void;
  customLocationName: string;
  setCustomLocationName: (text: string) => void;
  handleConfirmLocation: () => void;
  nearbySuggestions: LocationData[];
  onSelectNearby: (loc: LocationData) => void;
  mode: ModeChoixLieu;
  infoTrajet: InfoTrajet | null;
  typeVehicule?: TypeVehicule | null;
  /** Partie de l'écran couverte par le clavier : le panneau se pose juste au-dessus */
  leveeClavier?: number;
  /** Hauteur du panneau tant que le clavier est ouvert (pour ne pas sortir de l'écran) */
  hauteurAvecClavier?: number;
}

export default function FloatingFooterCard({
  panY,
  panResponder,
  isLoadingAddress,
  selectedLocation,
  isFavorite,
  setIsFavorite,
  customLocationName,
  setCustomLocationName,
  handleConfirmLocation,
  nearbySuggestions,
  onSelectNearby,
  mode,
  infoTrajet,
  typeVehicule,
  leveeClavier = 0,
  hauteurAvecClavier,
}: FloatingFooterCardProps) {
  const insets = useSafeAreaInsets();
  const allure = MODES[mode];
  const repereVide = customLocationName.trim().length === 0;
  const peutConfirmer = !!selectedLocation && !isLoadingAddress;
  const clavierOuvert = leveeClavier > 0;

  return (
    <Animated.View
      style={[
        styles.carte,
        {
          bottom: leveeClavier,
          ...(hauteurAvecClavier ? { height: hauteurAvecClavier } : null),
          transform: [
            {
              translateY: panY.interpolate({
                inputRange: [-100, 0, SCREEN_HEIGHT],
                outputRange: [0, 0, SCREEN_HEIGHT],
                extrapolate: 'clamp',
              }),
            },
          ],
        },
      ]}
    >
      {/* En-tête : zone qui se glisse pour abaisser la carte */}
      <View {...panResponder.panHandlers} style={styles.zoneGlisse}>
        <View style={styles.poignee} />

        <View style={styles.entete}>
          <View style={[styles.pastilleMode, { backgroundColor: allure.teinte }]}>
            <View style={[mode === 'arrivee' ? styles.pointCarre : styles.pointRond, { backgroundColor: allure.couleur }]} />
            <Text style={[styles.texteMode, { color: allure.fonce }]}>{allure.libelle}</Text>
          </View>
          <TouchableOpacity
            style={styles.etoile}
            onPress={() => setIsFavorite(!isFavorite)}
            activeOpacity={0.7}
            aria-label={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          >
            <Ionicons name={isFavorite ? 'star' : 'star-outline'} size={20} color={isFavorite ? '#F59E0B' : '#94A3B8'} />
          </TouchableOpacity>
        </View>

        {isLoadingAddress ? (
          <View style={styles.chargement}>
            <ActivityIndicator size="small" color={allure.couleur} />
            <Text style={styles.texteChargement}>Recherche du lieu...</Text>
          </View>
        ) : (
          <>
            <Text style={styles.titre} numberOfLines={1}>
              {selectedLocation?.name || 'Déplacez la carte pour choisir'}
            </Text>
            <Text style={styles.adresse} numberOfLines={1}>
              {selectedLocation?.address || "L'épingle marque le lieu exact"}
            </Text>
          </>
        )}
      </View>

      {/* Route jusqu'à l'autre extrémité du trajet (masquée pendant la saisie du repère :
          la place va au bouton « Confirmer », juste au-dessus du clavier) */}
      {infoTrajet && !clavierOuvert && (
        <View style={styles.trajet}>
          <View style={styles.iconeTrajet}>
            <MaterialCommunityIcons name={ICONE_VEHICULE[typeVehicule || 'voiture']} size={17} color="#1D4ED8" />
          </View>
          {infoTrajet.etat === 'calcul' ? (
            <>
              <Text style={styles.texteTrajet}>Calcul de l'itinéraire...</Text>
              <ActivityIndicator size="small" color="#2563EB" />
            </>
          ) : infoTrajet.etat === 'ok' ? (
            <Text style={styles.texteTrajet} numberOfLines={1}>
              <Text style={styles.texteTrajetFort}>{infoTrajet.distance}</Text>
              {'  ·  '}
              {infoTrajet.duree} de route
            </Text>
          ) : (
            <Text style={styles.texteTrajet} numberOfLines={1}>Itinéraire routier indisponible</Text>
          )}
        </View>
      )}

      {/* Repère précis */}
      <Text style={styles.libelleRepere}>Repère pour vous trouver facilement</Text>
      <View
        style={[
          styles.champRepere,
          repereVide
            ? { borderColor: allure.couleur, borderStyle: 'dashed', backgroundColor: allure.teinte }
            : { borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
        ]}
      >
        <Ionicons name="pencil" size={15} color={repereVide ? allure.fonce : '#475569'} />
        <TextInput
          style={styles.saisieRepere}
          placeholder="Ex. : pharmacie, portail bleu, carrefour..."
          placeholderTextColor="#94A3B8"
          value={customLocationName}
          onChangeText={setCustomLocationName}
          returnKeyType="done"
          aria-label="Repère précis"
        />
        {repereVide ? (
          <Text style={[styles.facultatif, { color: allure.fonce }]}>Facultatif</Text>
        ) : (
          <TouchableOpacity
            onPress={() => setCustomLocationName('')}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            aria-label="Effacer le repère"
          >
            <Ionicons name="close-circle" size={18} color="#94A3B8" />
          </TouchableOpacity>
        )}
      </View>

      {/* « handled » : clavier ouvert (repère en saisie), le premier appui sur un bouton
          agit tout de suite au lieu de seulement fermer le clavier. */}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: clavierOuvert ? 12 : insets.bottom + 20 }}
      >
        <TouchableOpacity
          style={[styles.bouton, !peutConfirmer && styles.boutonInactif]}
          onPress={handleConfirmLocation}
          disabled={!peutConfirmer}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          <Text style={styles.texteBouton}>{allure.confirmer}</Text>
          <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" style={{ marginLeft: 8 }} />
        </TouchableOpacity>

        {nearbySuggestions.length > 0 && (
          <>
            <Text style={styles.titreSuggestions}>À proximité</Text>
            {nearbySuggestions.map((item, idx) => (
              <TouchableOpacity
                key={`nearby-${idx}`}
                style={[styles.suggestion, idx === nearbySuggestions.length - 1 && styles.suggestionDerniere]}
                onPress={() => {
                  Keyboard.dismiss();
                  onSelectNearby(item);
                }}
                activeOpacity={0.7}
              >
                <View style={styles.iconeSuggestion}>
                  <Ionicons name="location-outline" size={16} color="#475569" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.nomSuggestion} numberOfLines={1}>{item.name}</Text>
                  <Text style={styles.villeSuggestion} numberOfLines={1}>{item.city ? `${item.city}, Bénin` : 'Bénin'}</Text>
                </View>
                <Text style={styles.distanceSuggestion}>{item.distanceText}</Text>
              </TouchableOpacity>
            ))}
          </>
        )}
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  carte: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: SCREEN_HEIGHT * 0.6,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 16,
    zIndex: 10,
  },
  zoneGlisse: {
    width: '100%',
    paddingBottom: 12,
  },
  poignee: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
    alignSelf: 'center',
    marginBottom: 14,
  },
  entete: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  pastilleMode: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  pointRond: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  pointCarre: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  texteMode: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  etoile: {
    padding: 6,
  },
  chargement: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
  },
  texteChargement: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
  titre: {
    fontSize: 21,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  adresse: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 3,
  },
  trajet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    paddingVertical: 9,
    paddingHorizontal: 10,
    marginBottom: 14,
  },
  iconeTrajet: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  texteTrajet: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#1E3A8A',
  },
  texteTrajetFort: {
    fontWeight: '800',
  },
  libelleRepere: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  champRepere: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  saisieRepere: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: '#0F172A',
  },
  facultatif: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  bouton: {
    backgroundColor: '#2563EB',
    height: 54,
    borderRadius: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 5,
    marginBottom: 18,
  },
  boutonInactif: {
    opacity: 0.5,
  },
  texteBouton: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  titreSuggestions: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 4,
  },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  suggestionDerniere: {
    borderBottomWidth: 0,
  },
  iconeSuggestion: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nomSuggestion: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  villeSuggestion: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 1,
  },
  distanceSuggestion: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#64748B',
  },
});
