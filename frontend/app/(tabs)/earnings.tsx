import { formatPrice } from '../../src/utils/money';
import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Animated,
  StatusBar,
  Image,
  Keyboard,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useFocusEffect } from 'expo-router';
import { useAuth } from '../../src/context/AuthContext';
import HistoriqueRetraits from '../../src/features/gains/HistoriqueRetraits';
import { messageRetraitClair } from '../../src/features/gains/messagesRetrait';

/** Minimum d'un retrait Mobile Money (imposé par FeexPay, vérifié aussi par le serveur). */
const RETRAIT_MINIMUM = 50;

const THEME = {
  primary: '#2563EB',
  primaryDark: '#1D4ED8',
  primaryLight: '#EFF6FF',
  primarySoft: '#DBEAFE',
  accent: '#F59E0B',
  accentLight: '#FEF3C7',
  success: '#10B981',
  successLight: '#ECFDF5',
  danger: '#EF4444',
  dangerLight: '#FEF2F2',
  background: '#F8FAFC',
  surface: '#FFFFFF',
  border: '#E2E8F0',
  text: '#0F172A',
  textSecondary: '#64748B',
  textMuted: '#94A3B8',
};

const OPERATORS = [
  {
    key: 'mtn',
    label: 'MTN Mobile Money',
    subtitle: 'MoMo Bénin (+229)',
    short: 'MTN',
    color: '#F59E0B',
    logo: require('../../assets/images/operators/mtn.png'),
  },
  {
    key: 'moov',
    label: 'Moov Money',
    subtitle: 'Moov Bénin (+229)',
    short: 'Moov',
    color: '#0284C7',
    logo: require('../../assets/images/operators/moov.png'),
  },
  {
    key: 'celtiis',
    label: 'Celtiis Cash',
    subtitle: 'Celtiis Bénin (+229)',
    short: 'Celtiis',
    color: '#7C3AED',
    logo: require('../../assets/images/operators/celtiis.png'),
  },
] as const;

type OperatorKey = typeof OPERATORS[number]['key'];

interface PayoutItem {
  payout_id: string;
  reference: string | null;
  amount: number;
  status: 'pending' | 'processing' | 'paid' | 'failed' | 'cancelled';
  operator: string;
  phone_number: string;
  requested_at: string | null;
  paid_at: string | null;
}

interface RideEarning {
  ride_id: string;
  departure_location: string;
  arrival_location: string;
  departure_date: string;
  bookings_count: number;
  gross_amount: number;
  driver_amount: number;
  zemy_commission: number;
  payment_status: string;
  payouts: PayoutItem[];
}

interface Summary {
  gross_amount: number;
  zemy_commission: number;
  driver_amount: number;
  already_paid: number;
  in_processing: number;
  available_balance: number;
}

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  paid: { label: 'Versé', color: '#10B981', bg: '#ECFDF5' },
  processing: { label: 'En cours', color: '#2563EB', bg: '#EFF6FF' },
  pending: { label: 'En attente', color: '#F59E0B', bg: '#FEF3C7' },
  failed: { label: 'Échoué', color: '#EF4444', bg: '#FEF2F2' },
  cancelled: { label: 'Annulé', color: '#64748B', bg: '#F1F5F9' },
};

function formatAmount(amount?: number | null): string {
  if (amount === undefined || amount === null || isNaN(amount)) return '0 FCFA';
  return formatPrice(amount);
}

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function PayoutBadge({ status }: { status: string }) {
  const config = STATUS_CONFIG[status] || { label: status || 'Inconnu', color: '#64748B', bg: '#F1F5F9' };
  return (
    <View style={[styles.badge, { backgroundColor: config.bg }]}>
      <View style={[styles.badgeDot, { backgroundColor: config.color }]} />
      <Text style={[styles.badgeText, { color: config.color }]}>{config.label}</Text>
    </View>
  );
}

function RideEarningCard({ item }: { item: RideEarning }) {
  const [expanded, setExpanded] = useState(false);
  const hasPayouts = Array.isArray(item.payouts) && item.payouts.length > 0;

  const depCity = (item.departure_location || 'Départ').split(',')[0].trim();
  const arrCity = (item.arrival_location || 'Arrivée').split(',')[0].trim();

  return (
    <View style={styles.txCard}>
      <TouchableOpacity
        style={styles.txHeader}
        onPress={() => hasPayouts && setExpanded(!expanded)}
        activeOpacity={hasPayouts ? 0.7 : 1}
      >
        <View style={styles.txIconContainer}>
          <Ionicons name="car-sport" size={18} color={THEME.primary} />
        </View>

        <View style={styles.txInfo}>
          <View style={styles.txRouteRow}>
            <Text style={styles.txCity} numberOfLines={1}>{depCity}</Text>
            <Ionicons name="arrow-forward" size={11} color={THEME.textMuted} style={{ marginHorizontal: 5 }} />
            <Text style={styles.txCity} numberOfLines={1}>{arrCity}</Text>
          </View>
          <Text style={styles.txMeta}>
            {formatDate(item.departure_date)} · {item.bookings_count} passager{item.bookings_count > 1 ? 's' : ''}
          </Text>
        </View>

        <View style={styles.txRight}>
          <Text style={styles.txAmount}>+{formatAmount(item.driver_amount)}</Text>
          {hasPayouts ? (
            <View style={styles.expandTag}>
              <Ionicons
                name={expanded ? 'chevron-up' : 'chevron-down'}
                size={12}
                color={THEME.textSecondary}
              />
            </View>
          ) : (
            <View style={styles.availableTag}>
              <Text style={styles.availableTagText}>Disponible</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>

      <View style={styles.commissionRow}>
        <Text style={styles.commissionLabel}>Commission Zemy :</Text>
        <Text style={styles.commissionValue}>− {formatAmount(item.zemy_commission)}</Text>
      </View>

      {expanded && hasPayouts && (
        <View style={styles.payoutsContainer}>
          <Text style={styles.payoutsSectionTitle}>Détails des versements Mobile Money</Text>
          {item.payouts.map((p) => (
            <View key={p.payout_id} style={styles.payoutRow}>
              <View style={styles.payoutLeft}>
                <Ionicons name="phone-portrait-outline" size={13} color={THEME.textMuted} />
                <Text style={styles.payoutPhone} numberOfLines={1}>
                  {p.phone_number || 'Numéro indisponible'}
                </Text>
              </View>
              <Text style={styles.payoutAmt}>{formatAmount(p.amount)}</Text>
              <PayoutBadge status={p.status} />
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

interface WithdrawModalProps {
  visible: boolean;
  availableBalance: number;
  onClose: () => void;
  /** Demande traitée (réussie ou refusée) : identifiant du retrait, pour le mettre en avant dans l'historique. */
  onSuccess: (payoutId?: string) => void;
  authFetch: (endpoint: string, options?: RequestInit) => Promise<any>;
}

function WithdrawModal({
  visible,
  availableBalance,
  onClose,
  onSuccess,
  authFetch,
}: WithdrawModalProps) {
  const [step, setStep] = useState<'form' | 'confirm' | 'loading' | 'success'>('form');
  const [amount, setAmount] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [operator, setOperator] = useState<OperatorKey>('mtn');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [payoutResult, setPayoutResult] = useState<any>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const modalScrollRef = useRef<any>(null);

  const handleClose = () => {
    if (isSubmitting) return;
    setStep('form');
    setAmount('');
    setPhoneNumber('');
    setOperator('mtn');
    setError('');
    setIsSubmitting(false);
    setPayoutResult(null);
    onClose();
  };

  const handleContinue = () => {
    setError('');
    const amtNum = parseInt(amount.replace(/\s/g, ''), 10);
    if (!amount || isNaN(amtNum) || amtNum <= 0) {
      setError('Veuillez entrer un montant valide supérieur à 0.');
      return;
    }
    if (amtNum > availableBalance) {
      setError(`Le montant dépasse votre solde disponible (${formatAmount(availableBalance)}).`);
      return;
    }
    if (amtNum < RETRAIT_MINIMUM) {
      setError(`Le montant minimum d'un retrait est de ${RETRAIT_MINIMUM} FCFA.`);
      return;
    }
    // Numéro béninois : 10 chiffres commençant par 01 (ancien format à 8 chiffres accepté)
    const chiffres = phoneNumber.replace(/\D/g, '');
    const numeroValide = /^01\d{8}$/.test(chiffres) || /^\d{8}$/.test(chiffres)
      || /^22901\d{8}$/.test(chiffres) || /^229\d{8}$/.test(chiffres);
    if (!numeroValide) {
      setError('Entrez votre numéro Mobile Money à 10 chiffres (il commence par 01).');
      return;
    }
    setStep('confirm');
  };

  /** Ferme la fenêtre (sans la garde « envoi en cours ») et signale le résultat à l'écran des gains. */
  const terminer = (payoutId?: string) => {
    setStep('form');
    setAmount('');
    setPhoneNumber('');
    setOperator('mtn');
    setError('');
    setIsSubmitting(false);
    setPayoutResult(null);
    onSuccess(payoutId);
  };

  const handleConfirm = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setStep('loading');
    setError('');

    try {
      const amtNum = parseInt(amount.replace(/\s/g, ''), 10);
      const res = await authFetch('/driver/claim/', {
        method: 'POST',
        body: JSON.stringify({
          amount: amtNum,
          phone_number: phoneNumber.trim(),
          operator,
        }),
      });
      // Demande traitée : on ferme et le résultat s'affiche dans « Mes retraits » (écran des gains)
      terminer(res?.payout_id);
    } catch (e: any) {
      if (e?.data?.payout_id) {
        // Retrait créé puis refusé par l'opérateur : le résultat est aussi dans « Mes retraits »
        terminer(e.data.payout_id);
        return;
      }
      setStep('form');
      // Erreur de saisie (solde, numéro…) : on reste sur le formulaire, avec une phrase claire
      setError(messageRetraitClair(e?.data?.error || e?.message, e?.data?.error_code));
    } finally {
      setIsSubmitting(false);
    }
  };

  const amtNum = parseInt(amount.replace(/\s/g, ''), 10) || 0;
  const remaining = Math.max(0, availableBalance - amtNum);
  const selectedOp = OPERATORS.find((o) => o.key === operator) || OPERATORS[0];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={handleClose}
    >
      <SafeAreaView style={styles.modalSafeArea} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.modalKAV}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 10 : 0}
        >
          <View style={styles.modalHeader}>
            {step !== 'success' && step !== 'loading' ? (
              <TouchableOpacity
                onPress={step === 'confirm' ? () => setStep('form') : handleClose}
                style={styles.modalHeaderBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons
                  name={step === 'confirm' ? 'arrow-back' : 'close'}
                  size={20}
                  color={THEME.text}
                />
              </TouchableOpacity>
            ) : (
              <View style={{ width: 40 }} />
            )}

            <Text style={styles.modalHeaderTitle}>
              {step === 'form' && 'Retirer mes gains'}
              {step === 'confirm' && 'Confirmation du transfert'}
              {step === 'loading' && 'Traitement en cours'}
              {step === 'success' && 'Transfert initié'}
            </Text>

            <View style={{ width: 40 }} />
          </View>

          {(step === 'form' || step === 'confirm') && (
            <View style={styles.modalStepper}>
              <View style={[styles.stepBubble, styles.stepBubbleActive]}>
                <Text style={styles.stepBubbleTextActive}>1</Text>
              </View>
              <View style={[styles.stepBar, step === 'confirm' && styles.stepBarActive]} />
              <View style={[styles.stepBubble, step === 'confirm' && styles.stepBubbleActive]}>
                <Text style={step === 'confirm' ? styles.stepBubbleTextActive : styles.stepBubbleText}>2</Text>
              </View>
              <View style={styles.stepBar} />
              <View style={styles.stepBubble}>
                <Text style={styles.stepBubbleText}>3</Text>
              </View>
            </View>
          )}

          <KeyboardAwareScrollView
            ref={modalScrollRef}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            enableOnAndroid={true}
            enableAutomaticScroll={true}
            extraScrollHeight={Platform.OS === 'ios' ? 40 : 140}
            extraHeight={140}
            contentContainerStyle={[styles.modalScrollContent, { paddingBottom: 60 }]}
          >
            {step === 'form' && (
              <>
                <View style={styles.modalAvailableBox}>
                  <Text style={styles.modalAvailableLabel}>Solde disponible à retirer</Text>
                  <Text style={styles.modalAvailableAmount}>{formatAmount(availableBalance)}</Text>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Montant du retrait</Text>
                  <View style={styles.amountInputRow}>
                    <TextInput
                      style={styles.amountInput}
                      value={amount}
                      onChangeText={(val) => setAmount(val.replace(/\D/g, ''))}
                      keyboardType="number-pad"
                      placeholder="0"
                      placeholderTextColor={THEME.textMuted}
                    />
                    <Text style={styles.amountCurrency}>FCFA</Text>
                  </View>

                  <View style={styles.pctRow}>
                    {[0.25, 0.5, 0.75, 1.0].map((pct) => {
                      const val = Math.floor(availableBalance * pct);
                      const isActive = amtNum === val && val > 0;
                      return (
                        <TouchableOpacity
                          key={pct}
                          style={[styles.pctBtn, isActive && styles.pctBtnActive]}
                          onPress={() => setAmount(String(val))}
                          activeOpacity={0.7}
                        >
                          <Text style={[styles.pctBtnText, isActive && styles.pctBtnTextActive]}>
                            {pct === 1.0 ? 'MAX' : `${pct * 100}%`}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {amtNum > 0 && amtNum <= availableBalance && (
                    <Text style={styles.remainingHint}>
                      Solde restant après retrait : <Text style={{ fontWeight: '700', color: THEME.primary }}>{formatAmount(remaining)}</Text>
                    </Text>
                  )}
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Opérateur Mobile Money</Text>
                  <View style={styles.operatorList}>
                    {OPERATORS.map((op) => {
                      const isSelected = operator === op.key;
                      return (
                        <TouchableOpacity
                          key={op.key}
                          style={[
                            styles.operatorItem,
                            isSelected && styles.operatorItemSelected,
                          ]}
                          onPress={() => setOperator(op.key)}
                          activeOpacity={0.8}
                        >
                          <View style={styles.operatorLogoContainer}>
                            <Image
                              source={op.logo}
                              style={styles.operatorLogoImage}
                              resizeMode="contain"
                            />
                          </View>
                          <View style={styles.operatorTextContainer}>
                            <Text style={[styles.operatorTitle, isSelected && styles.operatorTitleSelected]}>
                              {op.label}
                            </Text>
                            <Text style={styles.operatorSubtitle}>{op.subtitle}</Text>
                          </View>
                          <View style={[styles.radioCircle, isSelected && styles.radioCircleSelected]}>
                            {isSelected && <View style={styles.radioDot} />}
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Numéro bénéficiaire</Text>
                  <View style={styles.phoneInputRow}>
                    <Ionicons name="phone-portrait-outline" size={18} color={THEME.textSecondary} style={{ marginRight: 8 }} />
                    <TextInput
                      style={styles.phoneInput}
                      value={phoneNumber}
                      onChangeText={setPhoneNumber}
                      keyboardType="phone-pad"
                      returnKeyType="done"
                      onSubmitEditing={Keyboard.dismiss}
                      onFocus={() => {
                        setTimeout(() => {
                          modalScrollRef.current?.scrollToEnd?.(true);
                        }, 180);
                      }}
                      placeholder="Ex: 97 00 00 00"
                      placeholderTextColor={THEME.textMuted}
                    />
                  </View>
                  <Text style={styles.phoneHint}>
                    Assurez-vous que ce numéro est bien enregistré chez l'opérateur choisi.
                  </Text>
                </View>

                {error ? (
                  <View style={styles.modalErrorBox}>
                    <Ionicons name="alert-circle" size={16} color={THEME.danger} />
                    <Text style={styles.modalErrorText}>{error}</Text>
                  </View>
                ) : null}
              </>
            )}

            {step === 'confirm' && (
              <>
                <View style={styles.confirmHeader}>
                  <Text style={styles.confirmHeaderLabel}>Montant à transférer</Text>
                  <Text style={styles.confirmHeaderAmount}>{formatAmount(amtNum)}</Text>
                </View>

                <View style={styles.confirmSummaryCard}>
                  <View style={styles.confirmRow}>
                    <Text style={styles.confirmRowLabel}>Bénéficiaire</Text>
                    <Text style={styles.confirmRowValue}>{phoneNumber}</Text>
                  </View>
                  <View style={styles.confirmDivider} />
                  <View style={styles.confirmRow}>
                    <Text style={styles.confirmRowLabel}>Opérateur</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Image
                        source={selectedOp.logo}
                        style={{ width: 22, height: 22, resizeMode: 'contain' }}
                      />
                      <Text style={styles.confirmRowValue}>{selectedOp.label}</Text>
                    </View>
                  </View>
                  <View style={styles.confirmDivider} />
                  <View style={styles.confirmRow}>
                    <Text style={styles.confirmRowLabel}>Nouveau solde restant</Text>
                    <Text style={[styles.confirmRowValue, { color: THEME.primary, fontWeight: '700' }]}>{formatAmount(remaining)}</Text>
                  </View>
                </View>

                <View style={styles.securityNotice}>
                  <Ionicons name="shield-checkmark" size={16} color={THEME.primary} />
                  <Text style={styles.securityNoticeText}>
                    Les fonds sont transférés de manière sécurisée vers votre portefeuille Mobile Money.
                  </Text>
                </View>
              </>
            )}

            {step === 'loading' && (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="large" color={THEME.primary} />
                <Text style={styles.loadingTitle}>Traitement en cours</Text>
                <Text style={styles.loadingSub}>
                  Connexion sécurisée à l'opérateur de paiement. Veuillez patienter...
                </Text>
              </View>
            )}

            {step === 'success' && payoutResult && (
              <Animated.View style={{ opacity: fadeAnim }}>
                <View style={styles.successBox}>
                  <View style={styles.successIconBubble}>
                    <Ionicons name="checkmark" size={36} color="#FFFFFF" />
                  </View>
                  <Text style={styles.successTitle}>Transfert demandé !</Text>
                  <Text style={styles.successAmount}>{formatAmount(payoutResult.amount)}</Text>
                  <Text style={styles.successDesc}>
                    Votre demande de versement vers le {payoutResult.phone_number || phoneNumber} a été prise en compte avec succès.
                  </Text>
                </View>

                <View style={styles.confirmSummaryCard}>
                  <View style={styles.confirmRow}>
                    <Text style={styles.confirmRowLabel}>Référence</Text>
                    <Text style={[styles.confirmRowValue, { fontSize: 12 }]}>
                      {payoutResult.payout_reference || payoutResult.payout_id || '—'}
                    </Text>
                  </View>
                  <View style={styles.confirmDivider} />
                  <View style={styles.confirmRow}>
                    <Text style={styles.confirmRowLabel}>Statut</Text>
                    <PayoutBadge status={payoutResult.status || 'pending'} />
                  </View>
                </View>
              </Animated.View>
            )}
          </KeyboardAwareScrollView>

          {/* BARRE D'ACTION FIXÉE EN BAS - JAMAIS MASQUÉE PAR LE CLAVIER */}
          {step !== 'loading' && (
            <View style={styles.modalBottomBar}>
              {step === 'form' && (
                <TouchableOpacity
                  style={[
                    styles.primaryActionBtn,
                    (!amount || amtNum <= 0 || amtNum > availableBalance) && styles.primaryActionBtnDisabled,
                  ]}
                  onPress={handleContinue}
                  disabled={!amount || amtNum <= 0 || amtNum > availableBalance}
                  activeOpacity={0.85}
                >
                  <Text style={styles.primaryActionBtnText}>Continuer</Text>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </TouchableOpacity>
              )}

              {step === 'confirm' && (
                <>
                  <TouchableOpacity
                    style={styles.primaryActionBtn}
                    onPress={handleConfirm}
                    disabled={isSubmitting}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="lock-closed" size={18} color="#FFFFFF" />
                    <Text style={styles.primaryActionBtnText}>Confirmer le transfert</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.secondaryActionBtn}
                    onPress={() => setStep('form')}
                    disabled={isSubmitting}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.secondaryActionBtnText}>Modifier les informations</Text>
                  </TouchableOpacity>
                </>
              )}

              {step === 'success' && (
                <TouchableOpacity
                  style={styles.primaryActionBtn}
                  onPress={() => {
                    handleClose();
                    onSuccess();
                  }}
                  activeOpacity={0.85}
                >
                  <Text style={styles.primaryActionBtnText}>Terminer</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

export default function EarningsScreen() {
  const router = useRouter();
  const { authFetch, user } = useAuth();
  const scrollRef = useRef<any>(null);

  const [history, setHistory] = useState<RideEarning[]>([]);
  const [summary, setSummary] = useState<Summary>({
    gross_amount: 0,
    zemy_commission: 0,
    driver_amount: 0,
    already_paid: 0,
    in_processing: 0,
    available_balance: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | 'available' | 'paid'>('all');
  const [retraitsVersion, setRetraitsVersion] = useState(0);
  const [dernierRetrait, setDernierRetrait] = useState<string | undefined>(undefined);
  const historiqueY = useRef(0);

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadEarnings = useCallback(async (isRefresh = false) => {
    try {
      if (!isRefresh) setError('');
      const res = await authFetch('/driver/earnings/');
      if (isMountedRef.current) {
        setHistory(res?.history || []);
        setSummary(
          res?.summary || {
            gross_amount: 0,
            zemy_commission: 0,
            driver_amount: 0,
            already_paid: 0,
            in_processing: 0,
            available_balance: 0,
          }
        );
      }
    } catch (e: any) {
      if (isMountedRef.current) {
        setError(e?.message || 'Impossible de charger vos gains.');
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [authFetch]);

  useFocusEffect(
    useCallback(() => {
      loadEarnings(false);
    }, [loadEarnings])
  );

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/home');
    }
  };

  const available = summary?.available_balance || 0;

  const todayFormatted = useMemo(() => {
    const now = new Date();
    return now.toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }, []);

  const firstName = useMemo(() => {
    if (!user?.full_name) return 'Conducteur';
    return user.full_name.trim().split(' ')[0];
  }, [user?.full_name]);

  const filteredHistory = useMemo(() => {
    if (activeFilter === 'available') {
      return history.filter(
        (item) => item.payment_status === 'available' || item.payment_status === 'escrow'
      );
    }
    if (activeFilter === 'paid') {
      return history.filter(
        (item) => item.payouts && item.payouts.some((p) => p.status === 'paid')
      );
    }
    return history;
  }, [history, activeFilter]);

  return (
    <SafeAreaView style={styles.safeContainer} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      {/* Header compact moderne */}
      <View style={styles.screenHeader}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.headerBackBtn}
          activeOpacity={0.7}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={20} color={THEME.text} />
        </TouchableOpacity>

        <Text style={styles.screenHeaderTitle}>Mes revenus</Text>

        <TouchableOpacity
          onPress={() => loadEarnings(true)}
          style={styles.headerBackBtn}
          activeOpacity={0.7}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="refresh" size={18} color={THEME.text} />
        </TouchableOpacity>
      </View>

      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* CARTE 3D RÉALISTE FLOTTANTE (Inspirée de la maquette) */}
        <View style={styles.card3DWrapper}>
          <LinearGradient
            colors={['#1D4ED8', '#2563EB', '#38BDF8']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.card3D}
          >
            {/* Lueur supérieure réaliste */}
            <View style={styles.cardSpecularHighlight} />
            <View style={styles.cardAuraGlow1} />
            <View style={styles.cardAuraGlow2} />

            {/* Rangée supérieure de la carte */}
            <View style={styles.cardTopRow}>
              <View>
                <Text style={styles.cardGreeting}>Bonjour {firstName} !</Text>
                <Text style={styles.cardDate}>{todayFormatted}</Text>
              </View>

              <View style={styles.cardCurrencyBadge}>
                <View style={styles.cardCurrencyActivePill}>
                  <Text style={styles.cardCurrencyActiveText}>FCFA</Text>
                </View>
                <Text style={styles.cardCurrencyInactiveText}>Zemy</Text>
              </View>
            </View>

            {/* Solde central en relief */}
            <View style={styles.cardBalanceBlock}>
              <Text style={styles.cardBalanceLabel}>Solde disponible</Text>
              <Text style={styles.cardBalanceAmount} numberOfLines={1} adjustsFontSizeToFit>
                {loading ? '---' : formatAmount(available)}
              </Text>
            </View>

            {/* Boutons d'action glassmorphism intégrés à la carte */}
            <View style={styles.cardActionsRow}>
              <TouchableOpacity
                style={[styles.glassActionBtn, available < RETRAIT_MINIMUM && styles.glassActionBtnDisabled]}
                onPress={() => available >= RETRAIT_MINIMUM && setShowWithdraw(true)}
                disabled={available < RETRAIT_MINIMUM}
                activeOpacity={0.85}
              >
                <View style={styles.glassIconWrap}>
                  <Ionicons name="arrow-up" size={15} color="#FFFFFF" />
                </View>
                <Text style={styles.glassActionBtnText}>Retirer mes gains</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.glassActionBtnSecondary}
                onPress={() => loadEarnings(true)}
                activeOpacity={0.8}
              >
                <View style={styles.glassIconWrapSecondary}>
                  <Ionicons name="sync-outline" size={15} color="#FFFFFF" />
                </View>
                <Text style={styles.glassActionBtnTextSecondary}>Actualiser</Text>
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>

        {/* 3 CARTES BLANCHES SQUIRCLE ÉLÉGANTES (Comme Top up / Link bank / Scan QR) */}
        <View style={styles.squircleCardsRow}>
          {/* Carte 1 : En attente */}
          <View style={styles.squircleCard}>
            <View style={[styles.squircleIconBox, { backgroundColor: '#FEF3C7' }]}>
              <Ionicons name="time" size={22} color="#F59E0B" />
            </View>
            <Text style={[styles.squircleAmount, { color: '#B45309' }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatAmount(summary.in_processing)}
            </Text>
            <Text style={styles.squircleLabel}>En cours</Text>
          </View>

          {/* Carte 2 : Déjà versé */}
          <View style={styles.squircleCard}>
            <View style={[styles.squircleIconBox, { backgroundColor: '#ECFDF5' }]}>
              <Ionicons name="checkmark-done" size={22} color="#10B981" />
            </View>
            <Text style={[styles.squircleAmount, { color: '#047857' }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatAmount(summary.already_paid)}
            </Text>
            <Text style={styles.squircleLabel}>Déjà reçu</Text>
          </View>

          {/* Carte 3 : Total cumulé */}
          <View style={styles.squircleCard}>
            <View style={[styles.squircleIconBox, { backgroundColor: '#EFF6FF' }]}>
              <Ionicons name="stats-chart" size={22} color="#2563EB" />
            </View>
            <Text style={[styles.squircleAmount, { color: '#1D4ED8' }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatAmount(summary.driver_amount)}
            </Text>
            <Text style={styles.squircleLabel}>Total cumulé</Text>
          </View>
        </View>

        {/* Mes retraits (avec l'explication claire d'un retrait échoué) */}
        <View onLayout={(e) => { historiqueY.current = e.nativeEvent.layout.y; }}>
          <HistoriqueRetraits actualisation={retraitsVersion} misEnAvant={dernierRetrait} />
        </View>

        {/* HISTORIQUE DES TRANSACTIONS */}
        <View style={styles.historySection}>
          <View style={styles.historySectionHeader}>
            <View>
              <Text style={styles.historySectionTitle}>Historique des trajets</Text>
              <Text style={styles.historySectionSubtitle}>
                {history.length} trajet{history.length > 1 ? 's' : ''} effectué{history.length > 1 ? 's' : ''}
              </Text>
            </View>

            {/* Filtres Tous / Dispos / Versés */}
            <View style={styles.pillContainer}>
              {(['all', 'available', 'paid'] as const).map((filterKey) => {
                const isActive = activeFilter === filterKey;
                return (
                  <TouchableOpacity
                    key={filterKey}
                    style={[styles.pillItem, isActive && styles.pillItemActive]}
                    onPress={() => setActiveFilter(filterKey)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.pillItemText, isActive && styles.pillItemTextActive]}>
                      {filterKey === 'all' ? 'Tous' : filterKey === 'available' ? 'Dispos' : 'Versés'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {error ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={16} color={THEME.danger} />
              <Text style={styles.errorBannerText}>{error}</Text>
            </View>
          ) : null}

          {loading && history.length === 0 ? (
            <View style={styles.centerLoading}>
              <ActivityIndicator size="large" color={THEME.primary} />
              <Text style={styles.centerLoadingText}>Chargement des revenus...</Text>
            </View>
          ) : filteredHistory.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyCircle}>
                <Ionicons name="receipt-outline" size={32} color={THEME.textMuted} />
              </View>
              <Text style={styles.emptyTitle}>Aucun trajet trouvé</Text>
              <Text style={styles.emptySubtitle}>
                {activeFilter === 'all'
                  ? "Vos gains de covoiturage s'afficheront ici au fur et à mesure de vos trajets terminés."
                  : 'Aucun gain ne correspond au filtre sélectionné pour le moment.'}
              </Text>
            </View>
          ) : (
            filteredHistory.map((item) => <RideEarningCard key={item.ride_id} item={item} />)
          )}
        </View>
      </ScrollView>

      {/* Modal de Retrait Mobile Money */}
      <WithdrawModal
        visible={showWithdraw}
        availableBalance={available}
        onClose={() => {
          setShowWithdraw(false);
          setRetraitsVersion((v) => v + 1);
          loadEarnings(true);
        }}
        onSuccess={(payoutId) => {
          // Après la confirmation : retour sur « Mes revenus », défilement jusqu'à « Mes retraits »
          setShowWithdraw(false);
          setDernierRetrait(payoutId);
          setRetraitsVersion((v) => v + 1);
          loadEarnings(true);
          setTimeout(() => {
            scrollRef.current?.scrollTo?.({ y: Math.max(0, historiqueY.current - 12), animated: true });
          }, 500);
        }}
        authFetch={authFetch}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
    backgroundColor: THEME.background,
  },
  screenHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: THEME.background,
  },
  headerBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  screenHeaderTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: THEME.text,
    letterSpacing: -0.2,
  },
  scrollContent: {
    paddingBottom: 110,
  },

  // ── CARTE 3D RÉALISTE FLOTTANTE ──
  card3DWrapper: {
    marginHorizontal: 16,
    marginTop: 6,
    marginBottom: 16,
    borderRadius: 30,
    // Ombre 3D profonde et réaliste
    shadowColor: '#1D4ED8',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.35,
    shadowRadius: 22,
    elevation: 12,
  },
  card3D: {
    borderRadius: 30,
    padding: 22,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  cardSpecularHighlight: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
  },
  cardAuraGlow1: {
    position: 'absolute',
    top: -60,
    right: -40,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  cardAuraGlow2: {
    position: 'absolute',
    bottom: -60,
    left: -40,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(56, 189, 248, 0.25)',
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  cardGreeting: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  cardDate: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.8)',
    fontWeight: '500',
    marginTop: 2,
    textTransform: 'capitalize',
  },
  cardCurrencyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
    borderRadius: 20,
    padding: 3,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  cardCurrencyActivePill: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 14,
  },
  cardCurrencyActiveText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  cardCurrencyInactiveText: {
    fontSize: 10,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.8)',
    paddingHorizontal: 7,
  },
  cardBalanceBlock: {
    marginBottom: 22,
  },
  cardBalanceLabel: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.85)',
    fontWeight: '600',
    marginBottom: 4,
  },
  cardBalanceAmount: {
    fontSize: 38,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -1,
  },
  cardActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  glassActionBtn: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    borderRadius: 22,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  glassActionBtnDisabled: {
    opacity: 0.5,
  },
  glassIconWrap: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  glassActionBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.1,
  },
  glassActionBtnSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 22,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  glassIconWrapSecondary: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  glassActionBtnTextSecondary: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // ── 3 CARTES BLANCHES SQUIRCLE ──
  squircleCardsRow: {
    flexDirection: 'row',
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 20,
  },
  squircleCard: {
    flex: 1,
    backgroundColor: THEME.surface,
    borderRadius: 22,
    paddingVertical: 16,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: THEME.border,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  squircleIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  squircleAmount: {
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 3,
  },
  squircleLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: THEME.textSecondary,
    textAlign: 'center',
  },

  // ── HISTORIQUE ──
  historySection: {
    marginHorizontal: 16,
  },
  historySectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  historySectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: THEME.text,
    letterSpacing: -0.3,
  },
  historySectionSubtitle: {
    fontSize: 12,
    color: THEME.textSecondary,
    marginTop: 1,
  },
  pillContainer: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 16,
    padding: 3,
    gap: 2,
  },
  pillItem: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 13,
  },
  pillItemActive: {
    backgroundColor: THEME.primary,
  },
  pillItemText: {
    fontSize: 11,
    fontWeight: '600',
    color: THEME.textSecondary,
  },
  pillItemTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  // Transaction Card
  txCard: {
    backgroundColor: THEME.surface,
    borderRadius: 18,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: THEME.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  txHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  txIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: THEME.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  txInfo: {
    flex: 1,
  },
  txRouteRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  txCity: {
    fontSize: 13.5,
    fontWeight: '700',
    color: THEME.text,
    flexShrink: 1,
  },
  txMeta: {
    fontSize: 11,
    color: THEME.textSecondary,
    marginTop: 2,
  },
  txRight: {
    alignItems: 'flex-end',
  },
  txAmount: {
    fontSize: 14,
    fontWeight: '800',
    color: THEME.primary,
    marginBottom: 3,
  },
  expandTag: {
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  availableTag: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  availableTagText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#059669',
  },
  commissionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  commissionLabel: {
    fontSize: 11,
    color: THEME.textMuted,
  },
  commissionValue: {
    fontSize: 11,
    fontWeight: '600',
    color: THEME.textSecondary,
  },
  payoutsContainer: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 8,
  },
  payoutsSectionTitle: {
    fontSize: 10,
    fontWeight: '700',
    color: THEME.textSecondary,
    textTransform: 'uppercase',
  },
  payoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  payoutLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  payoutPhone: {
    fontSize: 11.5,
    color: THEME.textSecondary,
  },
  payoutAmt: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.text,
    marginRight: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 12,
  },
  badgeDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  badgeText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  centerLoading: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 10,
  },
  centerLoadingText: {
    fontSize: 13,
    color: THEME.textSecondary,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
    backgroundColor: THEME.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  emptyCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.text,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 12.5,
    color: THEME.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.dangerLight,
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  errorBannerText: {
    fontSize: 12,
    color: THEME.danger,
    flex: 1,
  },

  // Modal styles
  modalSafeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  modalKAV: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalHeaderBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalHeaderTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: THEME.text,
  },
  modalStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: '#F8FAFC',
  },
  stepBubble: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepBubbleActive: {
    backgroundColor: THEME.primary,
  },
  stepBubbleText: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.textMuted,
  },
  stepBubbleTextActive: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  stepBar: {
    width: 32,
    height: 2,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 4,
  },
  stepBarActive: {
    backgroundColor: THEME.primary,
  },
  modalScrollContent: {
    padding: 20,
    paddingBottom: 24,
  },
  modalBottomBar: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 14 : 20,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 8,
  },
  modalAvailableBox: {
    backgroundColor: THEME.primaryLight,
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    marginBottom: 20,
  },
  modalAvailableLabel: {
    fontSize: 12,
    color: THEME.primaryDark,
    fontWeight: '600',
    marginBottom: 4,
  },
  modalAvailableAmount: {
    fontSize: 26,
    fontWeight: '800',
    color: THEME.primaryDark,
  },
  inputGroup: {
    marginBottom: 18,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.textSecondary,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  amountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: THEME.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 56,
  },
  amountInput: {
    flex: 1,
    fontSize: 22,
    fontWeight: '800',
    color: THEME.text,
  },
  amountCurrency: {
    fontSize: 13,
    fontWeight: '700',
    color: THEME.textMuted,
  },
  pctRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  pctBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  pctBtnActive: {
    backgroundColor: THEME.primaryLight,
    borderWidth: 1,
    borderColor: THEME.primary,
  },
  pctBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: THEME.textSecondary,
  },
  pctBtnTextActive: {
    color: THEME.primary,
  },
  remainingHint: {
    fontSize: 11.5,
    color: THEME.textSecondary,
    marginTop: 6,
  },
  operatorList: {
    gap: 10,
  },
  operatorItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: THEME.border,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  operatorItemSelected: {
    borderColor: THEME.primary,
    backgroundColor: '#F8FAFC',
    shadowColor: THEME.primary,
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  operatorLogoContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  operatorLogoImage: {
    width: 32,
    height: 32,
  },
  operatorTextContainer: {
    flex: 1,
  },
  operatorTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.text,
  },
  operatorTitleSelected: {
    color: THEME.primary,
  },
  operatorSubtitle: {
    fontSize: 11.5,
    color: THEME.textSecondary,
    marginTop: 2,
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioCircleSelected: {
    borderColor: THEME.primary,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: THEME.primary,
  },
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: THEME.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 50,
  },
  phoneInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: THEME.text,
  },
  phoneHint: {
    fontSize: 11,
    color: THEME.textMuted,
    marginTop: 4,
  },
  modalErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.dangerLight,
    borderRadius: 8,
    padding: 10,
    marginBottom: 14,
  },
  modalErrorText: {
    fontSize: 12,
    color: THEME.danger,
    flex: 1,
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: THEME.primary,
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 8,
  },
  primaryActionBtnDisabled: {
    backgroundColor: '#CBD5E1',
  },
  primaryActionBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14.5,
  },
  secondaryActionBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    marginTop: 4,
  },
  secondaryActionBtnText: {
    color: THEME.textSecondary,
    fontWeight: '600',
    fontSize: 13,
  },
  confirmHeader: {
    backgroundColor: THEME.primary,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
  },
  confirmHeaderLabel: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.8)',
    fontWeight: '600',
    marginBottom: 4,
  },
  confirmHeaderAmount: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  confirmSummaryCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 14,
  },
  confirmRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  confirmDivider: {
    height: 1,
    backgroundColor: THEME.border,
    marginHorizontal: 14,
  },
  confirmRowLabel: {
    fontSize: 12,
    color: THEME.textSecondary,
    fontWeight: '500',
  },
  confirmRowValue: {
    fontSize: 12.5,
    fontWeight: '700',
    color: THEME.text,
  },
  opMiniDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  securityNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.primaryLight,
    padding: 12,
    borderRadius: 10,
    marginBottom: 16,
  },
  securityNoticeText: {
    fontSize: 11.5,
    color: THEME.primaryDark,
    flex: 1,
    lineHeight: 16,
  },
  loadingBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 12,
  },
  loadingTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: THEME.text,
  },
  loadingSub: {
    fontSize: 12.5,
    color: THEME.textMuted,
    textAlign: 'center',
    maxWidth: 260,
  },
  successBox: {
    alignItems: 'center',
    paddingVertical: 10,
    marginBottom: 16,
  },
  successIconBubble: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: THEME.success,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: THEME.text,
    marginBottom: 4,
  },
  successAmount: {
    fontSize: 24,
    fontWeight: '800',
    color: THEME.primary,
    marginBottom: 6,
  },
  successDesc: {
    fontSize: 12.5,
    color: THEME.textSecondary,
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 18,
  },
});
