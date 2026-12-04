/**
 * ==============================================================
 * home.tsx — Écran d'accueil Zemy
 * Recherche classique + Recherche autour de moi
 * ==============================================================
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Animated,
  RefreshControl,
  Platform,
  TouchableOpacity,
  ActivityIndicator,
  BackHandler,
  ToastAndroid,
} from 'react-native';

import { useRouter, useFocusEffect, useNavigation } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../../src/context/AuthContext';
import { useBadges } from '../../src/context/BadgeContext';
import VerificationModal from '../../src/components/VerificationModal';

import Header from '../../src/components/home/Header';
import ServiceSelector, {
  VehicleType,
} from '../../src/components/home/ServiceSelector';

import SearchCard, {
  SearchParams,
} from '../../src/components/home/SearchCard';

import PromoCard from '../../src/components/home/PromoCard';
import TodayTrips from '../../src/components/home/TodayTrips';
import BandeauRappels from '../../src/features/rappels/BandeauRappels';
import { BusSection } from '../../src/components/home/BusSection';
import LocationPicker from '../../src/components/LocationPicker';
import { CustomAlert } from '../../src/utils/CustomAlert';
import { useEtapesObligatoires } from '../../src/features/legal/ConsentementContext';

// Indicateur pour n'afficher le pop-up de bienvenue qu'une seule fois au lancement de l'application
let hasShownWelcomeOnLaunch = false;

export default function HomeScreen() {
  const router = useRouter();

  const {
    user,
    userLocation,
    refreshUser,
    hasStartedVerification,
    setHasStartedVerification,
  } = useAuth();

  const { notifCount } = useBadges();

  // ============================================================
  // STATES
  // ============================================================

  const [refreshing, setRefreshing] = useState(false);

  const [pickingFor, setPickingFor] = useState<
    'departure' | 'arrival' | null
  >(null);

  const [nearbyLoading, setNearbyLoading] = useState(false);

  const [searchParams, setSearchParams] = useState<SearchParams>({
    departure: '',
    destination: '',
    vehicleType: 'covoiturage',
    date: new Date(),
    tripType: 'aller',
    passengers: 1,
  });

  const [coords, setCoords] = useState<{
    departure_lat?: number;
    departure_lon?: number;
    departure_note?: string;
    arrival_lat?: number;
    arrival_lon?: number;
    arrival_note?: string;
  }>({});

  // ============================================================
  // SEARCH
  // ============================================================

  const updateSearch = useCallback(
    (patch: Partial<SearchParams>) => {
      setSearchParams((previous) => ({
        ...previous,
        ...patch,
      }));
    },
    []
  );

  const handleVehicleSelect = useCallback((type: VehicleType) => {
    setSearchParams((previous) => ({
      ...previous,
      vehicleType: type,
    }));
  }, []);

  // ============================================================
  // VERIFICATION
  // ============================================================

  // Afficher la modal dès que l'utilisateur n'est pas vérifié (not_verified ou rejected)
  // Indépendant de hasStartedVerification : la modal revient à chaque connexion
  const shouldShowVerif =
    !!user &&
    !user.is_verified &&
    user.verification_status !== 'pending';

  const [showVerifModal, setShowVerifModal] = useState(false);

  // Date de naissance et signature des conditions d'abord : les fenêtres de l'accueil attendent
  // qu'elles soient faites (sinon elles s'ouvriraient par-dessus), puis un court délai le temps
  // que la fenêtre des étapes se ferme.
  const etapesObligatoires = useEtapesObligatoires();
  const [fenetresPermises, setFenetresPermises] = useState(false);
  useEffect(() => {
    if (etapesObligatoires) {
      setFenetresPermises(false);
      return;
    }
    const t = setTimeout(() => setFenetresPermises(true), 600);
    return () => clearTimeout(t);
  }, [etapesObligatoires]);

  // Pop-up de bienvenue facile à fermer au lancement pour les utilisateurs connectés
  useEffect(() => {
    if (!user) {
      hasShownWelcomeOnLaunch = false;
      return;
    }
    if (!hasShownWelcomeOnLaunch && fenetresPermises) {
      hasShownWelcomeOnLaunch = true;
      const timer = setTimeout(() => {
        const firstName = user.full_name ? user.full_name.trim().split(' ')[0] : '';
        CustomAlert.alert(
          'Ravi de vous revoir',
          firstName
            ? `Bonjour ${firstName}, nous sommes ravis de vous revoir sur Zemy !`
            : 'Ravis de vous revoir sur Zemy !',
          [{ text: 'Fermer', style: 'default' }]
        );
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [user, fenetresPermises]);

  // Affiche la modal dès l'arrivée sur home si l'utilisateur n'est pas vérifié
  React.useEffect(() => {
    if (shouldShowVerif) {
      setShowVerifModal(true);
    }
  }, [shouldShowVerif]);

  // ============================================================
  // SCROLL
  // ============================================================

  const scrollY = useRef(new Animated.Value(0)).current;
  const scrollRef = useRef<any>(null);
  const navigation = useNavigation();

  useEffect(() => {
    const unsubscribe = navigation.addListener('tabPress' as any, () => {
      scrollRef.current?.scrollTo?.({ y: 0, animated: true });
    });
    return unsubscribe;
  }, [navigation]);

  const [refreshKey, setRefreshKey] = useState(0);

  useFocusEffect(
    useCallback(() => {
      scrollRef.current?.scrollTo?.({ y: 0, animated: false });
      refreshUser();
      setRefreshKey((key) => key + 1);
      // Ré-afficher la modal à chaque retour sur l'écran si non vérifié
      if (shouldShowVerif) {
        setShowVerifModal(true);
      }

      // Interception du bouton retour Android sur l'écran d'accueil :
      // Empêche de revenir sur la page de connexion ou l'onboarding
      let lastBackPress = 0;
      const onBackPress = () => {
        const now = Date.now();
        if (now - lastBackPress < 2000) {
          BackHandler.exitApp();
          return true;
        }
        lastBackPress = now;
        if (Platform.OS === 'android') {
          ToastAndroid.show('Appuyez à nouveau pour quitter', ToastAndroid.SHORT);
        }
        return true;
      };

      const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => subscription.remove();
    }, [shouldShowVerif, refreshUser])
  );

  // ============================================================
  // REFRESH
  // ============================================================

  const onRefresh = useCallback(async () => {
    try {
      setRefreshing(true);
      await refreshUser();
      setRefreshKey((key) => key + 1);
    } finally {
      setRefreshing(false);
    }
  }, [refreshUser]);

  // ============================================================
  // RECHERCHE CLASSIQUE
  // ============================================================

  const handleSearch = useCallback(() => {
    const rawDeparture = searchParams.departure.trim();
    const rawDestination = searchParams.destination.trim();

    const departure = rawDeparture.split('|||')[0];
    const destination = rawDestination.split('|||')[0];

    if (!departure && !destination) {
      CustomAlert.alert(
        'Lieu requis',
        'Veuillez renseigner au moins un lieu de départ ou une destination.'
      );
      return;
    }

    if (
      departure &&
      destination &&
      departure.toLowerCase() === destination.toLowerCase()
    ) {
      CustomAlert.alert(
        'Trajet invalide',
        'Le lieu de départ et la destination ne peuvent pas être identiques.'
      );
      return;
    }

    router.push({
      pathname: '/search-results',
      params: {
        departure,
        destination,
        vehicleType: searchParams.vehicleType,
        date: searchParams.date.toISOString().split('T')[0],
        tripType: searchParams.tripType,
        passengers: String(searchParams.passengers),
        departure_latitude:
          coords.departure_lat !== undefined
            ? String(coords.departure_lat)
            : '',
        departure_longitude:
          coords.departure_lon !== undefined
            ? String(coords.departure_lon)
            : '',
        arrival_latitude:
          coords.arrival_lat !== undefined
            ? String(coords.arrival_lat)
            : '',
        arrival_longitude:
          coords.arrival_lon !== undefined
            ? String(coords.arrival_lon)
            : '',
        search_mode: 'normal',
      },
    } as any);
  }, [searchParams, coords, router]);

  // ============================================================
  // RECHERCHE AUTOUR DE MOI
  // ============================================================

  const handleNearbySearch = useCallback(async () => {
    if (nearbyLoading) {
      return;
    }

    try {
      setNearbyLoading(true);
      const startTime = Date.now();

      let latitude = userLocation?.latitude ?? null;
      let longitude = userLocation?.longitude ?? null;

      if (latitude === null || longitude === null) {
        const { status: existingStatus } = await Location.getForegroundPermissionsAsync();
        let permissionStatus = existingStatus;

        if (existingStatus !== Location.PermissionStatus.GRANTED) {
          const permission = await Location.requestForegroundPermissionsAsync();
          permissionStatus = permission.status;
        }

        if (permissionStatus === Location.PermissionStatus.GRANTED) {
          // 1. Tenter d'abord la dernière position connue (instantané)
          const lastKnown = await Location.getLastKnownPositionAsync();
          if (lastKnown) {
            latitude = lastKnown.coords.latitude;
            longitude = lastKnown.coords.longitude;
          } else {
            // 2. Sinon, récupérer la position avec un timeout court (1.5s)
            const posPromise = Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Low,
            });
            const timeoutPromise = new Promise<null>((resolve) =>
              setTimeout(() => resolve(null), 1500)
            );
            const result: any = await Promise.race([posPromise, timeoutPromise]);
            if (result?.coords) {
              latitude = result.coords.latitude;
              longitude = result.coords.longitude;
            }
          }
        }
      }

      // Position de repli par défaut (Cotonou) si le GPS est inaccessible
      if (latitude === null || longitude === null) {
        latitude = 6.3654;
        longitude = 2.4183;
      }

      setCoords((previous) => ({
        ...previous,
        departure_lat: latitude!,
        departure_lon: longitude!,
      }));

      // Assurer un temps de chargement fluide et maîtrisé d'environ 1.6s
      const elapsed = Date.now() - startTime;
      if (elapsed < 1600) {
        await new Promise((resolve) => setTimeout(resolve, 1600 - elapsed));
      }

      router.push({
        pathname: '/search-results',
        params: {
          search_mode: 'nearby',
          nearby: 'true',
          latitude: String(latitude),
          longitude: String(longitude),
          radius: '20',
          vehicleType: searchParams.vehicleType,
          date: searchParams.date.toISOString().split('T')[0],
          tripType: searchParams.tripType,
          passengers: String(searchParams.passengers),
        },
      } as any);
    } catch (error) {
      console.error('[NearbySearch] Erreur GPS:', error);
      CustomAlert.alert(
        'Erreur de localisation',
        'Impossible de récupérer votre position. Vérifiez que le GPS de votre téléphone est activé.'
      );
    } finally {
      setNearbyLoading(false);
    }
  }, [
    nearbyLoading,
    userLocation,
    router,
    searchParams.vehicleType,
    searchParams.date,
    searchParams.tripType,
    searchParams.passengers,
  ]);

  // ============================================================
  // VOIR TOUS LES TRAJETS
  // ============================================================

  const handleSeeAll = useCallback(() => {
    router.push({
      pathname: '/search-results',
      params: {
        vehicleType: searchParams.vehicleType,
      },
    } as any);
  }, [router, searchParams.vehicleType]);

  // ============================================================
  // USER
  // ============================================================

  const userName =
    user?.full_name?.split(' ')[0] || 'Voyageur';

  // ============================================================
  // RENDER
  // ============================================================

  return (
    <View style={styles.container}>

      <Animated.ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: false }
        )}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#2563EB"
            colors={['#2563EB']}
            progressViewOffset={Platform.OS === 'android' ? 60 : 0}
          />
        }
      >

        {/* ====================================================
            HEADER
        ==================================================== */}

        <SafeAreaView edges={['top']} style={styles.safeHeader}>
          <Header
            userName={userName}
            userAvatar={user?.avatar}
            scrollY={scrollY}
            onNotifPress={() => router.push('/notifications')}
            onProfilePress={() => {
              try {
                (navigation as any).navigate('profile');
              } catch {
                router.navigate('/(tabs)/profile');
              }
            }}
            notifCount={notifCount}
          />
        </SafeAreaView>

        {/* ====================================================
            CONTENT
        ==================================================== */}

        <View style={styles.content}>

          {/* Actions à faire : paiement, offre, demandes, départ imminent */}
          <BandeauRappels />

          {/* =================================================
              SELECTEUR SERVICE
          ================================================= */}

          <ServiceSelector
            selected={searchParams.vehicleType}
            onSelect={handleVehicleSelect}
          />

          {searchParams.vehicleType === 'bus' ? (
            <BusSection />
          ) : (
            <>
              {/* =================================================
                  RECHERCHE AUTOUR DE MOI
              ================================================= */}

              <TouchableOpacity
                style={[
                  styles.nearbyCard,
                  nearbyLoading && styles.nearbyCardLoading,
                ]}
                activeOpacity={0.88}
                onPress={handleNearbySearch}
                disabled={nearbyLoading}
              >

                <View style={styles.nearbyIconWrapper}>
                  {nearbyLoading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Ionicons name="navigate" size={18} color="#FFFFFF" />
                  )}
                </View>

                <View style={styles.nearbyContent}>
                  <Text style={styles.nearbyTitle}>
                    {nearbyLoading
                      ? 'Localisation en cours...'
                      : 'Rechercher autour de moi'}
                  </Text>
                  <Text style={styles.nearbySubtitle}>
                    Trajets disponibles dans un rayon de 20 km
                  </Text>
                </View>

                {!nearbyLoading && (
                  <View style={styles.nearbyArrow}>
                    <Ionicons name="arrow-forward" size={18} color="#2563EB" />
                  </View>
                )}

              </TouchableOpacity>

              {/* =================================================
                  RECHERCHE CLASSIQUE
              ================================================= */}

              <SearchCard
                params={searchParams}
                onChange={updateSearch}
                onSearch={handleSearch}
                onPickLocation={(type) => setPickingFor(type)}
                departureNote={coords.departure_note}
                arrivalNote={coords.arrival_note}
              />

              {/* =================================================
                  PROMOTION
              ================================================= */}

              <PromoCard />

              {/* =================================================
                  TRAJETS DU JOUR
              ================================================= */}

              <TodayTrips
                key={refreshKey}
                onTripPress={(id) => router.push(`/ride/${id}` as any)}
                onSeeAll={handleSeeAll}
              />
            </>
          )}

        </View>

      </Animated.ScrollView>

      {/* ======================================================
          LOCATION PICKER
      ====================================================== */}

      {pickingFor !== null && (
        <LocationPicker
          title={
            pickingFor === 'departure'
              ? 'Lieu de départ'
              : "Lieu d'arrivée"
          }
          mode={pickingFor === 'departure' ? 'depart' : 'arrivee'}
          depart={
            searchParams.departure && coords.departure_lat !== undefined && coords.departure_lon !== undefined
              ? { latitude: coords.departure_lat, longitude: coords.departure_lon, name: searchParams.departure }
              : null
          }
          arrivee={
            searchParams.destination && coords.arrival_lat !== undefined && coords.arrival_lon !== undefined
              ? { latitude: coords.arrival_lat, longitude: coords.arrival_lon, name: searchParams.destination }
              : null
          }

          initialLocation={
            pickingFor === 'departure' &&
              searchParams.departure &&
              coords.departure_lat !== undefined &&
              coords.departure_lon !== undefined
              ? {
                latitude: coords.departure_lat,
                longitude: coords.departure_lon,
                name: searchParams.departure,
              }
              : pickingFor === 'arrival' &&
                searchParams.destination &&
                coords.arrival_lat !== undefined &&
                coords.arrival_lon !== undefined
                ? {
                  latitude: coords.arrival_lat,
                  longitude: coords.arrival_lon,
                  name: searchParams.destination,
                }
                : undefined
          }

          onLocationSelected={(loc) => {
            const fullNameWithNote = loc.name + (loc.note ? `|||${loc.note}` : '');
            if (pickingFor === 'departure') {
              updateSearch({ departure: fullNameWithNote });
              setCoords((previous) => ({
                ...previous,
                departure_lat: loc.latitude,
                departure_lon: loc.longitude,
                departure_note: loc.note,
              }));
            } else {
              updateSearch({ destination: fullNameWithNote });
              setCoords((previous) => ({
                ...previous,
                arrival_lat: loc.latitude,
                arrival_lon: loc.longitude,
                arrival_note: loc.note,
              }));
            }
            setPickingFor(null);
          }}

          onCancel={() => setPickingFor(null)}
        />
      )}

      {/* ======================================================
          VERIFICATION
      ====================================================== */}

      <VerificationModal
        visible={showVerifModal && fenetresPermises}
        onDismiss={() => setShowVerifModal(false)}
        onVerify={() => {
          setShowVerifModal(false);
          setHasStartedVerification(true);
          router.push('/verify-identity');
        }}
        userName={userName}
      />

    </View>
  );
}

// ============================================================
// STYLES
// ============================================================

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: '#F7F9FC',
  },

  safeHeader: {
    backgroundColor: '#2563EB',
  },

  content: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 40,
  },

  // ----------------------------------------------------------
  // HERO
  // ----------------------------------------------------------

  heroSection: {
    marginBottom: 12,
  },

  heroEyebrow: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.1,
    color: '#2563EB',
    marginBottom: 4,
  },

  heroTitle: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '900',
    color: '#0F172A',
  },

  heroTitleAccent: {
    color: '#2563EB',
  },

  // ----------------------------------------------------------
  // NEARBY
  // ----------------------------------------------------------

  nearbyCard: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E6ECF5',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 12,
    elevation: 3,
  },

  nearbyCardLoading: {
    opacity: 0.75,
  },

  nearbyIconWrapper: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#2563EB',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },

  nearbyContent: {
    flex: 1,
    marginLeft: 13,
  },

  nearbyTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },

  nearbySubtitle: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 15,
    color: '#64748B',
    fontWeight: '500',
  },

  nearbyArrow: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
});