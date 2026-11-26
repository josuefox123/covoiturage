import React from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, ScrollView, ActivityIndicator, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Booking } from '../../../../src/types';
import { formatPrice } from '../../../utils/money';

interface PassengerNegotiationModalProps {
  visible: boolean;
  myBooking: Booking | null;
  driverName: string;
  departure?: string;
  destination?: string;
  bookingLoading: boolean;
  onClose: () => void;
  onAccept: () => void;
  onReject: () => void;
}

export function PassengerNegotiationModal({
  visible,
  myBooking,
  driverName,
  departure,
  destination,
  bookingLoading,
  onClose,
  onAccept,
  onReject
}: PassengerNegotiationModalProps) {
  const insets = useSafeAreaInsets();
  const safeBottom = Math.max(insets.bottom, Platform.OS === 'android' ? 24 : 16);
  const seats = myBooking?.seats_booked || 1;
  const surcharge = (myBooking?.pickup_surcharge || 0) + (myBooking?.dropoff_surcharge || 0);
  const breakdown = myBooking?.pricing_breakdown;
  // Total réellement prélevé (commission et suppléments inclus), calculé par le backend
  const totalAmount = breakdown?.total_to_pay || myBooking?.portion_price || myBooking?.total_amount || myBooking?.amount_paid_online || 0;
  // Prix par place payé par le passager, SANS les suppléments (affichés à part) :
  // sinon le détail compte les suppléments deux fois et ne retombe pas sur le total.
  const unitPrice = breakdown && typeof breakdown.driver_price === 'number'
    ? breakdown.driver_price + (breakdown.commission || 0)
    : seats > 0 && totalAmount > 0
      ? Math.round(Math.max(0, totalAmount - surcharge) / seats)
      : (myBooking?.driver_counter_price ?? myBooking?.custom_price ?? myBooking?.passenger_proposed_price ?? myBooking?.price ?? 0);

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Proposition de tarif reçue !</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color="#1F2937" />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={[styles.modalScroll, { paddingBottom: safeBottom + 24 }]} showsVerticalScrollIndicator={false}>
            <Text style={{ fontSize: 14, color: '#6B7280', marginBottom: 16 }}>
              Le conducteur {driverName} vous propose un tarif révisé pour votre trajet :
            </Text>

            {/* Portion recap */}
            <View style={{ backgroundColor: '#F3F4F6', borderRadius: 12, padding: 16, marginBottom: 16 }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: '#6B7280', marginBottom: 4 }}>
                VOTRE TRAJET ({seats} place{seats > 1 ? 's' : ''})
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#1F2937', flexShrink: 1 }} numberOfLines={1}>
                  {myBooking?.departure_location || departure}
                </Text>
                <Ionicons name="arrow-forward" size={13} color="#6B7280" style={{ marginHorizontal: 6 }} />
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#1F2937', flexShrink: 1 }} numberOfLines={1}>
                  {myBooking?.arrival_location || destination}
                </Text>
              </View>
            </View>

            {/* Détail du calcul de tarif */}
            <View style={{ backgroundColor: '#FFFBEB', borderWidth: 1.5, borderColor: '#FDE68A', borderRadius: 16, padding: 16, marginBottom: 24, gap: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 13, color: '#92400E', fontWeight: '600' }}>Prix par place, frais inclus :</Text>
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#1F2937' }}>{formatPrice(unitPrice)} / place</Text>
              </View>
              {surcharge > 0 && (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 13, color: '#92400E', fontWeight: '600' }}>Suppléments (prise en charge) :</Text>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: '#1F2937' }}>+{formatPrice(surcharge)}</Text>
                </View>
              )}
              <View style={{ height: 1, backgroundColor: '#FCD34D', marginVertical: 4 }} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#B45309' }}>TOTAL À PAYER :</Text>
                <Text style={{ fontSize: 20, fontWeight: '900', color: '#D97706' }}>
                  {formatPrice(totalAmount)}
                </Text>
              </View>
            </View>

            {/* Action Buttons */}
            <TouchableOpacity
              style={[styles.bookBtn, { width: '100%', marginBottom: 12, backgroundColor: '#16A34A' }]}
              onPress={onAccept}
              disabled={bookingLoading}
            >
              {bookingLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <View style={styles.btnRow}>
                  <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
                  <Text style={styles.bookBtnText}>ACCEPTER & PAYER (OUI)</Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.bookBtn, { width: '100%', backgroundColor: '#DC2626', marginBottom: 12 }]}
              onPress={onReject}
              disabled={bookingLoading}
            >
              {bookingLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <View style={styles.btnRow}>
                  <Ionicons name="close-circle" size={20} color="#FFFFFF" />
                  <Text style={styles.bookBtnText}>REFUSER (NON)</Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.bookBtn, { width: '100%', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB' }]}
              onPress={onClose}
            >
              <Text style={[styles.bookBtnText, { color: '#6B7280' }]}>RETOUR</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end'
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '85%'
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    paddingBottom: 12
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1F2937'
  },
  modalScroll: {
    paddingBottom: 24
  },
  bookBtn: {
    height: 56,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center'
  },
  bookBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF'
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  }
});
