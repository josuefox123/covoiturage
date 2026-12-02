import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Animated, Keyboard, DeviceEventEmitter } from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { CustomAlert } from '../../../../src/utils/CustomAlert';
import { appendFileToFormData } from '../../../../src/utils/media';
import { nomLieu, raccourcirLieu } from '../../../utils/lieu';

const BENIN_CITIES_COORDS = [
  { name: 'Allada', lat: 6.6655, lon: 2.1514 },
  { name: 'Bohicon', lat: 7.1782, lon: 2.0667 },
  { name: 'Abomey', lat: 7.1808, lon: 1.9978 },
  { name: 'Dassa-Zoumé', lat: 7.7472, lon: 2.1839 },
  { name: 'Glazoué', lat: 7.9736, lon: 2.2400 },
  { name: 'Savè', lat: 8.0333, lon: 2.4833 },
  { name: 'Savalou', lat: 7.9281, lon: 1.9756 },
  { name: 'Bassila', lat: 9.0083, lon: 1.6653 },
  { name: 'Nikki', lat: 9.9333, lon: 3.2167 },
  { name: 'Gogounou', lat: 10.8386, lon: 2.8361 },
  { name: 'Parakou', lat: 9.3372, lon: 2.6294 },
  { name: 'Tchaourou', lat: 8.8864, lon: 2.5975 },
  { name: 'N\'Dali', lat: 9.8617, lon: 2.6783 },
  { name: 'Bembéréké', lat: 10.2283, lon: 2.6636 },
  { name: 'Kandi', lat: 11.1342, lon: 2.9386 },
  { name: 'Malanville', lat: 11.8667, lon: 3.3833 },
  { name: 'Djougou', lat: 9.7085, lon: 1.6659 },
  { name: 'Natitingou', lat: 10.3042, lon: 1.3794 },
  { name: 'Tanguiéta', lat: 10.6214, lon: 1.2675 },
  { name: 'Ouidah', lat: 6.3667, lon: 2.0833 },
  { name: 'Grand-Popo', lat: 6.2803, lon: 1.8286 },
  { name: 'Lokosa', lat: 6.6384, lon: 1.7167 },
  { name: 'Comè', lat: 6.4083, lon: 1.8817 },
  { name: 'Sèmè-Kpodji', lat: 6.3764, lon: 2.5833 },
  { name: 'Porto-Novo', lat: 6.4969, lon: 2.6289 },
  { name: 'Pobè', lat: 6.9800, lon: 2.6789 },
  { name: 'Kétou', lat: 7.3633, lon: 2.7183 },
  { name: 'Sakété', lat: 6.7361, lon: 2.6586 },
  { name: 'Zogbodomey', lat: 6.9481, lon: 2.0994 },
  { name: 'Abomey-Calavi', lat: 6.4497, lon: 2.3486 },
  { name: 'Cotonou', lat: 6.3654, lon: 2.4183 }
];

type PointCarte = { lat: number; lon?: number; lng?: number };

function distanceKm(a: PointCarte, b: PointCarte): number {
  const lonA = (a.lon ?? a.lng) as number;
  const lonB = (b.lon ?? b.lng) as number;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((lonB - lonA) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

/**
 * Position d'un lieu le long de l'itinéraire Google (km depuis le départ, au point
 * du tracé le plus proche). Sans tracé : distance à vol d'oiseau depuis le départ.
 */
function positionSurTrajet(lieu: { lat: number; lon: number } | undefined, chemin: { lat: number; lng: number }[] | null, depart: { lat: number; lon: number } | null): number {
  if (!lieu) return Number.POSITIVE_INFINITY;
  if (chemin && chemin.length > 1) {
    let meilleur = Number.POSITIVE_INFINITY;
    let km = 0;
    let cumul = 0;
    for (let i = 0; i < chemin.length; i++) {
      if (i > 0) cumul += distanceKm(chemin[i - 1], chemin[i]);
      const d = distanceKm(lieu, chemin[i]);
      if (d < meilleur) { meilleur = d; km = cumul; }
    }
    return km;
  }
  return depart ? distanceKm(depart, lieu) : Number.POSITIVE_INFINITY;
}

/** Trie des étapes dans l'ordre où on les rencontre sur la route (comme sur Google Maps). */
function trierSelonTrajet<T extends { coords?: { lat: number; lon: number } }>(liste: T[], chemin: { lat: number; lng: number }[] | null, depart: { lat: number; lon: number } | null): T[] {
  return liste
    .map((e, i) => ({ e, i, k: positionSurTrajet(e.coords, chemin, depart) }))
    .sort((a, b) => (a.k - b.k) || (a.i - b.i))
    .map((x) => x.e);
}

export function usePublishForm(authCtx: any) {
  const router = useRouter();
  const user = authCtx?.user ?? null;
  const authFetch = authCtx?.authFetch ?? (async () => ({}));
  const updateUser = authCtx?.updateUser ?? (() => { });

  const now = new Date();

  // Multi-step
  const [formStep, setFormStep] = useState(1);
  const [maxStepReached, setMaxStepReached] = useState(1);
  const [stopoverSubStep, setStopoverSubStep] = useState<1 | 2>(1);
  const stepAnim = useRef(new Animated.Value(0)).current;

  const animateStep = () => {
    stepAnim.setValue(40);
    Animated.spring(stepAnim, { toValue: 0, friction: 8, tension: 70, useNativeDriver: true }).start();
  };

  const goToStep = (step: number) => {
    animateStep();
    setFormStep(step);
    setMaxStepReached((prev) => Math.max(prev, step));
  };

  // Locations & Routes
  const [departure, setDeparture] = useState('');
  const [arrival, setArrival] = useState('');
  const [departureCords, setDepartureCords] = useState<{ lat: number; lon: number } | null>(null);
  const [arrivalCords, setArrivalCords] = useState<{ lat: number; lon: number } | null>(null);
  const [estimation, setEstimation] = useState<{ distanceKm: number; durationMin: number } | null>(null);
  const [estimationLoading, setEstimationLoading] = useState(false);
  const [googleRoutes, setGoogleRoutes] = useState<any[]>([]);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState<number>(0);
  const [mapReady, setMapReady] = useState(false);

  // Date, Seats & Recurrence
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [selectedDateObj, setSelectedDateObj] = useState(now);
  const [timeDate, setTimeDate] = useState(now);
  const [time, setTime] = useState(
    `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`
  );
  const [seats, setSeats] = useState(3);
  const [pickingLocationFor, setPickingLocationFor] = useState<string | null>(null);
  const [showTimePicker, setShowTimePicker] = useState(false);

  const [isRecurrent, setIsRecurrent] = useState(false);
  const [endDateObj, setEndDateObj] = useState(new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000));
  const [showEndDatePicker, setShowEndDatePicker] = useState(false);
  const [repeatType, setRepeatType] = useState<'single_week' | 'weekly'>('single_week');
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const [daySchedules, setDaySchedules] = useState<{ day: number; time: string }[]>([]);

  // Stopovers
  const [stopovers, setStopovers] = useState<{ id: string; name: string; coords?: { lat: number; lon: number }; stopDurationMin: number }[]>([]);
  // Tracé de l'itinéraire de base (sans étapes) : sert à ranger les étapes dans l'ordre de la route
  const cheminBaseRef = useRef<{ lat: number; lng: number }[] | null>(null);
  const [detectedStopovers, setDetectedStopovers] = useState<{
    id: string;
    name: string;
    coords: { lat: number; lon: number };
    checked: boolean;
    stopDurationMin: number;
  }[]>([]);

  // Prices
  const [priceSuggestion, setPriceSuggestion] = useState<{
    suggested_price: number; min_price: number; max_price: number;
    price_per_km: number; margin_percent: number;
  } | null>(null);
  const [price, setPrice] = useState('');
  const [priceLoading, setPriceLoading] = useState(false);
  const [legs, setLegs] = useState<any[]>([]);
  const [legPrices, setLegPrices] = useState<number[]>([]);
  const [priceInputFocused, setPriceInputFocused] = useState(false);
  const [localPriceText, setLocalPriceText] = useState('');

  // Preferences
  const [music, setMusic] = useState(true);
  const [smoking, setSmoking] = useState(false);
  const [chatty, setChatty] = useState(true);
  const [airCond, setAirCond] = useState(true);
  const [petsAllowed, setPetsAllowed] = useState(false);
  const [luggageAllowed, setLuggageAllowed] = useState(true);
  const [luggageSize, setLuggageSize] = useState<'petit' | 'moyen' | 'grand'>('moyen');
  const [luggageType, setLuggageType] = useState<'per_passenger' | 'total'>('per_passenger');
  const [luggageMaxWeightKg, setLuggageMaxWeightKg] = useState('15');
  const [drivingRelay, setDrivingRelay] = useState(false);
  const [stopsAllowed, setStopsAllowed] = useState(true);
  const [description, setDescription] = useState('');

  // Modals & Warnings
  const [loading, setLoading] = useState(false);
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [financialSettings, setFinancialSettings] = useState<any>(null);

  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [profileStep, setProfileStep] = useState<'personal' | 'vehicle' | 'preferences'>('personal');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [editName, setEditName] = useState(user?.full_name || '');
  const [editEmail, setEditEmail] = useState(user?.email || '');
  const [avatarUri, setAvatarUri] = useState<string | null>(user?.avatar || null);
  const [brandModel, setBrandModel] = useState('');
  const [vehicleColor, setVehicleColor] = useState('');
  const [plate, setPlate] = useState('');
  const [vehicleType, setVehicleType] = useState('voiture');
  const [driverLicense, setDriverLicense] = useState('');
  const [licenseExpiration, setLicenseExpiration] = useState('');
  const [licenseExpirationError, setLicenseExpirationError] = useState('');
  const [driverLicensePhoto, setDriverLicensePhoto] = useState<string | null>(null);

  const [hasVehicle, setHasVehicle] = useState(false);
  const [vehicleId, setVehicleId] = useState<any>(null);
  const [availableVehicles, setAvailableVehicles] = useState<any[]>([]);
  const [checkingVehicle, setCheckingVehicle] = useState(true);
  const [showVehicleWarning, setShowVehicleWarning] = useState(false);
  const [showExpiredLicenseWarning, setShowExpiredLicenseWarning] = useState(false);

  // Sync Support Bubble
  useEffect(() => {
    if (pickingLocationFor !== null) {
      DeviceEventEmitter.emit('toggleSupportBubble', false);
    } else {
      DeviceEventEmitter.emit('toggleSupportBubble', true);
    }
    return () => {
      DeviceEventEmitter.emit('toggleSupportBubble', true);
    };
  }, [pickingLocationFor]);

  // Sync profile data when user changes
  useEffect(() => {
    if (user) {
      setEditName(user.full_name || '');
      setEditEmail(user.email || '');
      setAvatarUri(user.avatar || null);
    }
  }, [user]);

  // Check vehicle registration
  const checkVehicle = useCallback(async () => {
    if (!user) return;
    try {
      const data = await authFetch(`/vehicles/?owner=${user.id}`);
      const results = Array.isArray(data) ? data : data.results || [];
      setAvailableVehicles(results);
      if (results.length > 0) {
        const primaryVehicle = results[0];
        setVehicleId(primaryVehicle.id);
        if (primaryVehicle.vehicle_type === 'voiture') {
          if (!primaryVehicle.license_expiration || !primaryVehicle.driver_license_number || !primaryVehicle.driver_license_photo) {
            setHasVehicle(false);
            setShowExpiredLicenseWarning(true);
            return;
          }
          const today = new Date();
          const expDate = new Date(primaryVehicle.license_expiration);
          today.setHours(0, 0, 0, 0);
          if (expDate < today) {
            setHasVehicle(false);
            setShowExpiredLicenseWarning(true);
            return;
          }
        }
        setHasVehicle(true);
      } else {
        setVehicleId(null);
        setHasVehicle(false);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setCheckingVehicle(false);
    }
  }, [user, authFetch]);

  useEffect(() => {
    if (user) {
      checkVehicle();
    } else {
      setCheckingVehicle(false);
    }
  }, [user, checkVehicle]);

  const selectVehicle = useCallback((v: any) => {
    if (!v) return;
    setVehicleId(v.id);
    setVehicleType(v.vehicle_type || 'voiture');
    if ((v.vehicle_type || 'voiture') === 'moto') {
      setSeats(1);
    } else if ((v.vehicle_type || 'voiture') === 'voiture' && v.license_expiration) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const expDate = new Date(v.license_expiration);
      expDate.setHours(0, 0, 0, 0);
      if (expDate < today) {
        CustomAlert.alert(
          'Permis expiré',
          `Le permis de conduire associé à ce véhicule a expiré le ${expDate.toLocaleDateString('fr-FR')}. Vous devez le renouveler dans votre profil pour pouvoir publier.`
        );
      }
    }
  }, []);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const data = await authFetch('/financial-settings/');
        const results = Array.isArray(data) ? data : data.results || [];
      if (results.length > 0) {
          setFinancialSettings(results[0]);
        }
      } catch (_) { }
    };
    fetchSettings();
  }, [authFetch]);

  // Fetch suggested price
  const lastPriceFetchKmRef = useRef<number | null>(null);
  const fetchPriceSuggestion = async (distanceKm: number) => {
    if (lastPriceFetchKmRef.current === distanceKm) return;
    lastPriceFetchKmRef.current = distanceKm;
    setPriceLoading(true);
    try {
      const data = await authFetch(`/rides/suggest-price/?distance_km=${distanceKm}`);
      if (data && data.suggested_price) {
        setPriceSuggestion(data);
      } else {
        setPriceSuggestion(null);
      }
    } catch (e) {
      console.error('[fetchPriceSuggestion] Erreur backend :', e);
      setPriceSuggestion(null);
    } finally {
      setPriceLoading(false);
    }
  };

  // Sync price text
  useEffect(() => {
    if (price !== localPriceText) {
      setLocalPriceText(price);
    }
  }, [price]);

  // Répartit un prix total entre les portions, au prorata de leur distance.
  // Arrondi adapté au montant (25 F / 50 F / 100 F, comme le serveur) et somme exacte :
  // l'ancien arrondi à 100 F donnait « 100 F puis 0 F » pour un trajet de 100 F.
  const repartirSurPortions = (total: number, portions: any[]) => {
    const n = portions.length;
    if (n === 0 || total <= 0) return portions.map(() => 0);
    const pas = total / n < 1000 ? 25 : total / n < 5000 ? 50 : 100;
    const distTotale = portions.reduce((s, l) => s + (Number(l.distanceKm) || 0), 0);
    const parts = portions.map((l) => (distTotale > 0 ? (Number(l.distanceKm) || 0) / distTotale : 1 / n));
    const prix = parts.map((part) => Math.max(total >= pas * n ? pas : 0, Math.round((total * part) / pas) * pas));
    // Ajuste la plus longue portion pour que la somme tombe juste
    const ecart = total - prix.reduce((s, v) => s + v, 0);
    const plusLongue = parts.indexOf(Math.max(...parts));
    prix[plusLongue] = Math.max(0, prix[plusLongue] + ecart);
    return prix;
  };

  // Distribute overall price to legs
  const updateOverallPrice = (valStr: string) => {
    const valNum = parseInt(valStr, 10) || 0;
    setPrice(valStr);

    if (legs.length > 1) {
      setLegPrices(repartirSurPortions(valNum, legs));
    }
  };

  // Prix conseillé reçu (réglages du dashboard) : on le propose d'emblée tant que le
  // conducteur n'a rien saisi — prix global ou portions. Il peut ensuite le modifier.
  const prixPreRempli = useRef<string | null>(null);
  useEffect(() => {
    const conseille = Number(priceSuggestion?.suggested_price || 0);
    if (!conseille) return;
    const cle = `${conseille}-${legs.length}`;
    if (prixPreRempli.current === cle) return;
    const rienSaisi = !(parseInt(price, 10) > 0) && legPrices.every((v) => !v);
    if (!rienSaisi) return;
    prixPreRempli.current = cle;
    setLocalPriceText(String(conseille));
    updateOverallPrice(String(conseille));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [priceSuggestion, legs.length, legPrices.length]);

  // Build legs based on stopovers (fallback when WebView hasn't recalculated)
  useEffect(() => {
    if (!departure || !arrival) return;

    const totalDist = estimation?.distanceKm || 100;
    const totalDur = estimation?.durationMin || 120;
    const activeRoute = googleRoutes[selectedRouteIndex];
    const numLegs = stopovers.length + 1;

    // Nom court en gardant la précision « ||| » (affichée en sous-titre par NomLieu)
    const getShortName = (s: string) => raccourcirLieu(s);

    let computedLegs: any[] = [];

    if (activeRoute && activeRoute.legs && activeRoute.legs.length === numLegs) {
      // Google a recalculé avec les bons waypoints → on garde les legs Google (ils ont déjà startName/endName)
      // On ne remplace pas les legs si ils viennent déjà de Google (ils auront start_address défini)
      if (activeRoute.legs[0]?.start_address !== undefined) {
        // Legs Google complets — ne pas écraser
        return;
      }
      computedLegs = activeRoute.legs.map((googleLeg: any, idx: number) => {
        const startLoc = idx === 0 ? departure : stopovers[idx - 1].name;
        const endLoc = idx === numLegs - 1 ? arrival : stopovers[idx].name;
        const distKm = Math.round((googleLeg.distanceKm || 0));
        const durMin = Math.round((googleLeg.durationMin || 0));

        return {
          start_location: startLoc,
          end_location: endLoc,
          startName: getShortName(startLoc),
          endName: getShortName(endLoc),
          distanceKm: distKm || Math.round(totalDist / numLegs),
          durationMin: durMin || Math.round(totalDur / numLegs),
        };
      });
    } else if (stopovers.length === 0) {
      computedLegs = [
        {
          start_location: departure,
          end_location: arrival,
          startName: getShortName(departure),
          endName: getShortName(arrival),
          distanceKm: totalDist,
          durationMin: totalDur,
        }
      ];
    } else {
      // Fallback : répartition proportionnelle sans Google
      const legDist = Math.round(totalDist / numLegs);
      const legDur = Math.round(totalDur / numLegs);
      for (let i = 0; i < numLegs; i++) {
        const startLoc = i === 0 ? departure : stopovers[i - 1].name;
        const endLoc = i === numLegs - 1 ? arrival : stopovers[i].name;
        computedLegs.push({
          start_location: startLoc,
          end_location: endLoc,
          startName: getShortName(startLoc),
          endName: getShortName(endLoc),
          distanceKm: legDist,
          durationMin: legDur,
        });
      }
    }

    setLegs((prevLegs) => {
      if (JSON.stringify(prevLegs) === JSON.stringify(computedLegs)) return prevLegs;
      return computedLegs;
    });
  }, [stopovers, departure, arrival, estimation, googleRoutes, selectedRouteIndex]);

  // Sync leg prices
  useEffect(() => {
    if (legs && legs.length > 0) {
      setLegPrices((prevPrices) => {
        if (prevPrices.length === legs.length) return prevPrices;
        return legs.map(() => 0);
      });
    } else {
      setLegPrices((prevPrices) => {
        if (prevPrices.length === 0) return prevPrices;
        return [];
      });
    }
  }, [legs]);

  // Sync overall price with legs sum
  useEffect(() => {
    if (legPrices.length > 1) {
      const total = legPrices.reduce((sum, p) => sum + p, 0);
      setPrice(String(total));
    }
  }, [legPrices]);

  const suggestStopoversForRoute = (route: any) => {
    if (!route || !route.steps) return;
    const depCity = (departure || '').split(',')[0].trim().toLowerCase();
    const arrCity = (arrival || '').split(',')[0].trim().toLowerCase();
    
    const getDistanceKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
      const R = 6371;
      const dLat = ((lat2 - lat1) * Math.PI) / 180;
      const dLon = ((lon2 - lon1) * Math.PI) / 180;
      const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };

    const suggestions: any[] = [];
    const matchedCitiesByText = new Set<string>();
    route.steps.forEach((step: any) => {
      const text = step.html_instructions || '';
      const cleanText = text.replace(/<[^>]*>/g, '').toLowerCase();
      BENIN_CITIES_COORDS.forEach(cityObj => {
        if (cleanText.includes(cityObj.name.toLowerCase())) {
          matchedCitiesByText.add(cityObj.name.toLowerCase());
        }
      });
    });

    BENIN_CITIES_COORDS.forEach(cityObj => {
      const cityLower = cityObj.name.toLowerCase();
      if (cityLower === depCity || cityLower === arrCity) return;
      if (departureCords && getDistanceKm(cityObj.lat, cityObj.lon, departureCords.lat, departureCords.lon) < 10) return;
      if (arrivalCords && getDistanceKm(cityObj.lat, cityObj.lon, arrivalCords.lat, arrivalCords.lon) < 10) return;

      let isNearRoute = false;
      if (matchedCitiesByText.has(cityLower)) {
        isNearRoute = true;
      } else if (route.overview_path && Array.isArray(route.overview_path) && route.overview_path.length > 0) {
        for (const pt of route.overview_path) {
          if (typeof pt.lat === 'number' && typeof pt.lng === 'number') {
            const dist = getDistanceKm(cityObj.lat, cityObj.lon, pt.lat, pt.lng);
            if (dist <= 8) {
              isNearRoute = true;
              break;
            }
          }
        }
      } else if (route.steps) {
        for (const step of route.steps) {
          if (step.end_location && typeof step.end_location.lat === 'number' && typeof step.end_location.lng === 'number') {
            const dist = getDistanceKm(cityObj.lat, cityObj.lon, step.end_location.lat, step.end_location.lng);
            if (dist <= 12) {
              isNearRoute = true;
              break;
            }
          }
        }
      }

      if (isNearRoute) {
        suggestions.push({
          id: `stopover_${cityObj.name.toLowerCase()}`,
          name: cityObj.name,
          coords: { lat: cityObj.lat, lon: cityObj.lon },
          stopDurationMin: 15
        });
      }
    });

    // Dans l'ordre où on rencontre les villes sur la route (Google), en gardant les cases déjà cochées
    const chemin = Array.isArray(route.overview_path) && route.overview_path.length > 1 ? route.overview_path : cheminBaseRef.current;
    const ordonnees = trierSelonTrajet(suggestions, chemin, departureCords);

    setDetectedStopovers((prev) => {
      const cochees = new Set(prev.filter((p) => p.checked).map((p) => p.name.toLowerCase()));
      const suivantes = ordonnees.map((sug) => ({ ...sug, checked: cochees.has(sug.name.toLowerCase()) }));
      const prevKey = prev.map((p) => `${p.id}:${p.checked}`).join(',');
      const nextKey = suivantes.map((n) => `${n.id}:${n.checked}`).join(',');
      if (prevKey === nextKey) return prev;
      return suivantes;
    });

    setStopovers((prev) => {
      // Keep existing stopovers, do not auto-add suggested cities!
      return prev;
    });
  };

  /**
   * Re-trie les stopovers actifs selon l'ordre géographique Google.
   * On utilise orderedStopoverNames fourni par getRouteLegs dans publish.tsx.
   */
  const reorderStopoversFromRoute = (route: any) => {
    const orderedNames: string[] = route?.orderedStopoverNames || [];
    if (orderedNames.length === 0) return;

    setStopovers((prev) => {
      if (prev.length === 0) return prev;

      const normalize = (s: string) =>
        (s || '').split(',')[0].trim().toLowerCase()
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '');

      // Build a lookup: normalizedName -> index in Google's ordered list
      const orderMap = new Map<string, number>();
      orderedNames.forEach((name, idx) => {
        orderMap.set(normalize(name), idx);
      });

      // Sort stopovers by their Google-order index; unknown ones go to end
      const sorted = [...prev].sort((a, b) => {
        const ia = orderMap.get(normalize(a.name)) ?? 9999;
        const ib = orderMap.get(normalize(b.name)) ?? 9999;
        return ia - ib;
      });

      // Only update if order actually changed
      const prev_ids = prev.map(s => s.id).join(',');
      const sorted_ids = sorted.map(s => s.id).join(',');
      if (prev_ids === sorted_ids) return prev;

      return sorted;
    });
  };

  const handleSelectRoute = (idx: number) => {
    setSelectedRouteIndex(idx);
    const selectedRoute = googleRoutes[idx];
    setEstimation({
      distanceKm: Math.round(selectedRoute.distanceValue / 1000),
      durationMin: Math.round(selectedRoute.durationValue / 60)
    });
    fetchPriceSuggestion(Math.round(selectedRoute.distanceValue / 1000));
    if (Array.isArray(selectedRoute.overview_path) && selectedRoute.overview_path.length > 1 && (selectedRoute.legs || []).length <= 1) {
      cheminBaseRef.current = selectedRoute.overview_path;
    }
    suggestStopoversForRoute(selectedRoute);
    reorderStopoversFromRoute(selectedRoute);
    setLegs(selectedRoute.legs || []);
  };

  const onMapMessage = useCallback((event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'ready') {
        setMapReady(true);
      } else if (data.type === 'routesCalculated') {
        setGoogleRoutes(data.routes);
        const firstRoute = data.routes[0];
        if (firstRoute) {
          const distKm = Math.round(firstRoute.distanceValue / 1000);
          const durMin = Math.round(firstRoute.durationValue / 60);

          setEstimation((prev) => {
            if (prev && prev.distanceKm === distKm && prev.durationMin === durMin) return prev;
            return { distanceKm: distKm, durationMin: durMin };
          });

          fetchPriceSuggestion(distKm);
          // Itinéraire sans étapes = route de référence (propositions et ordre des étapes)
          if ((firstRoute.legs || []).length <= 1) {
            if (Array.isArray(firstRoute.overview_path) && firstRoute.overview_path.length > 1) {
              cheminBaseRef.current = firstRoute.overview_path;
            }
            suggestStopoversForRoute(firstRoute);
          }
          reorderStopoversFromRoute(firstRoute);
          setLegs((prevLegs) => {
            const nextLegs = firstRoute.legs || [];
            if (JSON.stringify(prevLegs) === JSON.stringify(nextLegs)) return prevLegs;
            return nextLegs;
          });
        }
        setEstimationLoading(false);
      } else if (data.type === 'routesFailed') {
        if (departureCords && arrivalCords) {
          const R = 6371;
          const dLat = ((arrivalCords.lat - departureCords.lat) * Math.PI) / 180;
          const dLon = ((arrivalCords.lon - departureCords.lon) * Math.PI) / 180;
          const a = Math.sin(dLat / 2) ** 2 + Math.cos((departureCords.lat * Math.PI) / 180) * Math.cos((arrivalCords.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
          const straightKm = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          const distanceKm = Math.round(straightKm * 1.35);
          const durationMin = Math.round((distanceKm / 45) * 60);
          
          const hrs = Math.floor(durationMin / 60);
          const mins = durationMin % 60;
          const durText = hrs > 0 ? `${hrs} h ${mins} min` : `${mins} min`;
          
          const fallbackRoutes = [
            {
              index: 0,
              summary: 'Itinéraire par défaut',
              distanceText: `${distanceKm} km`,
              distanceValue: distanceKm * 1000,
              durationText: durText,
              durationValue: durationMin * 60,
              legs: [{ distanceKm, durationMin, start_location: departure, end_location: arrival }]
            },
            {
              index: 1,
              summary: 'Itinéraire alternatif via nationales',
              distanceText: `${Math.round(distanceKm * 1.15)} km`,
              distanceValue: Math.round(distanceKm * 1.15) * 1000,
              durationText: hrs > 0 ? `${hrs} h ${Math.round(mins * 1.15)} min` : `${Math.round(durationMin * 1.15)} min`,
              durationValue: Math.round(durationMin * 1.15) * 60,
              legs: [{ distanceKm: Math.round(distanceKm * 1.15), durationMin: Math.round(durationMin * 1.15), start_location: departure, end_location: arrival }]
            }
          ];
          
          setGoogleRoutes(fallbackRoutes);
          setEstimation({ distanceKm, durationMin });
          fetchPriceSuggestion(distanceKm);
        }
        setEstimationLoading(false);
      }
    } catch (e) {
      console.error(e);
      setEstimationLoading(false);
    }
  }, [departureCords, arrivalCords]);

  // Sync loading state and clear old routes when departure/arrival coordinates change
  useEffect(() => {
    if (departureCords && arrivalCords) {
      setEstimationLoading(true);
      setGoogleRoutes([]);
      setSelectedRouteIndex(0);
    } else {
      setGoogleRoutes([]);
      setEstimationLoading(false);
    }
  }, [departureCords, arrivalCords]);

  const toggleStopoverCheck = (id: string) => {
    setDetectedStopovers((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const newChecked = !item.checked;
          if (newChecked) {
            setStopovers((prevStops) => {
              if (!prevStops.some((s) => s.name.toLowerCase() === item.name.toLowerCase())) {
                return trierSelonTrajet(
                  [...prevStops, { id: item.id, name: item.name, coords: item.coords, stopDurationMin: item.stopDurationMin }],
                  cheminBaseRef.current, departureCords,
                );
              }
              return prevStops;
            });
          } else {
            setStopovers((prevStops) => prevStops.filter((s) => s.name.toLowerCase() !== item.name.toLowerCase()));
          }
          return { ...item, checked: newChecked };
        }
        return item;
      })
    );
  };

  const addStopover = (city = '', coords?: { lat: number; lon: number }, duration = 15) => {
    const newId = Math.random().toString();
    setStopovers((prev) => (coords
      ? trierSelonTrajet([...prev, { id: newId, name: city, coords, stopDurationMin: duration }], cheminBaseRef.current, departureCords)
      : [...prev, { id: newId, name: city, coords, stopDurationMin: duration }]));
    if (coords) {
      setDetectedStopovers((prev) => {
        if (prev.some((s) => s.name.toLowerCase() === city.toLowerCase())) return prev;
        return trierSelonTrajet([...prev, { id: newId, name: city, coords, checked: true, stopDurationMin: duration }], cheminBaseRef.current, departureCords);
      });
    }
  };

  const updateStopover = (id: string, updates: Partial<{ name: string; coords?: { lat: number; lon: number }; stopDurationMin: number }>) => {
    setStopovers((prev) => {
      const maj = prev.map((s) => (s.id === id ? { ...s, ...updates } : s));
      return updates.coords ? trierSelonTrajet(maj, cheminBaseRef.current, departureCords) : maj;
    });
  };

  const removeStopover = (id: string) => {
    setStopovers((prev) => prev.filter((s) => s.id !== id));
  };

  const reorderStopovers = useCallback((id: string, direction: 'up' | 'down') => {
    if (id.startsWith('stopover_')) {
      setDetectedStopovers((prev) => {
        const idx = prev.findIndex((s) => s.id === id);
        if (idx === -1) return prev;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= prev.length) return prev;
        
        const result = [...prev];
        const [removed] = result.splice(idx, 1);
        result.splice(targetIdx, 0, removed);
        
        // Synchroniser l'ordre de stopovers pour correspondre à detectedStopovers
        setStopovers((prevStops) => {
          const sorted = [...prevStops].sort((a, b) => {
            const ia = result.findIndex((r) => r.name.toLowerCase() === a.name.toLowerCase());
            const ib = result.findIndex((r) => r.name.toLowerCase() === b.name.toLowerCase());
            return ia - ib;
          });
          return sorted;
        });
        
        return result;
      });
    } else {
      setStopovers((prev) => {
        const idx = prev.findIndex((s) => s.id === id);
        if (idx === -1) return prev;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= prev.length) return prev;
        const result = [...prev];
        const [removed] = result.splice(idx, 1);
        result.splice(targetIdx, 0, removed);
        return result;
      });
    }
  }, []);

  const validateStep1 = () => {
    if (!departure.trim() || !arrival.trim()) {
      CustomAlert.alert('Champs manquants', 'Veuillez sélectionner un lieu de départ et d\'arrivée.');
      return false;
    }
    if (departure === arrival) {
      CustomAlert.alert('Erreur', 'Le départ et l\'arrivée doivent être différents.');
      return false;
    }
    return true;
  };

  const validateStep2 = () => {
    // 1. Contrôle du véhicule et de l'expiration du permis
    const currentVeh = availableVehicles.find((v: any) => String(v.id) === String(vehicleId)) || availableVehicles[0];
    const isCar = (currentVeh?.vehicle_type || vehicleType) === 'voiture';

    if (isCar && currentVeh) {
      if (!currentVeh.license_expiration || !currentVeh.driver_license_number) {
        CustomAlert.alert(
          'Permis requis',
          'Les informations de votre permis de conduire sont obligatoires pour publier un trajet en voiture. Veuillez les renseigner dans votre profil.'
        );
        return false;
      }

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Date d'expiration du permis (normalisée à minuit)
      const expDate = new Date(currentVeh.license_expiration);
      expDate.setHours(0, 0, 0, 0);

      if (expDate < today) {
        const formattedExp = expDate.toLocaleDateString('fr-FR');
        CustomAlert.alert(
          'Permis de conduire expiré',
          `Votre permis de conduire a expiré le ${formattedExp}. Vous devez renouveler vos informations de permis dans votre profil avant de pouvoir proposer un trajet.`
        );
        return false;
      }

      // Date du trajet (normalisée à minuit)
      const tripDate = new Date(selectedDateObj);
      tripDate.setHours(0, 0, 0, 0);

      if (tripDate > expDate) {
        const formattedTrip = tripDate.toLocaleDateString('fr-FR');
        const formattedExp = expDate.toLocaleDateString('fr-FR');
        CustomAlert.alert(
          'Permis expiré pour cette date',
          `Votre permis de conduire expire le ${formattedExp}.\n\nVous ne pouvez pas proposer un trajet prévu pour le ${formattedTrip}.`
        );
        return false;
      }

      // Trajet récurrent
      if (isRecurrent && repeatType === 'weekly') {
        const recEndDate = new Date(endDateObj);
        recEndDate.setHours(0, 0, 0, 0);
        if (recEndDate > expDate) {
          const formattedEnd = recEndDate.toLocaleDateString('fr-FR');
          const formattedExp = expDate.toLocaleDateString('fr-FR');
          CustomAlert.alert(
            'Permis expiré pour cette récurrence',
            `Votre permis de conduire expire le ${formattedExp}.\n\nVos trajets récurrents ne peuvent pas s'étendre jusqu'au ${formattedEnd}.`
          );
          return false;
        }
      }

      // Contrôle de l'attestation d'assurance
      if (!currentVeh.insurance_expiration || !currentVeh.insurance_photo) {
        CustomAlert.alert(
          'Assurance obligatoire',
          "L'attestation d'assurance est obligatoire pour publier un trajet en voiture. Veuillez l'ajouter dans les informations de votre véhicule."
        );
        return false;
      }

      const insExpDate = new Date(currentVeh.insurance_expiration);
      insExpDate.setHours(0, 0, 0, 0);

      if (insExpDate < today) {
        const formattedInsExp = insExpDate.toLocaleDateString('fr-FR');
        CustomAlert.alert(
          'Assurance expirée',
          `L'attestation d'assurance de votre véhicule a expiré le ${formattedInsExp}. Veuillez la renouveler dans votre profil avant de publier.`
        );
        return false;
      }

      if (tripDate > insExpDate) {
        const formattedTrip = tripDate.toLocaleDateString('fr-FR');
        const formattedInsExp = insExpDate.toLocaleDateString('fr-FR');
        CustomAlert.alert(
          'Assurance expirée pour cette date',
          `L'assurance de votre véhicule expire le ${formattedInsExp}.\n\nVous ne pouvez pas proposer un trajet prévu pour le ${formattedTrip}.`
        );
        return false;
      }

      if (isRecurrent && repeatType === 'weekly') {
        const recEndDate = new Date(endDateObj);
        recEndDate.setHours(0, 0, 0, 0);
        if (recEndDate > insExpDate) {
          const formattedEnd = recEndDate.toLocaleDateString('fr-FR');
          const formattedInsExp = insExpDate.toLocaleDateString('fr-FR');
          CustomAlert.alert(
            'Assurance expirée pendant la récurrence',
            `L'assurance de votre véhicule expire le ${formattedInsExp}.\n\nVos trajets récurrents ne peuvent pas s'étendre jusqu'au ${formattedEnd}.`
          );
          return false;
        }
      }
    }

    if (isRecurrent && selectedDays.length === 0) {
      CustomAlert.alert('Jours manquants', 'Veuillez sélectionner au moins un jour pour la récurrence.');
      return false;
    }
    if (isRecurrent && repeatType === 'weekly' && endDateObj < selectedDateObj) {
      CustomAlert.alert('Erreur', 'La date de fin doit être postérieure à la date de début.');
      return false;
    }
    return true;
  };

  const validateStep3 = () => {
    const priceNum = parseInt(price, 10);
    if (!price || isNaN(priceNum) || priceNum <= 0) {
      CustomAlert.alert('Prix manquant', 'Veuillez entrer un prix valide.');
      return false;
    }
    return true;
  };


  const handleNext = () => {
    Keyboard.dismiss();
    if (formStep === 1) {
      if (!validateStep1()) return;
      if (googleRoutes.length === 0) {
        CustomAlert.alert('Itinéraire manquant', 'Veuillez patienter pendant le calcul de l\'itinéraire.');
        return;
      }
      setStopoverSubStep(1);
      goToStep(2);
    } else if (formStep === 2) {
      if (stopoverSubStep === 1) {
        setStopoverSubStep(2);
      } else {
        goToStep(3);
      }
    } else if (formStep === 3) {
      if (!validateStep2()) return;
      goToStep(4);
    } else if (formStep === 4) {
      if (!validateStep3()) return;
      if (estimation) fetchPriceSuggestion(estimation.distanceKm);
      goToStep(5);
    }
  };

  const handleBack = () => {
    Keyboard.dismiss();
    if (formStep === 2) {
      if (stopoverSubStep === 2) {
        setStopoverSubStep(1);
      } else {
        goToStep(1);
      }
    } else if (formStep > 1) {
      goToStep(formStep - 1);
    } else {
      router.push('/(tabs)/home');
    }
  };

  const handleForward = () => {
    Keyboard.dismiss();
    if (formStep === 2 && stopoverSubStep === 1) {
      setStopoverSubStep(2);
      return;
    }
    if (formStep < maxStepReached) {
      const nextStep = formStep + 1;
      if (nextStep === 5 && estimation) {
        fetchPriceSuggestion(estimation.distanceKm);
      }
      goToStep(nextStep);
    }
  };

  const handleStepPress = (targetStep: number) => {
    Keyboard.dismiss();
    if (targetStep === formStep) return;
    if (targetStep <= maxStepReached) {
      if (targetStep === 2) {
        setStopoverSubStep(1);
      }
      if (targetStep === 5 && estimation) {
        fetchPriceSuggestion(estimation.distanceKm);
      }
      goToStep(targetStep);
    }
  };

  const handlePublishPress = () => {
    Keyboard.dismiss();
    const isProfileComplete = !!(user?.full_name && user.full_name.trim() !== '');
    if (!isProfileComplete) {
      setEditName(user?.full_name || '');
      setProfileStep('personal');
      setProfileModalVisible(true);
    } else if (!hasVehicle) {
      setShowVehicleWarning(true);
    } else if (!validateStep2()) {
      return;
    } else {
      setShowSummaryModal(true);
    }
  };

  const handlePublish = async () => {
    if (!validateStep2()) return;
    setLoading(true);
    try {
      const dateString = selectedDateObj.toISOString().split('T')[0];
      const priceNum = parseInt(price, 10);
      const payload: any = {
        departure_location: departure,
        arrival_location: arrival,
        departure_date: dateString,
        departure_time: time + ':00',
        driver_payout: priceNum,
        total_seats: seats,
        seats_available: seats,
        vehicle: vehicleId,
        accepts_parcels: false,
        description: description.trim() || null,
        music,
        smoking,
        chatty,
        air_conditioner: airCond,
        pets_allowed: petsAllowed,
        luggage_allowed: luggageAllowed,
        stops_allowed: stopsAllowed,
        distance_km: estimation?.distanceKm ?? null,
        duration_min: estimation?.durationMin ?? null,
      };

      if (departureCords) { payload.departure_latitude = departureCords.lat; payload.departure_longitude = departureCords.lon; }
      if (arrivalCords) { payload.arrival_latitude = arrivalCords.lat; payload.arrival_longitude = arrivalCords.lon; }

      if (stopovers && stopovers.length > 0) {
        payload.stopovers = stopovers.map((s, idx) => {
          const stopoverPrice = legPrices && legPrices.length > idx ? legPrices[idx] : 0;
          const arrivalPrice = legPrices && legPrices.length > idx + 1 ? legPrices[idx + 1] : 0;
          return {
            name: s.name,
            stopDurationMin: s.stopDurationMin,
            latitude: s.coords?.lat ?? null,
            longitude: s.coords?.lon ?? null,
            price: stopoverPrice,
            ...(idx === stopovers.length - 1 ? { arrival_price: arrivalPrice } : {})
          };
        });
      }

      let message = `Votre trajet de ${nomLieu(departure, { court: true })} vers ${nomLieu(arrival, { court: true })} a été publié !`;

      if (isRecurrent) {
        if (daySchedules.length === 0) {
          throw new Error("Veuillez sélectionner au moins un jour de départ.");
        }

        let totalCreated = 0;
        let totalFailed = 0;
        const allCreatedRides: any[] = [];
        const allFailedRides: any[] = [];

        for (const schedule of daySchedules) {
          const schedulePayload = {
            ...payload,
            is_recurrent: true,
            start_date: dateString,
            end_date: repeatType === 'single_week'
              ? (() => { const end = new Date(selectedDateObj); end.setDate(end.getDate() + 6); return end.toISOString().split('T')[0]; })()
              : endDateObj.toISOString().split('T')[0],
            repeat_type: 'weekly',
            week_days: [schedule.day],
            departure_time: schedule.time + ':00',
          };

          try {
            const res = await authFetch('/rides/', { method: 'POST', body: JSON.stringify(schedulePayload) });
            if (res.created_rides && Array.isArray(res.created_rides)) {
              allCreatedRides.push(...res.created_rides);
              totalCreated += res.created_count || res.created_rides.length;
            }
            if (res.failed_rides && Array.isArray(res.failed_rides)) {
              allFailedRides.push(...res.failed_rides);
              totalFailed += res.failed_count || res.failed_rides.length;
            }
          } catch (err: any) {
            // Retry une fois en cas d'erreur réseau
            const isNetworkError = err.message && (
              err.message.toLowerCase().includes('fetch failed') ||
              err.message.toLowerCase().includes('network request failed') ||
              err.message.toLowerCase().includes('host unreachable') ||
              err.message.toLowerCase().includes('noroutetohostexception')
            );

            if (isNetworkError) {
              try {
                await new Promise(resolve => setTimeout(resolve, 1500));
                const res = await authFetch('/rides/', { method: 'POST', body: JSON.stringify(schedulePayload) });
                if (res.created_rides && Array.isArray(res.created_rides)) {
                  allCreatedRides.push(...res.created_rides);
                  totalCreated += res.created_count || res.created_rides.length;
                }
                if (res.failed_rides && Array.isArray(res.failed_rides)) {
                  allFailedRides.push(...res.failed_rides);
                  totalFailed += res.failed_count || res.failed_rides.length;
                }
                continue; // retry réussi, passer au prochain créneau
              } catch (_retryErr: any) {
                // Retry échoué aussi — message propre
              }
            }

            let reason = isNetworkError
              ? "Connexion au serveur impossible. Vérifiez votre connexion et réessayez."
              : err.message || err.error || "Conflit d'horaire ou trajet déjà existant";

            if (err.failed_rides && Array.isArray(err.failed_rides)) {
              allFailedRides.push(...err.failed_rides);
              totalFailed += err.failed_count || err.failed_rides.length;
            } else {
              allFailedRides.push({
                date: dateString,
                day_name: `Créneau de ${schedule.time}`,
                reason
              });
              totalFailed += 1;
            }
          }
        }

        let alertTitle = 'Bilan de publication';
        if (totalFailed > 0 && totalCreated > 0) {
          alertTitle = '⚠️ Publication partielle des trajets';
        } else if (totalCreated > 0 && totalFailed === 0) {
          alertTitle = '🎉 Trajets récurrents créés !';
        } else {
          alertTitle = '❌ Erreur de publication';
        }

        let detailedMsg = '';

        if (allCreatedRides.length > 0) {
          detailedMsg += `✅ Trajets créés et publiés (${allCreatedRides.length}) :\n`;
          allCreatedRides.forEach((r: any) => {
            detailedMsg += ` • ${r.day_name || r.date} à ${r.time || time}\n`;
          });
        }

        if (allFailedRides.length > 0) {
          if (detailedMsg) detailedMsg += `\n`;
          detailedMsg += `⚠️ Trajets non créés (conflit d'horaire) (${allFailedRides.length}) :\n`;
          allFailedRides.forEach((r: any) => {
            detailedMsg += ` • ${r.day_name || r.date} : ${r.reason}\n`;
          });
        }

        if (totalCreated > 0) {
          CustomAlert.alert(alertTitle, detailedMsg, [
            { text: 'Voir mes trajets', onPress: () => router.push('/(tabs)/home') }
          ]);
          // Reset form
          setDeparture(''); setArrival(''); setDepartureCords(null); setArrivalCords(null);
          setStopovers([]); setDetectedStopovers([]); setGoogleRoutes([]); setSelectedRouteIndex(0); cheminBaseRef.current = null;
          setEstimation(null); setPrice(''); setSeats(3); setDescription('');
          setIsRecurrent(false); setSelectedDays([]); setDaySchedules([]);
          setPriceSuggestion(null);
          goToStep(1);
          setMaxStepReached(1);
        } else {
          CustomAlert.alert(alertTitle, detailedMsg || "Aucun trajet n'a pu être créé.");
        }
      } else {
        const res = await authFetch('/rides/', { method: 'POST', body: JSON.stringify(payload) });
        message = res.message ? res.message : message;
        CustomAlert.alert('Félicitations !', message, [
          { text: 'Voir mes trajets', onPress: () => router.push('/(tabs)/home') }
        ]);

        // Reset form
        setDeparture(''); setArrival(''); setDepartureCords(null); setArrivalCords(null);
        setStopovers([]); setDetectedStopovers([]); setGoogleRoutes([]); setSelectedRouteIndex(0); cheminBaseRef.current = null;
        setEstimation(null); setPrice(''); setSeats(3); setDescription('');
        setIsRecurrent(false); setSelectedDays([]); setDaySchedules([]);
        setPriceSuggestion(null);
        goToStep(1);
        setMaxStepReached(1);
      }
    } catch (error: any) {
      const isNetworkErr = error.message && (
        error.message.toLowerCase().includes('fetch failed') ||
        error.message.toLowerCase().includes('network request failed') ||
        error.message.toLowerCase().includes('host unreachable') ||
        error.message.toLowerCase().includes('noroutetohostexception')
      );
      const userMessage = isNetworkErr
        ? 'Connexion au serveur impossible. Vérifiez que vous êtes bien connecté au Wi-Fi et réessayez.'
        : error.message || 'Impossible de publier le trajet.';
      CustomAlert.alert('Erreur de publication', userMessage);
    } finally {
      setLoading(false);
    }
  };

  // Avatar and license picker
  const pickAvatar = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') { CustomAlert.alert('Permission refusée', 'Autorisez l\'accès à votre caméra.'); return; }
    const result = await ImagePicker.launchCameraAsync({ allowsEditing: false, quality: 0.8 });
    if (!result.canceled && result.assets[0]) setAvatarUri(result.assets[0].uri);
  };

  const pickLicensePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') { CustomAlert.alert('Permission refusée', 'Autorisez l\'accès à votre caméra.'); return; }
    const result = await ImagePicker.launchCameraAsync({ allowsEditing: false, quality: 0.8 });
    if (!result.canceled && result.assets[0]) setDriverLicensePhoto(result.assets[0].uri);
  };

  const handleSavePersonal = async () => {
    if (!editName.trim()) { CustomAlert.alert('Erreur', 'Le nom complet est obligatoire.'); return; }
    setIsSavingProfile(true);
    try {
      const formData = new FormData();
      formData.append('full_name', editName);
      if (editEmail) formData.append('email', editEmail);
      if (avatarUri && avatarUri !== user?.avatar) {
        await appendFileToFormData(formData, 'avatar', avatarUri, 'avatar.jpg');
      }
      await authFetch(`/users/${user!.id}/`, { method: 'PATCH', body: formData });
      updateUser({ full_name: editName, avatar: avatarUri, email: editEmail });
      setProfileStep('vehicle');
    } catch (e: any) {
      CustomAlert.alert('Erreur', e.message || 'Impossible de sauvegarder.');
    } finally { setIsSavingProfile(false); }
  };

  const handleSaveVehicle = async () => {
    if (!brandModel.trim() || !plate.trim()) { CustomAlert.alert('Erreur', 'Veuillez remplir les champs obligatoires du véhicule.'); return; }
    if (vehicleType === 'voiture') {
      if (!driverLicense.trim() || !licenseExpiration.trim() || !driverLicensePhoto) {
        CustomAlert.alert('Erreur', 'Les informations du permis de conduire sont obligatoires pour les voitures.'); return;
      }
      const expDate = new Date(licenseExpiration); const today = new Date(); today.setHours(0, 0, 0, 0);
      if (expDate < today) { setLicenseExpirationError('La date de votre permis est déjà expirée.'); return; }
      else setLicenseExpirationError('');
    }
    setIsSavingProfile(true);
    const formData = new FormData();
    formData.append('owner', user!.id);
    formData.append('brand_model', brandModel);
    formData.append('color', vehicleColor.trim() || 'Gris');
    formData.append('license_plate', plate);
    formData.append('vehicle_type', vehicleType);
    if (vehicleType === 'voiture') {
      formData.append('driver_license_number', driverLicense);
      formData.append('license_expiration', licenseExpiration);
    }
    if (vehicleType === 'voiture' && driverLicensePhoto && !driverLicensePhoto.startsWith('http')) {
      await appendFileToFormData(formData, 'driver_license_photo', driverLicensePhoto, 'license.jpg');
    }
    try {
      const targetVehicleId = vehicleId;
      const method = targetVehicleId ? 'PATCH' : 'POST';
      const url = targetVehicleId ? `/vehicles/${targetVehicleId}/` : '/vehicles/';
      const res = await authFetch(url, { method, body: formData });
      if (res && res.id) {
        setVehicleId(res.id);
      }
      setHasVehicle(true);
      setProfileStep('preferences');
    } catch (e: any) {
      CustomAlert.alert('Erreur', e.message || 'Impossible d\'enregistrer le véhicule.');
    } finally { setIsSavingProfile(false); }
  };

  const handleSavePrefs = async () => {
    setIsSavingProfile(true);
    try {
      await authFetch('/preferences/', { method: 'POST', body: JSON.stringify({ user: user!.id, music, smoking, chatty, air_conditioner: airCond }) });
    } catch (_) { } finally { setIsSavingProfile(false); }
    setProfileModalVisible(false);
    handlePublish();
  };

  const calcCommission = (driverPayout: number) => {
    if (!financialSettings) {
      const pct = 10;
      const minC = 100;
      let commission = Math.floor(driverPayout * (pct / 100));
      if (commission < minC) commission = minC;
      return commission;
    }
    if (!financialSettings.is_commission_active) return 0;
    const pct = financialSettings.commission_percentage !== undefined ? financialSettings.commission_percentage : 10;
    const minC = financialSettings.min_commission !== undefined ? financialSettings.min_commission : 100;
    const maxC = financialSettings.max_commission;
    let commission = Math.floor(driverPayout * (pct / 100));
    if (commission < minC) commission = minC;
    if (maxC && commission > maxC) commission = maxC;
    return commission;
  };

  return {
    formStep,
    maxStepReached,
    handleForward,
    handleStepPress,
    setMaxStepReached,
    stopoverSubStep,
    stepAnim,
    departure,
    arrival,
    departureCords,
    arrivalCords,
    estimation,
    estimationLoading,
    googleRoutes,
    selectedRouteIndex,
    mapReady,
    showDatePicker,
    selectedDateObj,
    timeDate,
    time,
    seats,
    pickingLocationFor,
    showTimePicker,
    isRecurrent,
    endDateObj,
    showEndDatePicker,
    repeatType,
    selectedDays,
    daySchedules,
    stopovers,
    detectedStopovers,
    priceSuggestion,
    price,
    priceLoading,
    legs,
    legPrices,
    priceInputFocused,
    localPriceText,
    music,
    smoking,
    chatty,
    airCond,
    petsAllowed,
    luggageAllowed,
    luggageSize,
    luggageType,
    luggageMaxWeightKg,
    drivingRelay,
    stopsAllowed,
    description,
    loading,
    showSummaryModal,
    financialSettings,
    profileModalVisible,
    profileStep,
    isSavingProfile,
    editName,
    editEmail,
    avatarUri,
    brandModel,
    vehicleColor,
    plate,
    vehicleType,
    driverLicense,
    licenseExpiration,
    licenseExpirationError,
    driverLicensePhoto,
    hasVehicle,
    vehicleId,
    checkingVehicle,
    availableVehicles,
    selectVehicle,
    checkVehicle,
    showVehicleWarning,
    showExpiredLicenseWarning,
    setDeparture,
    setArrival,
    setDepartureCords,
    setArrivalCords,
    setStopovers,
    setDetectedStopovers,
    setPrice,
    setLocalPriceText,
    setSeats,
    setDescription,
    setIsRecurrent,
    setSelectedDays,
    setDaySchedules,
    setRepeatType,
    setSelectedDateObj,
    setEndDateObj,
    setTime,
    setPickingLocationFor,
    setShowDatePicker,
    setShowTimePicker,
    setShowEndDatePicker,
    toggleStopoverCheck,
    addStopover,
    updateStopover,
    removeStopover,
    reorderStopovers,
    handleNext,
    handleBack,
    handlePublishPress,
    handlePublish,
    onMapMessage,
    handleSelectRoute,
    pickAvatar,
    pickLicensePhoto,
    handleSavePersonal,
    handleSaveVehicle,
    handleSavePrefs,
    setProfileModalVisible,
    setProfileStep,
    setEditName,
    setEditEmail,
    setBrandModel,
    setVehicleColor,
    setPlate,
    setVehicleType,
    setDriverLicense,
    setLicenseExpiration,
    setDriverLicensePhoto,
    setShowVehicleWarning,
    setShowExpiredLicenseWarning,
    setPriceInputFocused,
    updateOverallPrice,
    setLegPrices,
    setMusic,
    setSmoking,
    setChatty,
    setAirCond,
    setPetsAllowed,
    setLuggageAllowed,
    setLuggageSize,
    setLuggageType,
    setLuggageMaxWeightKg,
    setDrivingRelay,
    setStopsAllowed,
    setShowSummaryModal,
    calcCommission,
  };
}
