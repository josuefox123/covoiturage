import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Platform,
  Keyboard,
  Dimensions,
  TouchableOpacity,
  PanResponder,
  Animated,
  Alert,
  DeviceEventEmitter,
  LayoutAnimation,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';

import { fetchApi } from '../../services/api';
import { nomLieu, precisionLieu } from '../../utils/lieu';
import { LocationData, LocationPickerProps, ModeChoixLieu } from './types';
import { getGoogleMapsHtml } from './GoogleMapsHtml';
import FloatingSearchCard from './FloatingSearchCard';
import FloatingSuggestionsPanel from './FloatingSuggestionsPanel';
import FloatingFooterCard, { InfoTrajet } from './FloatingFooterCard';
import { MODES } from './modes';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const DEFAULT_LAT = 6.3703;
const DEFAULT_LON = 2.3912;
const RECENT_LOCATIONS_KEY = '@zemy_recent_locations';
const GOOGLE_MAPS_KEY = 'AIzaSyDeQDN8_mfUVNcb37Tg1FsiMaBoCuYOgrc';

const DEFAULT_POPULAR_BENIN: LocationData[] = [
  { name: 'Cotonou', city: 'Cotonou', address: 'Littoral, Bénin', latitude: 6.3703, longitude: 2.3912 },
  { name: 'Porto-Novo', city: 'Porto-Novo', address: 'Ouémé, Bénin', latitude: 6.4969, longitude: 2.6289 },
  { name: 'Abomey-Calavi', city: 'Abomey-Calavi', address: 'Atlantique, Bénin', latitude: 6.4482, longitude: 2.3557 },
  { name: 'Parakou', city: 'Parakou', address: 'Borgou, Bénin', latitude: 9.3371, longitude: 2.6303 },
  { name: 'Bohicon', city: 'Bohicon', address: 'Zou, Bénin', latitude: 7.1783, longitude: 2.0667 },
];

export default function LocationPicker({
  onLocationSelected,
  onCancel,
  initialLocation,
  title = 'Choisir un lieu',
  mode,
  depart,
  arrivee,
  vehicule,
}: LocationPickerProps) {
  const insets = useSafeAreaInsets();
  // Sans mode explicite (anciens écrans), on le déduit du titre
  const modeChoix: ModeChoixLieu = mode
    || (/arriv/i.test(title) ? 'arrivee' : /arr[êe]t|[ée]tape/i.test(title) ? 'etape' : 'depart');
  const allure = MODES[modeChoix];
  // L'autre extrémité du trajet, si elle est connue : montrée sur la carte, route tracée
  const autreLieu = modeChoix === 'arrivee' ? depart : modeChoix === 'depart' ? arrivee : null;
  const autreConnu = !!autreLieu && Number.isFinite(autreLieu.latitude) && Number.isFinite(autreLieu.longitude);
  // Lieu déjà choisi (« Calavi|||Carrefour ») : le nom d'un côté, le repère de l'autre
  const lieuInitial = initialLocation ? { ...initialLocation, name: nomLieu(initialLocation.name) } : null;
  const webviewRef = useRef<WebView>(null);
  const searchInputRef = useRef<any>(null);
  const placeCache = useRef<{ [placeId: string]: any }>({});

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  const [recentLocations, setRecentLocations] = useState<LocationData[]>([]);
  const [popularPlaces, setPopularPlaces] = useState<LocationData[]>(DEFAULT_POPULAR_BENIN);

  const [selectedLocation, setSelectedLocation] = useState<LocationData | null>(lieuInitial);
  const [userLocation, setUserLocation] = useState<{ lat: number; lon: number } | null>(null);
  const [userLocationData, setUserLocationData] = useState<LocationData | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [isLoadingAddress, setIsLoadingAddress] = useState(false);
  const [customLocationName, setCustomLocationName] = useState(precisionLieu(initialLocation?.name));
  const [infoTrajet, setInfoTrajet] = useState<InfoTrajet | null>(null);
  const [hauteurRecherche, setHauteurRecherche] = useState(64);
  const hauteurRechercheRef = useRef(64);
  // L'épingle se soulève pendant que le doigt déplace la carte
  const levePin = useRef(new Animated.Value(0)).current;

  const [isLoadingGPS, setIsLoadingGPS] = useState(false);
  const [nearbySuggestions, setNearbySuggestions] = useState<any[]>([]);
  const [isFavorite, setIsFavorite] = useState(false);


  const searchTimeoutRef = useRef<any>(null);
  const dragTimeoutRef = useRef<any>(null);
  const abortRef = useRef<AbortController | null>(null);
  const searchAbort = useRef<AbortController | null>(null);
  const lastReverseRef = useRef({ lat: 0, lon: 0 });
  const searchVersionRef = useRef(0);
  // Numéro du dernier choix de lieu : une réponse arrivée après un autre choix est ignorée
  const choixRef = useRef(0);

  // Animation Pan / Sliders
  const panY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const [snapState, setSnapState] = useState<'expanded' | 'lowered'>('expanded');
  const currentSnapRef = useRef<'expanded' | 'lowered'>('expanded');

  const snapTo = useCallback(
    (target: 'expanded' | 'lowered' | 'closed') => {
      let toValue = 0;
      if (target === 'lowered') {
        toValue = SCREEN_HEIGHT * 0.38;
      } else if (target === 'closed') {
        toValue = SCREEN_HEIGHT;
      }

      Animated.spring(panY, {
        toValue,
        tension: 75,
        friction: 12,
        useNativeDriver: true,
      }).start(() => {
        if (target === 'closed') {
          onCancel();
        } else {
          setSnapState(target);
          currentSnapRef.current = target;
        }
      });
    },
    [panY, onCancel]
  );

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dy) > 5,
      onPanResponderMove: (_, gestureState) => {
        const baseOffset = currentSnapRef.current === 'lowered' ? SCREEN_HEIGHT * 0.38 : 0;
        const newY = baseOffset + gestureState.dy;
        const clampedY = Math.max(-120, Math.min(SCREEN_HEIGHT * 0.38, newY));
        panY.setValue(clampedY);
      },
      onPanResponderRelease: (_, gestureState) => {
        const baseOffset = currentSnapRef.current === 'lowered' ? SCREEN_HEIGHT * 0.38 : 0;
        const finalY = baseOffset + gestureState.dy;

        if (gestureState.vy > 0.4) {
          snapTo('lowered');
        } else if (gestureState.vy < -0.4) {
          snapTo('expanded');
        } else if (finalY > SCREEN_HEIGHT * 0.19) {
          snapTo('lowered');
        } else {
          snapTo('expanded');
        }
      },
    })
  ).current;

  // Le clavier passe par-dessus l'écran sans le réduire (Android bord à bord, iOS) : il cachait le
  // bouton « Confirmer » sous le repère. On lève le panneau du bas et la liste des suggestions de la
  // partie que le clavier recouvre vraiment (bas de cet écran - haut du clavier), ce qui reste juste
  // si le système a déjà réduit la fenêtre.
  const conteneurRef = useRef<React.ComponentRef<typeof View>>(null);
  const [leveeClavier, setLeveeClavier] = useState(0);
  const [hauteurConteneur, setHauteurConteneur] = useState(SCREEN_HEIGHT);
  const snapToRef = useRef(snapTo);
  snapToRef.current = snapTo;
  useEffect(() => {
    const animer = (duree?: number) => {
      if (Platform.OS === 'ios' && duree) {
        LayoutAnimation.configureNext({ duration: duree, update: { type: LayoutAnimation.Types.keyboard } });
      }
    };
    const montrer = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      const hautClavier = e.endCoordinates?.screenY;
      const hauteurClavier = e.endCoordinates?.height || 0;
      const appliquer = (levee: number, hauteur?: number) => {
        animer(e.duration);
        if (hauteur) setHauteurConteneur(hauteur);
        setLeveeClavier(Math.max(0, Math.round(levee)));
        // Panneau abaissé : on le remonte pour que le repère et le bouton restent visibles
        if (currentSnapRef.current === 'lowered') snapToRef.current('expanded');
      };
      const vue = conteneurRef.current;
      if (vue && typeof hautClavier === 'number' && hautClavier > 0) {
        vue.measureInWindow((_x, y, _largeur, hauteur) => {
          if (Number.isFinite(y) && Number.isFinite(hauteur) && hauteur > 0) appliquer(y + hauteur - hautClavier, hauteur);
          else appliquer(hauteurClavier);
        });
      } else {
        appliquer(hauteurClavier);
      }
    });
    const cacher = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', (e) => {
      animer(e?.duration);
      setLeveeClavier(0);
    });
    return () => {
      montrer.remove();
      cacher.remove();
    };
  }, []);

  // La liste des suggestions et le panneau du bas se remplacent et partagent panY. Quand l'un
  // disparaît, panY n'est plus affiché nulle part et React Native arrête son animation en cours :
  // celui qui apparaît restait alors figé à mi-course, voire hors de l'écran. On la relance.
  const premiereBascule = useRef(true);
  useEffect(() => {
    if (premiereBascule.current) {
      premiereBascule.current = false;
      return;
    }
    const cible = !isSearchFocused && currentSnapRef.current === 'lowered' ? SCREEN_HEIGHT * 0.38 : 0;
    Animated.spring(panY, { toValue: cible, tension: 65, friction: 11, useNativeDriver: true }).start();
  }, [isSearchFocused, panY]);

  // Écran entier pendant le choix : la barre d'onglets et la bulle d'aide ne cachent pas le panneau du bas
  useEffect(() => {
    DeviceEventEmitter.emit('choixLieuOuvert', true);
    DeviceEventEmitter.emit('toggleSupportBubble', false);
    return () => {
      DeviceEventEmitter.emit('choixLieuOuvert', false);
      DeviceEventEmitter.emit('toggleSupportBubble', true);
    };
  }, []);

  // Mount logic
  useEffect(() => {
    Animated.spring(panY, {
      toValue: 0,
      tension: 65,
      friction: 11,
      useNativeDriver: true,
    }).start();

    loadRecentLocations();
    fetchPopularPlaces();
    initializeLocation();

    const focusTimer = setTimeout(() => {
      setIsSearchFocused(true);
      searchInputRef.current?.focus();
    }, 200);

    return () => {
      searchAbort.current?.abort();
      abortRef.current?.abort();
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
      if (dragTimeoutRef.current) clearTimeout(dragTimeoutRef.current);
      clearTimeout(focusTimer);
    };
  }, []);

  // Sync nearby recommendations
  useEffect(() => {
    if (selectedLocation) {
      const selectedLat = selectedLocation.latitude;
      const selectedLon = selectedLocation.longitude;
      const sorted = [...DEFAULT_POPULAR_BENIN]
        .map(p => {
          const dLat = p.latitude - selectedLat;
          const dLon = p.longitude - selectedLon;
          const distKm = Math.sqrt(dLat*dLat + dLon*dLon) * 111;
          return { ...p, distKm };
        })
        .filter(p => p.name.toLowerCase() !== selectedLocation.name.toLowerCase())
        .sort((a, b) => a.distKm - b.distKm);

      const suggested = sorted.slice(0, 3).map(p => ({
        ...p,
        distanceText: p.distKm < 1 ? `${Math.round(p.distKm * 1000)} m` : `${p.distKm.toFixed(1)} km`,
      }));

      setNearbySuggestions(suggested);
    }
  }, [selectedLocation]);

  // La page de la carte n'écoute pas les « message » : elle expose window.handleMessage,
  // appelé directement (sinon la carte ne se déplace pas sur le lieu choisi).
  const sendToMap = useCallback((msg: any) => {
    webviewRef.current?.injectJavaScript(
      `window.handleMessage && window.handleMessage(${JSON.stringify(msg)}); true;`
    );
  }, []);

  // Une adresse encore en recherche (après un glissement de la carte)
  // ne doit pas remplacer le lieu que l'on vient de choisir.
  const annulerAdresseEnCours = () => {
    abortRef.current?.abort();
    abortRef.current = null;
  };

  // Route entre le lieu visé et l'autre extrémité du trajet (si elle est connue)
  const demanderItineraire = (lat: number, lon: number) => {
    if (!autreConnu) return;
    setInfoTrajet({ etat: 'calcul' });
    sendToMap({ type: 'itineraire', lat, lon });
  };

  const cardTopMargin = Math.max(insets.top + 10, Platform.OS === 'ios' ? 44 : 24);

  // Va sur le lieu choisi : avec l'autre extrémité visible et la route tracée, s'il y en a une
  const allerAuLieu = (lat: number, lon: number) => {
    if (autreConnu) {
      // Parties de la carte cachées : la recherche en haut, le panneau du bas (s'il est levé)
      sendToMap({
        type: 'cadrer',
        lat,
        lon,
        haut: cardTopMargin + hauteurRechercheRef.current,
        bas: currentSnapRef.current === 'lowered' ? 0 : SCREEN_HEIGHT * (0.6 - 0.42),
      });
      demanderItineraire(lat, lon);
    } else {
      sendToMap({ type: 'setView', lat, lon, zoom: 16 });
    }
  };

  const envoyerContexte = () => {
    const point = (l?: LocationData | null) => (l && Number.isFinite(l.latitude) && Number.isFinite(l.longitude)
      ? { lat: l.latitude, lon: l.longitude } : null);
    sendToMap({
      type: 'contexte',
      mode: modeChoix,
      depart: modeChoix === 'arrivee' ? point(depart) : null,
      arrivee: modeChoix === 'depart' ? point(arrivee) : null,
      vehicule: vehicule ? { type: vehicule.type, couleur: vehicule.couleur } : null,
    });
  };

  const animerPin = (leve: boolean) => {
    Animated.spring(levePin, { toValue: leve ? 1 : 0, tension: 140, friction: 9, useNativeDriver: true }).start();
  };

  const loadRecentLocations = async () => {
    try {
      const stored = await AsyncStorage.getItem(RECENT_LOCATIONS_KEY);
      if (stored) setRecentLocations(JSON.parse(stored));
    } catch (e) {}
  };

  const saveRecentLocation = async (loc: LocationData) => {
    try {
      const stored = await AsyncStorage.getItem(RECENT_LOCATIONS_KEY);
      let list: LocationData[] = stored ? JSON.parse(stored) : [];
      list = list.filter(item => item.name.trim().toLowerCase() !== loc.name.trim().toLowerCase());
      list.unshift(loc);
      list = list.slice(0, 10);
      await AsyncStorage.setItem(RECENT_LOCATIONS_KEY, JSON.stringify(list));
      setRecentLocations(list);
    } catch (e) {}
  };

  const clearRecentLocations = async () => {
    try {
      await AsyncStorage.removeItem(RECENT_LOCATIONS_KEY);
      setRecentLocations([]);
    } catch (e) {}
  };

  const fetchPopularPlaces = async () => {
    try {
      const data = await fetchApi('/popular-places/');
      const apiResults = Array.isArray(data) ? data : data?.results || [];
      if (apiResults.length > 0) {
        const formatted: LocationData[] = apiResults.map((item: any) => ({
          name: item.name,
          city: item.city || '',
          address: item.address || '',
          latitude: Number(item.latitude),
          longitude: Number(item.longitude),
        }));
        setPopularPlaces(formatted);
      }
    } catch (e) {}
  };

  const isPlusCode = (text: string): boolean => {
    if (!text) return false;
    const trimmed = text.trim();
    return /^[A-Z0-9]{2,8}\+[A-Z0-9]{2,4}/i.test(trimmed) || /^[A-Z0-9]{4}\+[A-Z0-9]{2,4}/i.test(trimmed) || trimmed.includes('+');
  };

  const sanitizeAddress = (text: string): string => {
    if (!text) return '';
    const parts = text.split(',').map(p => p.trim()).filter(p => p.length > 0 && !isPlusCode(p));
    return parts.join(', ');
  };

  const getGeocodedLocation = async (lat: number, lon: number, signal?: AbortSignal): Promise<LocationData | null> => {
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lon}&key=${GOOGLE_MAPS_KEY}&language=fr`;
      const res = await fetch(url, { signal });
      const data = await res.json();
      if (data && data.results && data.results.length > 0) {
        let name = '';
        let city = '';
        let route = '';
        let streetNum = '';
        let neighborhood = '';

        for (const item of data.results) {
          const types = item.types || [];
          const candidate = item.name || item.formatted_address?.split(',')[0] || '';
          if (
            (types.includes('point_of_interest') || types.includes('establishment') || types.includes('premise')) &&
            candidate && !isPlusCode(candidate)
          ) {
            name = candidate;
            break;
          }
        }

        const primaryResult = data.results.find((r: any) => r.formatted_address && !isPlusCode(r.formatted_address.split(',')[0])) || data.results[0];
        for (const comp of primaryResult.address_components || []) {
          const types = comp.types || [];
          const compName = comp.long_name || '';
          if (isPlusCode(compName)) continue;

          if (types.includes('street_number')) streetNum = compName;
          if (types.includes('route')) route = compName;
          if (types.includes('neighborhood') || types.includes('sublocality') || types.includes('sublocality_level_1')) {
            neighborhood = compName;
          }
          if (types.includes('locality')) city = compName;
        }

        if (!name || isPlusCode(name)) {
          if (streetNum && route) {
            name = `${streetNum} ${route}`;
          } else if (route) {
            name = neighborhood ? `${route}, ${neighborhood}` : route;
          } else if (neighborhood) {
            name = neighborhood;
          } else if (city) {
            name = city;
          } else {
            const cleanAddr = sanitizeAddress(primaryResult.formatted_address);
            name = cleanAddr.split(',')[0] || city || 'Position sélectionnée';
          }
        }

        const fullAddress = sanitizeAddress(primaryResult.formatted_address) || `${name}, ${city || 'Bénin'}`;

        return {
          latitude: lat,
          longitude: lon,
          name: name.trim(),
          address: fullAddress,
          city: city || 'Bénin',
          country: 'Bénin',
        };
      }
    } catch (e) {}
    return null;
  };

  const initializeLocation = async () => {
    if (lieuInitial) {
      setSelectedLocation(lieuInitial);
      setCustomLocationName(precisionLieu(initialLocation?.name));
      setSearchQuery(lieuInitial.name);
      return;
    }
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const coords = { lat: loc.coords.latitude, lon: loc.coords.longitude };
      setUserLocation(coords);
      sendToMap({ type: 'setView', ...coords, zoom: 14 });

      // Precise geocoding for user position card
      const gpsLoc = await getGeocodedLocation(coords.lat, coords.lon);
      if (gpsLoc) {
        setUserLocationData(gpsLoc);
      }
    } catch (e) {}
  };

  const goToMyLocation = async () => {
    setIsLoadingGPS(true);

    try {
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const coords = { lat: loc.coords.latitude, lon: loc.coords.longitude };
      setUserLocation(coords);
      allerAuLieu(coords.lat, coords.lon);
      sendToMap({ type: 'setUserMarker', ...coords });
      reverseGeocode(coords.lat, coords.lon);
    } catch (e) {
      Alert.alert('Erreur GPS', 'Impossible de récupérer votre position actuelle.');
    } finally {
      setIsLoadingGPS(false);
    }
  };

  const handleSelectCurrentLocation = async () => {
    if (isLoadingGPS) return; // position déjà en cours de recherche
    if (userLocationData) {
      handleSelectSuggestion(userLocationData);
    } else {
      try {
        setIsLoadingGPS(true);
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission refusée', 'Veuillez autoriser la géolocalisation pour utiliser votre position.');
          return;
        }
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        const coords = { lat: loc.coords.latitude, lon: loc.coords.longitude };
        setUserLocation(coords);
        sendToMap({ type: 'setView', ...coords, zoom: 16 });
        sendToMap({ type: 'setUserMarker', ...coords });

        const gpsLoc = await getGeocodedLocation(coords.lat, coords.lon);
        if (gpsLoc) {
          setUserLocationData(gpsLoc);
          handleSelectSuggestion(gpsLoc);
        } else {
          const fallbackLoc: LocationData = {
            latitude: coords.lat,
            longitude: coords.lon,
            name: 'Ma position actuelle',
            address: 'Position GPS de l\'appareil',
            city: 'Bénin',
          };
          setUserLocationData(fallbackLoc);
          handleSelectSuggestion(fallbackLoc);
        }
      } catch (e) {
        Alert.alert('Erreur GPS', 'Impossible de récupérer votre position actuelle.');
      } finally {
        setIsLoadingGPS(false);
      }
    }
  };

  const reverseGeocode = async (lat: number, lon: number) => {
    // La position de la carte devient le choix : une recherche plus ancienne
    // (adresse ou lieu de la liste) encore en cours est abandonnée.
    annulerAdresseEnCours();
    choixRef.current += 1;
    setIsLoadingAddress(false);

    const dLat = Math.abs(lastReverseRef.current.lat - lat);
    const dLon = Math.abs(lastReverseRef.current.lon - lon);
    if (dLat < 0.0001 && dLon < 0.0001) return;

    const controleur = new AbortController();
    abortRef.current = controleur;
    setIsLoadingAddress(true);

    try {
      const formatted = await getGeocodedLocation(lat, lon, controleur.signal);
      if (formatted && !controleur.signal.aborted) {
        lastReverseRef.current = { lat, lon };
        setSelectedLocation(formatted);
        setCustomLocationName('');
        // Also update userLocationData if this matches user location
        if (userLocation && Math.abs(userLocation.lat - lat) < 0.001 && Math.abs(userLocation.lon - lon) < 0.001) {
          setUserLocationData(formatted);
        }
      }
    } catch (e) {
    } finally {
      // Annulée par un choix plus récent : c'est ce choix qui gère l'indicateur
      if (abortRef.current === controleur) {
        abortRef.current = null;
        setIsLoadingAddress(false);
      }
    }
  };

  const searchPlaces = async (query: string) => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }
    searchAbort.current?.abort();
    searchAbort.current = new AbortController();
    setIsSearching(true);
    const version = ++searchVersionRef.current;

    try {
      const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(query)}&components=country:bj&key=${GOOGLE_MAPS_KEY}&language=fr`;
      const res = await fetch(url, { signal: searchAbort.current.signal });
      const data = await res.json();
      if (version === searchVersionRef.current) {
        const predictions = data.predictions || [];
        const formatted = predictions.map((p: any) => ({
          place_id: p.place_id,
          name: p.structured_formatting?.main_text || p.description,
          display_name: p.description,
          address: {
            city: p.structured_formatting?.secondary_text || '',
          }
        }));
        setSearchResults(formatted);
      }
    } catch (e) {
    } finally {
      if (version === searchVersionRef.current) setIsSearching(false);
    }
  };

  const handleSearchChange = (text: string) => {
    setSearchQuery(text);
    if (!isSearchFocused) {
      setIsSearchFocused(true);
    }
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => searchPlaces(text), 400);
  };

  const handleFocusSearch = () => {
    setIsSearchFocused(true);
    if (currentSnapRef.current === 'lowered') snapTo('expanded');
  };

  const handleSelectSuggestion = (loc: LocationData) => {
    // Le clavier de la recherche se ferme : sinon le premier appui sur
    // « Confirmer cet emplacement » ne servait qu'à le fermer.
    Keyboard.dismiss();
    annulerAdresseEnCours();
    choixRef.current += 1;
    setIsLoadingAddress(false);
    setSelectedLocation(loc);
    setSearchQuery(loc.name);
    setCustomLocationName('');
    allerAuLieu(loc.latitude, loc.longitude);
    setIsSearchFocused(false);
  };

  const handleSelectSearchResult = async (item: any) => {
    // Réponse immédiate au premier appui : clavier fermé, liste refermée,
    // « Recherche du lieu... » pendant que l'on récupère les coordonnées.
    Keyboard.dismiss();
    annulerAdresseEnCours();
    const choix = ++choixRef.current;
    const parts = (item.display_name || '').split(',');
    const name = item.name || parts[0] || 'Lieu sélectionné';
    setSearchQuery(name);
    setIsSearchFocused(false);

    let lat = Number(item.lat);
    let lon = Number(item.lon);

    if (item.place_id && (isNaN(lat) || isNaN(lon))) {
      setIsLoadingAddress(true);
      try {
        let geom = placeCache.current[item.place_id];
        if (!geom) {
          const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${item.place_id}&key=${GOOGLE_MAPS_KEY}`;
          const res = await fetch(detailsUrl);
          const detailsData = await res.json();
          geom = detailsData.result?.geometry?.location;
          if (geom) placeCache.current[item.place_id] = geom;
        }
        if (geom) {
          lat = geom.lat;
          lon = geom.lng;
        }
      } catch (e) {
      } finally {
        if (choix === choixRef.current) setIsLoadingAddress(false);
      }
    }

    // Un autre lieu a été choisi (ou la carte déplacée) entre-temps
    if (choix !== choixRef.current) return;

    if (isNaN(lat) || isNaN(lon)) {
      Alert.alert('Erreur', 'Impossible de récupérer les coordonnées de ce lieu.');
      return;
    }

    const loc: LocationData = {
      latitude: lat,
      longitude: lon,
      name,
      address: item.display_name,
      city: item.address?.city || item.address?.town || '',
    };
    setSelectedLocation(loc);
    setCustomLocationName('');
    allerAuLieu(lat, lon);
  };

  const handleConfirmLocation = () => {
    Keyboard.dismiss();
    if (selectedLocation) {
      const confirmed = {
        ...selectedLocation,
        // Garde le nom original de la position
        // La note personnalisée est stockée séparément
        note: customLocationName.trim() || undefined,
      };
      saveRecentLocation(confirmed);
      onLocationSelected(confirmed);
    }
  };

  const selectShortcut = async (type: string) => {
    const key = `@zemy_shortcut_${type.toLowerCase()}`;
    try {
      const saved = await AsyncStorage.getItem(key);
      if (saved) {
        const loc = JSON.parse(saved);
        setSelectedLocation(loc);
        setCustomLocationName('');
        allerAuLieu(loc.latitude, loc.longitude);
      } else if (selectedLocation) {
        await AsyncStorage.setItem(key, JSON.stringify(selectedLocation));
        Alert.alert('Raccourci enregistré', `Votre position actuelle a été enregistrée pour "${type}".`);
      } else {
        Alert.alert('Sélectionnez un lieu', "Veuillez d'abord cibler un lieu sur la carte.");
      }
    } catch (e) {}
  };

  const onMapMessage = (e: any) => {
    try {
      const data = JSON.parse(e.nativeEvent.data);
      if (data.type === 'ready') {
        setMapReady(true);
        envoyerContexte();
        if (selectedLocation) {
          allerAuLieu(selectedLocation.latitude, selectedLocation.longitude);
        } else if (userLocation) {
          sendToMap({ type: 'setView', lat: userLocation.lat, lon: userLocation.lon, zoom: 14 });
        } else if (autreConnu && autreLieu) {
          // Rien de choisi encore : on part de l'autre extrémité du trajet
          sendToMap({ type: 'setView', lat: autreLieu.latitude, lon: autreLieu.longitude, zoom: 14 });
        }
      } else if (data.type === 'debutGlisse') {
        animerPin(true);
      } else if (data.type === 'centerChanged') {
        animerPin(false);
        // Seul un geste sur la carte change le lieu. Un déplacement commandé
        // (lieu choisi, « Ma position ») ou un redimensionnement de la carte
        // (ouverture du clavier) ne remplace pas le lieu et n'efface pas le repère.
        if (data.parUtilisateur && !isSearchFocused) {
          reverseGeocode(data.lat, data.lon);
          demanderItineraire(data.lat, data.lon);
        }
      } else if (data.type === 'itineraire') {
        setInfoTrajet(data.echec ? { etat: 'echec' } : { etat: 'ok', distance: data.distance, duree: data.duree });
      }
    } catch (err) {}
  };

  const googleMapsHtml = useMemo(() => getGoogleMapsHtml(DEFAULT_LAT, DEFAULT_LON), []);
  const showSuggestions = isSearchFocused;
  // Clavier ouvert : le panneau s'arrête sous la recherche s'il y a la place pour le repère et
  // le bouton (environ 300 px), sinon (petit écran) il monte jusqu'en haut, sous la recherche.
  const placeSousRecherche = hauteurConteneur - leveeClavier - (cardTopMargin + hauteurRecherche + 8);
  const hauteurPanneauClavier = leveeClavier > 0
    ? Math.min(SCREEN_HEIGHT * 0.6, placeSousRecherche >= 300
      ? placeSousRecherche
      : Math.max(240, hauteurConteneur - leveeClavier - cardTopMargin))
    : undefined;
  const isQueryEmpty = searchQuery.trim().length === 0;

  return (
    <View ref={conteneurRef} style={styles.overlayContainer}>
      {/* Map WebView */}
      <View style={styles.mapFullContainer}>
        <WebView
          ref={webviewRef}
          originWhitelist={['*']}
          source={{ html: googleMapsHtml }}
          onMessage={onMapMessage}
          javaScriptEnabled
          domStorageEnabled
          cacheEnabled
          style={styles.mapWebView}
          androidLayerType="hardware"
        />

        {/* Loading Overlay */}
        {!mapReady && (
          <View style={styles.mapLoadingOverlay}>
            <ActivityIndicator size="large" color="#2563EB" />
          </View>
        )}

        {/* Épingle du lieu visé (toujours au centre de la carte), aux couleurs du choix */}
        <View style={styles.epingle} pointerEvents="none">
          <Animated.View style={[styles.ombreEpingle, { opacity: levePin.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.15] }), transform: [{ scale: levePin.interpolate({ inputRange: [0, 1], outputRange: [1, 0.6] }) }] }]} />
          <Animated.View style={[styles.corpsEpingle, { transform: [{ translateY: levePin.interpolate({ inputRange: [0, 1], outputRange: [0, -12] }) }] }]}>
            <View style={[styles.teteEpingle, { backgroundColor: allure.couleur }]}>
              {modeChoix === 'arrivee' ? (
                <Ionicons name="flag" size={18} color="#FFFFFF" />
              ) : (
                <View style={styles.pointEpingle} />
              )}
            </View>
            <View style={styles.tigeEpingle} />
          </Animated.View>
        </View>
      </View>

      {/* Bouton « Ma position » (masqué pendant la saisie : le panneau levé le recouvrirait) */}
      {!isSearchFocused && leveeClavier === 0 && (
        <TouchableOpacity
          style={[styles.myLocationFloatingBtn, { bottom: SCREEN_HEIGHT * (snapState === 'lowered' ? 0.22 : 0.6) + 14 }]}
          onPress={goToMyLocation}
          activeOpacity={0.85}
          aria-label="Ma position"
        >
          {isLoadingGPS ? (
            <ActivityIndicator size="small" color="#2563EB" />
          ) : (
            <Ionicons name="locate" size={22} color="#2563EB" />
          )}
        </TouchableOpacity>
      )}

      {/* Le trajet en haut : le lieu à choisir (recherche) et l'autre extrémité */}
      <FloatingSearchCard
        cardTopMargin={cardTopMargin}
        isSearchFocused={isSearchFocused}
        setIsSearchFocused={setIsSearchFocused}
        searchQuery={searchQuery}
        handleSearchChange={handleSearchChange}
        handleFocusSearch={handleFocusSearch}
        isSearching={isSearching}
        searchInputRef={searchInputRef}
        snapTo={snapTo}
        mode={modeChoix}
        autreLieu={autreConnu ? autreLieu?.name : null}
        onHauteur={(h) => { hauteurRechercheRef.current = h; setHauteurRecherche(h); }}
      />

      {/* Suggestions sous la recherche */}
      <FloatingSuggestionsPanel
        showSuggestions={showSuggestions}
        isQueryEmpty={isQueryEmpty}
        recentLocations={recentLocations}
        popularPlaces={popularPlaces}
        searchResults={searchResults}
        isSearching={isSearching}
        panY={panY}
        cardTopMargin={cardTopMargin}
        haut={cardTopMargin + hauteurRecherche + 8}
        basClavier={leveeClavier}
        clearRecentLocations={clearRecentLocations}
        handleSelectSuggestion={handleSelectSuggestion}
        handleSelectSearchResult={handleSelectSearchResult}
        userLocationData={userLocationData}
        onSelectCurrentLocation={handleSelectCurrentLocation}
        isLoadingGPS={isLoadingGPS}
      />

      {/* Floating Footer confirmation card */}
      {!isSearchFocused && (
        <FloatingFooterCard
          panY={panY}
          panResponder={panResponder}
          isLoadingAddress={isLoadingAddress}
          selectedLocation={selectedLocation}
          isFavorite={isFavorite}
          setIsFavorite={setIsFavorite}
          customLocationName={customLocationName}
          setCustomLocationName={setCustomLocationName}
          handleConfirmLocation={handleConfirmLocation}
          nearbySuggestions={nearbySuggestions}
          onSelectNearby={handleSelectSuggestion}
          mode={modeChoix}
          infoTrajet={autreConnu ? infoTrajet : null}
          typeVehicule={vehicule?.type}
          leveeClavier={leveeClavier}
          hauteurAvecClavier={hauteurPanneauClavier}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overlayContainer: {
    ...StyleSheet.absoluteFill,
    zIndex: 99999,
    elevation: 99999,
    backgroundColor: '#FFFFFF',
  },
  mapFullContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: SCREEN_HEIGHT * 0.42,
  },
  mapWebView: {
    ...StyleSheet.absoluteFill,
  },
  mapLoadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 5,
  },
  // Pointe de l'épingle exactement au centre de la carte
  epingle: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 60,
    height: 60,
    marginLeft: -30,
    marginTop: -58,
    alignItems: 'center',
    zIndex: 10,
  },
  corpsEpingle: {
    alignItems: 'center',
  },
  teteEpingle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 8,
  },
  pointEpingle: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
  },
  tigeEpingle: {
    width: 3,
    height: 16,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    backgroundColor: '#0F172A',
  },
  ombreEpingle: {
    position: 'absolute',
    top: 55,
    left: 24,
    width: 12,
    height: 5,
    borderRadius: 6,
    backgroundColor: '#0F172A',
  },
  myLocationFloatingBtn: {
    position: 'absolute',
    right: 16,
    alignItems: 'center',
    justifyContent: 'center',
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 6,
    zIndex: 90,
  },
});
