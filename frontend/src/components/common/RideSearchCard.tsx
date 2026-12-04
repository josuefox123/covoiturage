import { formatPrice, formatNumber } from '../../utils/money';
import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../../theme';
import { Ride } from '../../types/ride';
import ProfileAvatar from './ProfileAvatar';

const PRIMARY_COLOR = theme.colors.primary;

export interface RideSearchCardProps {
  ride: Ride;
  onPress: () => void;
  index?: number;
  animated?: boolean;
  searchedDeparture?: string;
  searchedDestination?: string;
  searchedSeats?: number;
}

const extractCity = (locStr: string | undefined): string => {
  if (!locStr) return '';
  const parts = locStr.replace(/\//g, ',').split(',').map((p) => p.trim());
  const ignore = new Set(['bénin', 'benin', 'togo', 'nigeria', 'ghana', 'burkina', 'france']);
  const cleanParts = parts.filter((p) => p && !ignore.has(p.toLowerCase()));
  return cleanParts.length ? cleanParts[cleanParts.length - 1].toLowerCase() : (parts[0] || '').toLowerCase();
};

const isSameLocation = (locA?: string, locB?: string): boolean => {
  if (!locA || !locB) return false;
  const a = locA.toLowerCase().trim();
  const b = locB.toLowerCase().trim();
  if (a === b) return true;
  if (a.includes(b) || b.includes(a)) return true;
  const cityA = extractCity(locA);
  const cityB = extractCity(locB);
  return !!(cityA && cityB && cityA === cityB);
};

const formatFullDate = (dateString: string | undefined) => {
  if (!dateString) return 'Date inconnue';
  try {
    const d = new Date(dateString);
    let formatted = new Intl.DateTimeFormat('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(d);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  } catch (e) {
    return dateString;
  }
};

export default function RideSearchCard({
  ride,
  onPress,
  index = 0,
  animated = true,
  searchedDeparture,
  searchedDestination,
  searchedSeats,
}: RideSearchCardProps) {
  const fadeAnim = useRef(new Animated.Value(animated ? 0 : 1)).current;
  const translateY = useRef(new Animated.Value(animated ? 30 : 0)).current;

  useEffect(() => {
    if (animated) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 400,
          delay: index * 100,
          useNativeDriver: true,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          delay: index * 100,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [animated, index]);

  const driverName = ride.driver_details?.full_name || 'Conducteur';
  
  const calcCommission = (driverPayout: number) => {
    const pct = 10;
    const minC = 100;
    let comm = Math.floor(driverPayout * (pct / 100));
    if (comm < minC) comm = minC;
    return comm;
  };

  const departureTime = ride.departure_time?.substring(0, 5) || '--:--';
  const seatsLeft = ride.seats_available || 0;

  // Déterminer le lieu de départ affiché
  let displayDeparture = ride.departure_location || 'Départ';
  let isIntermediatePickup = false;
  if (searchedDeparture) {
    if (isSameLocation(searchedDeparture, ride.departure_location)) {
      displayDeparture = ride.departure_location || searchedDeparture;
    } else {
      displayDeparture = searchedDeparture;
      isIntermediatePickup = true;
    }
  }

  // Déterminer le lieu d'arrivée affiché
  let displayArrival = ride.arrival_location || 'Arrivée';
  let isIntermediateDropoff = false;
  if (searchedDestination) {
    if (isSameLocation(searchedDestination, ride.arrival_location)) {
      displayArrival = ride.arrival_location || searchedDestination;
    } else {
      displayArrival = searchedDestination;
      isIntermediateDropoff = true;
    }
  }

  const isSegment = !!(ride.price_per_seat && ride.original_price_per_seat && Number(ride.price_per_seat) !== Number(ride.original_price_per_seat));
  const isIntermediate = isIntermediatePickup || isIntermediateDropoff || isSegment;

  const getDisplayPrice = () => {
    // 0. Si un tarif de portion spécifique est fourni via portion_price
    if ((ride as any).portion_price !== undefined && Number((ride as any).portion_price) > 0) {
      return Number((ride as any).portion_price);
    }
    // 1. Le backend fournit directement le tarif du tronçon recherché dans ride.price_per_seat
    if (ride.price_per_seat !== undefined && ride.price_per_seat !== null) {
      return Number(ride.price_per_seat);
    }
    return 0;
  };

  const displayPriceVal = getDisplayPrice();
  const price = formatNumber(displayPriceVal);
  const priceUnit = isIntermediate ? 'Prix du trajet' : 'par place';
  const rawFullPrice = ride.original_price_per_seat || (ride as any).full_price || (ride as any).full_price_per_seat;
  const fullPriceVal = rawFullPrice && Number(rawFullPrice) > displayPriceVal ? Number(rawFullPrice) : null;

  // Recherche : departure_time est l'heure de passage au point de montée du passager ; la durée
  // est celle de son tronçon (avant : durée du trajet entier, arrivée trop tardive en cours de route)
  const dureeMin = ride.duration_segment_min || ride.duration_min;
  const getArrivalTime = () => getArrivalTimeHelper(ride.departure_time, dureeMin);
  const getDurationText = () => getDurationTextHelper(dureeMin);
  const arrivalTime = getArrivalTime();
  const durationText = getDurationText();
  
  const parseLoc = (locStr: string | undefined | null) => {
    if (!locStr) return { name: '', note: '' };
    const parts = locStr.split('|||');
    let name = (parts[0] || '').trim();
    name = name.replace(/,\s*(bénin|benin|togo|nigeria|ghana|france)\s*$/i, '');
    return { name, note: (parts[1] || '').trim() };
  };

  const parsedDep = parseLoc(displayDeparture);
  const parsedArr = parseLoc(displayArrival);

  return (
    <Animated.View
      style={[
        styles.rideCardWrapper,
        {
          opacity: fadeAnim,
          transform: [{ translateY }],
        },
      ]}
    >
      <TouchableOpacity onPress={onPress} activeOpacity={0.95}>
        <View style={styles.rideCard}>
          {/* Main Row : Timeline à gauche, Prix à droite */}
          <View style={styles.mainRow}>
            <View style={styles.routeContainer}>
              
              {/* Departure Point Row */}
              <View style={styles.routePointRow}>
                <Text style={styles.timeText}>{departureTime}</Text>
                <View style={styles.indicatorContainer}>
                  <View style={[styles.timelineDot, { borderColor: PRIMARY_COLOR }]} />
                  <View style={[styles.timelineLine, { backgroundColor: PRIMARY_COLOR }]} />
                </View>
                <View style={styles.cityTextContainer}>
                  <Text style={styles.cityText} numberOfLines={2}>
                    {parsedDep.name || 'Départ'}
                  </Text>
                  {parsedDep.note ? (
                    <Text style={styles.noteText} numberOfLines={1}>
                      {parsedDep.note}
                    </Text>
                  ) : null}
                </View>
              </View>

              {/* Middle Connection Row */}
              <View style={styles.durationRow}>
                <View style={styles.timePlaceholder} />
                <View style={styles.indicatorContainer}>
                  <View style={[styles.timelineLine, { backgroundColor: PRIMARY_COLOR, height: 16 }]} />
                </View>
                <View style={styles.durationTextContainer}>
                  {durationText ? <Text style={styles.durationText}>{durationText}</Text> : null}
                </View>
              </View>

              {/* Arrival Point Row */}
              <View style={styles.routePointRow}>
                <Text style={styles.timeText}>{arrivalTime}</Text>
                <View style={styles.indicatorContainer}>
                  <View style={[styles.timelineDot, { borderColor: '#10B981' }]} />
                </View>
                <View style={styles.cityTextContainer}>
                  <Text style={styles.cityText} numberOfLines={2}>
                    {parsedArr.name || 'Arrivée'}
                  </Text>
                  {parsedArr.note ? (
                    <Text style={styles.noteText} numberOfLines={1}>
                      {parsedArr.note}
                    </Text>
                  ) : null}
                </View>
              </View>

            </View>

            {/* Zone de prix */}
            <View style={styles.priceContainer}>
              <Text style={styles.priceSub}>{isIntermediate ? 'Prix du trajet' : 'Prix par place'}</Text>
              <View style={styles.priceRow}>
                <Text style={styles.priceText}>{price}</Text>
                <Text style={styles.priceCurrency}> FCFA</Text>
              </View>
              {isIntermediate && fullPriceVal ? (
                <Text style={styles.fullPriceText} numberOfLines={2}>
                  Complet : {formatPrice(fullPriceVal)}
                </Text>
              ) : null}
            </View>
          </View>

          {/* Date de départ sous forme de badge discret */}
          <View style={styles.dateBarSimple}>
            <Ionicons name="calendar-outline" size={12} color="#64748B" />
            <Text style={styles.dateTextSimple}>
              {formatFullDate(ride.departure_date)}
            </Text>
          </View>

          {/* Séparateur horizontal */}
          <View style={styles.divider} />

          {/* Bottom Row : Conducteur, Étoiles et Icônes de confort */}
          <View style={styles.driverRow}>
            <View style={styles.driverLeft}>
              {/* Type de véhicule à gauche */}
              {(() => {
                const vType = String(ride.vehicle_details?.vehicle_type || ride.driver_details?.vehicles?.[0]?.vehicle_type || (ride as any).vehicle_type || 'voiture').toLowerCase();
                const icon = vType === 'moto' ? 'bicycle-outline' : vType === 'tricycle' ? 'car-sport-outline' : 'car-outline';
                return <Ionicons name={icon} size={18} color="#64748B" style={{ marginRight: 2 }} />;
              })()}

              <ProfileAvatar name={driverName} url={ride.driver_details?.avatar} size={32} showBorder={false} />
              
              <View style={styles.driverInfoStack}>
                <Text style={styles.driverNameText}>{driverName}</Text>
                <View style={styles.ratingRow}>
                  <Ionicons name="star" size={11} color="#EAB308" />
                  <Text style={styles.ratingText}>
                    {ride.driver_details?.rating ? Number(ride.driver_details.rating).toFixed(1) : '5.0'}
                  </Text>
                  {(ride.driver_details?.rides_count ?? 0) > 10 && (
                    <View style={styles.superDriverBadge}>
                      <Text style={styles.superDriverText}>Super Chauffeur</Text>
                    </View>
                  )}
                </View>
              </View>
            </View>

            {/* Badges de confort (Places dispo, etc.) */}
            <View style={styles.driverRight}>
              {searchedSeats !== undefined && searchedSeats > 0 && seatsLeft < searchedSeats ? (
                <View style={styles.warningSeatsBadge}>
                  <Ionicons name="warning-outline" size={12} color="#DC2626" />
                  <Text style={styles.warningSeatsText}>
                    {seatsLeft} pl.
                  </Text>
                </View>
              ) : (
                <View style={styles.seatsBadge}>
                  <Ionicons 
                    name={ride.status === 'started' || ride.status === 'completed' ? "car-sport-outline" : "people-outline"} 
                    size={13} 
                    color={PRIMARY_COLOR} 
                  />
                  <Text style={styles.seatsText}>
                    {ride.status === 'started' 
                      ? 'En cours' 
                      : ride.status === 'completed' 
                        ? 'Terminé' 
                        : seatsLeft > 0 
                          ? `${seatsLeft} pl.` 
                          : 'Complet'}
                  </Text>
                </View>
              )}

              {/* Éclat ou réservation instantanée */}
              <Ionicons name="flash" size={16} color="#EAB308" />
            </View>
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

// Fonction de calcul de l'heure d'arrivée
function getArrivalTimeHelper(depTime: string | undefined, durationMin: number | undefined) {
  if (!depTime) return '--:--';
  try {
    const [h, m] = depTime.split(':').map(Number);
    const duration = durationMin || 0;
    const totalMinutes = h * 60 + m + duration;
    const arrH = Math.floor(totalMinutes / 60) % 24;
    const arrM = totalMinutes % 60;
    return `${String(arrH).padStart(2, '0')}:${String(arrM).padStart(2, '0')}`;
  } catch (e) {
    return '--:--';
  }
}

// Fonction de formatage de la durée
function getDurationTextHelper(durationMin: number | undefined) {
  if (!durationMin) return '';
  const h = Math.floor(durationMin / 60);
  const m = durationMin % 60;
  return h > 0 ? `${h}h${m > 0 ? String(m).padStart(2, '0') : ''}` : `${m}min`;
}

const styles = StyleSheet.create({
  rideCardWrapper: {
    marginBottom: 12,
    marginHorizontal: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 3,
  },
  rideCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  mainRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  routeContainer: {
    flex: 1,
    minWidth: 0,
    marginRight: 10,
  },
  routePointRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  timeText: {
    width: 44,
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    paddingTop: 1,
  },
  indicatorContainer: {
    width: 16,
    alignItems: 'center',
    alignSelf: 'stretch',
  },
  timelineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 2,
    backgroundColor: '#FFFFFF',
    marginTop: 5,
  },
  timelineLine: {
    width: 2,
    flex: 1,
    borderRadius: 1,
  },
  cityTextContainer: {
    flex: 1,
    minWidth: 0,
    paddingLeft: 6,
    paddingBottom: 4,
  },
  cityText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    lineHeight: 18,
  },
  noteText: {
    fontSize: 11,
    color: PRIMARY_COLOR,
    fontWeight: '600',
    marginTop: 2,
  },
  durationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 18,
  },
  timePlaceholder: {
    width: 44,
  },
  durationTextContainer: {
    flex: 1,
    minWidth: 0,
    paddingLeft: 6,
  },
  durationText: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '500',
  },
  priceContainer: {
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
    maxWidth: '38%',
    flexShrink: 0,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
  },
  priceText: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  priceCurrency: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 2,
  },
  priceSub: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '500',
    marginTop: 2,
    textAlign: 'right',
  },
  fullPriceText: {
    fontSize: 9,
    color: '#64748B',
    fontWeight: '500',
    marginTop: 2,
    textAlign: 'right',
  },
  dateBarSimple: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
    paddingLeft: 2,
  },
  dateTextSimple: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  stopoversContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
    paddingLeft: 2,
  },
  stopoversLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  stopoverChip: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  stopoverText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#D97706',
  },
  intermediateBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#FCD34D',
    gap: 10,
  },
  intermediateBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingTop: 1,
  },
  intermediateBannerNB: {
    fontSize: 11,
    fontWeight: '900',
    color: '#D97706',
    letterSpacing: 0.5,
  },
  intermediateBannerText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#78350F',
    flex: 1,
    lineHeight: 16,
  },
  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 8,
  },
  driverRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  driverLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  driverInfoStack: {
    flexDirection: 'column',
  },
  driverNameText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 1,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  superDriverBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    marginLeft: 6,
  },
  superDriverText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  driverRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  warningSeatsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    gap: 4,
  },
  warningSeatsText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
  },
  seatsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  seatsText: {
    fontSize: 11,
    fontWeight: '600',
    color: PRIMARY_COLOR,
    marginLeft: 4,
  },
});
