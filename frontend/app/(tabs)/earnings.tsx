/**
 * ==============================================================
 * Fichier :
 * earnings.tsx
 *
 * Description :
 * Portefeuille et gains conducteur Zemy — Interface premium,
 * sobre, responsive. Design bleu, font-icons uniquement.
 *
 * Projet :
 * Zemy
 * ==============================================================
 */

import React, { useState, useCallback, useRef, useEffect } from "react";
import { useFocusEffect, useNavigation } from "expo-router";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Animated,
  StatusBar,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "../../src/context/AuthContext";

// ---------------------------------------------------------------
// Palette & constantes
// ---------------------------------------------------------------

const THEME = {
  primary: '#2563EB',
  primaryDark: '#1D4ED8',
  primaryDeep: '#1E3A8A',
  primaryLight: '#EFF6FF',
  primarySoft: '#DBEAFE',
  primaryBorder: '#BFDBFE',

  success: '#059669',
  successLight: '#ECFDF5',
  successBorder: '#A7F3D0',

  warning: '#D97706',
  warningLight: '#FFFBEB',
  warningBorder: '#FDE68A',

  danger: '#DC2626',
  dangerLight: '#FEF2F2',
  dangerBorder: '#FECACA',

  background: '#F5F7FB',
  surface: '#FFFFFF',
  surfaceAlt: '#FAFBFD',

  text: '#0B1324',
  textSecondary: '#475569',
  textMuted: '#94A3B8',
  textFaint: '#CBD5E1',

  border: '#E7ECF3',
  borderStrong: '#D8E0EA',
};

const OPERATORS = [
  { key: "mtn", label: "MTN Mobile Money", short: "MTN", color: "#F59E0B" },
  { key: "moov", label: "Moov Money", short: "Moov", color: "#0284C7" },
  { key: "celtiis", label: "Celtiis Cash", short: "Celtiis", color: "#7C3AED" },
];

// ---------------------------------------------------------------
// Types
// ---------------------------------------------------------------

interface PayoutItem {
  payout_id: string;
  reference: string | null;
  amount: number;
  status: "pending" | "processing" | "paid" | "failed" | "cancelled";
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

// ---------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------

function formatAmount(amount?: number | null): string {
  if (amount === undefined || amount === null || isNaN(amount)) return "0 FCFA";
  return Math.round(amount).toLocaleString("fr-FR") + " FCFA";
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return dateStr;
  }
}

function getPayoutStatusConfig(status?: string) {
  switch (status) {
    case "paid":
      return { label: "Versé", color: "#059669", bg: "#ECFDF5" };
    case "processing":
      return { label: "En traitement", color: "#2563EB", bg: "#EFF6FF" };
    case "pending":
      return { label: "En attente", color: "#D97706", bg: "#FFFBEB" };
    case "failed":
      return { label: "Échoué", color: "#DC2626", bg: "#FEF2F2" };
    case "cancelled":
      return { label: "Annulé", color: "#64748B", bg: "#F1F5F9" };
    default:
      return { label: status || "Inconnu", color: "#64748B", bg: "#F1F5F9" };
  }
}

// ---------------------------------------------------------------
// Sous-composants
// ---------------------------------------------------------------

const PayoutBadge = ({ status }: { status: string }) => {
  const cfg = getPayoutStatusConfig(status);
  return (
    <View style={[styles.badge, { backgroundColor: cfg.bg }]}>
      <View style={[styles.badgeDot, { backgroundColor: cfg.color }]} />
      <Text style={[styles.badgeText, { color: cfg.color }]}>{cfg.label}</Text>
    </View>
  );
};

const StepIndicator = ({ current }: { current: 1 | 2 | 3 }) => (
  <View style={styles.stepIndicatorWrap}>
    {[1, 2, 3].map((n, i) => {
      const isActive = current >= n;
      const isDone = current > n;
      return (
        <React.Fragment key={n}>
          <View style={[styles.stepDot, isActive && styles.stepDotActive]}>
            {isDone ? (
              <Ionicons name="checkmark" size={12} color="#FFFFFF" />
            ) : (
              <Text style={[styles.stepDotText, isActive && styles.stepDotTextActive]}>
                {n}
              </Text>
            )}
          </View>
          {i < 2 && (
            <View style={[styles.stepLine, current > n && styles.stepLineActive]} />
          )}
        </React.Fragment>
      );
    })}
  </View>
);

const RideEarningCard = ({ item }: { item: RideEarning }) => {
  const [expanded, setExpanded] = useState(false);
  const hasPayouts = Array.isArray(item.payouts) && item.payouts.length > 0;

  const depCity = (item.departure_location || "Départ").split(",")[0].trim();
  const arrCity = (item.arrival_location || "Arrivée").split(",")[0].trim();

  return (
    <View style={styles.rideCard}>
      <TouchableOpacity
        style={styles.rideCardHeader}
        onPress={() => hasPayouts && setExpanded(!expanded)}
        activeOpacity={hasPayouts ? 0.7 : 1}
      >
        <View style={styles.rideRoute}>
          <View style={styles.routeIconBox}>
            <Ionicons name="car-sport-outline" size={16} color={THEME.primary} />
          </View>
          <View style={styles.routeTextBox}>
            <View style={styles.routeCitiesRow}>
              <Text style={styles.routeCity} numberOfLines={1}>{depCity}</Text>
              <Ionicons name="arrow-forward" size={11} color={THEME.textMuted} style={{ marginHorizontal: 5 }} />
              <Text style={styles.routeCity} numberOfLines={1}>{arrCity}</Text>
            </View>
            <Text style={styles.rideMetaText}>
              {formatDate(item.departure_date)} · {item.bookings_count} passager{item.bookings_count > 1 ? "s" : ""}
            </Text>
          </View>
        </View>

        <View style={styles.rideRight}>
          <Text style={styles.rideAmount}>+{formatAmount(item.driver_amount)}</Text>
          {hasPayouts && (
            <Ionicons
              name={expanded ? "chevron-up" : "chevron-down"}
              size={14}
              color={THEME.textMuted}
              style={{ marginLeft: 4 }}
            />
          )}
        </View>
      </TouchableOpacity>

      <View style={styles.commissionRow}>
        <Text style={styles.commissionLabel}>Commission Zemy</Text>
        <Text style={styles.commissionValue}>− {formatAmount(item.zemy_commission)}</Text>
      </View>

      {expanded && hasPayouts && (
        <View style={styles.payoutsContainer}>
          <Text style={styles.payoutsSectionTitle}>Versements liés</Text>
          {item.payouts.map((p: PayoutItem) => (
            <View key={p.payout_id} style={styles.payoutRow}>
              <View style={styles.payoutLeft}>
                <Ionicons name="phone-portrait-outline" size={13} color={THEME.textMuted} />
                <Text style={styles.payoutPhone} numberOfLines={1}>
                  {p.phone_number || "Numéro indisponible"}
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
};

// ---------------------------------------------------------------
// Écran principal
// ---------------------------------------------------------------

export default function EarningsScreen() {
  const { authFetch } = useAuth();
  const navigation = useNavigation();
  const scrollRef = useRef<any>(null);

  const [history, setHistory] = useState<RideEarning[]>([]);
  const [summary, setSummary] = useState<Summary>({
    gross_amount: 0, zemy_commission: 0, driver_amount: 0,
    already_paid: 0, in_processing: 0, available_balance: 0,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // Modal states
  const [showModal, setShowModal] = useState(false);
  const [withdrawStep, setWithdrawStep] = useState<"form" | "confirm" | "loading" | "success">("form");
  const [amount, setAmount] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [operator, setOperator] = useState<"mtn" | "moov" | "celtiis">("mtn");
  const [modalError, setModalError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [payoutResult, setPayoutResult] = useState<any>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  // ---------------------------------------------------------------
  // API Fetch
  // ---------------------------------------------------------------
  const fetchEarnings = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true); else setLoading(true);
    try {
      setError("");
      const data = await authFetch("/driver/earnings/");
      setHistory(data.history || []);
      setSummary(data.summary || {
        gross_amount: 0, zemy_commission: 0, driver_amount: 0,
        already_paid: 0, in_processing: 0, available_balance: 0,
      });
    } catch (e: any) {
      setError(e?.message || "Impossible de charger vos gains.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [authFetch]);

  useEffect(() => {
    const unsubscribe = navigation.addListener("tabPress" as any, () => {
      scrollRef.current?.scrollTo?.({ y: 0, animated: true });
    });
    return unsubscribe;
  }, [navigation]);

  useFocusEffect(
    useCallback(() => {
      scrollRef.current?.scrollTo?.({ y: 0, animated: false });
      fetchEarnings();
    }, [fetchEarnings])
  );

  // ---------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------
  const handleOpenWithdraw = () => {
    setModalError("");
    setAmount("");
    setPhoneNumber("");
    setOperator("mtn");
    setWithdrawStep("form");
    setPayoutResult(null);
    setIsSubmitting(false);
    fadeAnim.setValue(0);
    setShowModal(true);
  };

  const handleCloseModal = () => {
    if (isSubmitting) return;
    setShowModal(false);
  };

  const handleContinueWithdraw = () => {
    setModalError("");
    const amtNum = parseInt(amount.replace(/\s/g, ""), 10);
    if (!amount || isNaN(amtNum) || amtNum <= 0) {
      setModalError("Veuillez entrer un montant valide supérieur à 0.");
      return;
    }
    if (amtNum > summary.available_balance) {
      setModalError(`Le montant dépasse votre solde disponible (${formatAmount(summary.available_balance)}).`);
      return;
    }
    const cleanPhone = phoneNumber.trim().replace(/\s/g, "");
    if (!cleanPhone || cleanPhone.length < 8) {
      setModalError("Veuillez entrer un numéro Mobile Money valide.");
      return;
    }
    setWithdrawStep("confirm");
  };

  const handleConfirmWithdraw = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setWithdrawStep("loading");
    setModalError("");
    try {
      const amtNum = parseInt(amount.replace(/\s/g, ""), 10);
      const res = await authFetch("/driver/claim/", {
        method: "POST",
        body: JSON.stringify({
          amount: amtNum,
          phone_number: phoneNumber.trim(),
          operator,
        }),
      });
      setPayoutResult(res);
      setWithdrawStep("success");
      Animated.timing(fadeAnim, { toValue: 1, duration: 350, useNativeDriver: true }).start();
    } catch (e: any) {
      setWithdrawStep("form");
      setModalError(e.message || "Une erreur est survenue lors de la demande.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSuccessDone = () => {
    setShowModal(false);
    fetchEarnings(true);
  };

  const available = summary.available_balance || 0;
  const amtNum = parseInt(amount.replace(/\s/g, ""), 10) || 0;
  const remaining = Math.max(0, available - amtNum);
  const selectedOp = OPERATORS.find((o) => o.key === operator) || OPERATORS[0];
  const stepIndex = withdrawStep === "form" ? 1 : withdrawStep === "confirm" ? 2 : 3;

  // ---------------------------------------------------------------
  // Loading state
  // ---------------------------------------------------------------
  if (loading && history.length === 0) {
    return (
      <View style={styles.loadingCenter}>
        <ActivityIndicator size="large" color={THEME.primary} />
        <Text style={styles.loadingCenterText}>Chargement de vos gains…</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar barStyle="dark-content" />

      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* ── Hero Card ── */}
        <LinearGradient
          colors={[THEME.primary, THEME.primaryDark, THEME.primaryDeep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          <View style={styles.heroDecorBig} />
          <View style={styles.heroDecorSmall} />

          <View style={styles.heroHeaderRow}>
            <View style={styles.heroLabelBox}>
              <Ionicons name="wallet-outline" size={15} color="rgba(255,255,255,0.85)" />
              <Text style={styles.heroLabel}>SOLDE RETIRABLE</Text>
            </View>
            <View style={styles.heroBadge}>
              <View style={styles.heroBadgeDot} />
              <Text style={styles.heroBadgeText}>Disponible</Text>
            </View>
          </View>

          <Text style={styles.heroAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {formatAmount(available)}
          </Text>

          <Text style={styles.heroSubtext}>
            Transférable immédiatement vers votre Mobile Money.
          </Text>

          <TouchableOpacity
            style={[styles.heroActionBtn, available <= 0 && styles.heroActionBtnDisabled]}
            onPress={() => available > 0 && handleOpenWithdraw()}
            activeOpacity={available > 0 ? 0.9 : 1}
            disabled={available <= 0}
          >
            <Ionicons name="arrow-up-circle-outline" size={18} color={available > 0 ? THEME.primary : THEME.textMuted} />
            <Text style={[styles.heroActionBtnText, available <= 0 && { color: THEME.textMuted }]}>
              {available > 0 ? "Retirer mes gains" : "Aucun gain à retirer"}
            </Text>
          </TouchableOpacity>
        </LinearGradient>

        {/* ── Statistiques unifiées ── */}
        <View style={styles.statsCard}>
          <View style={styles.statColumn}>
            <View style={[styles.statIcon, { backgroundColor: THEME.warningLight }]}>
              <Ionicons name="time-outline" size={15} color={THEME.warning} />
            </View>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatAmount(summary.in_processing)}
            </Text>
            <Text style={styles.statLabel}>En traitement</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statColumn}>
            <View style={[styles.statIcon, { backgroundColor: THEME.successLight }]}>
              <Ionicons name="checkmark-done-outline" size={15} color={THEME.success} />
            </View>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatAmount(summary.already_paid)}
            </Text>
            <Text style={styles.statLabel}>Déjà reçu</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statColumn}>
            <View style={[styles.statIcon, { backgroundColor: THEME.primaryLight }]}>
              <Ionicons name="trending-up-outline" size={15} color={THEME.primary} />
            </View>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatAmount(summary.driver_amount)}
            </Text>
            <Text style={styles.statLabel}>Total cumulé</Text>
          </View>
        </View>

        {/* ── Erreur ── */}
        {error ? (
          <View style={styles.mainErrorBox}>
            <Ionicons name="alert-circle" size={16} color={THEME.danger} />
            <Text style={styles.mainErrorText}>{error}</Text>
          </View>
        ) : null}

        {/* ── Historique ── */}
        <View style={styles.historySection}>
          <View style={styles.historySectionHeader}>
            <Text style={styles.historyTitle}>Historique</Text>
            {history.length > 0 && (
              <TouchableOpacity onPress={() => fetchEarnings(true)} activeOpacity={0.7} style={styles.refreshBtn}>
                <Ionicons name="refresh" size={16} color={THEME.textMuted} />
              </TouchableOpacity>
            )}
          </View>

          {history.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="receipt-outline" size={28} color={THEME.textMuted} />
              </View>
              <Text style={styles.emptyTitle}>Aucun gain pour l'instant</Text>
              <Text style={styles.emptySubtitle}>
                Vos revenus apparaîtront ici dès que vos trajets seront effectués.
              </Text>
            </View>
          ) : (
            history.map((item: RideEarning) => <RideEarningCard key={item.ride_id} item={item} />)
          )}
        </View>
      </ScrollView>

      {/* ── Modal de Retrait ── */}
      <Modal
        visible={showModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={handleCloseModal}
      >
        <KeyboardAvoidingView
          style={styles.modalContainer}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {/* Header */}
          <View style={styles.modalHeader}>
            {withdrawStep !== "success" && withdrawStep !== "loading" ? (
              <TouchableOpacity
                onPress={withdrawStep === "confirm" ? () => setWithdrawStep("form") : handleCloseModal}
                style={styles.modalCloseBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name={withdrawStep === "confirm" ? "arrow-back" : "close"} size={20} color={THEME.text} />
              </TouchableOpacity>
            ) : (
              <View style={{ width: 36 }} />
            )}
            <Text style={styles.modalTitle}>
              {withdrawStep === "form" && "Retrait de gains"}
              {withdrawStep === "confirm" && "Confirmation"}
              {withdrawStep === "loading" && "Traitement"}
              {withdrawStep === "success" && "Terminé"}
            </Text>
            <View style={{ width: 36 }} />
          </View>

          {(withdrawStep === "form" || withdrawStep === "confirm") && (
            <StepIndicator current={stepIndex as 1 | 2 | 3} />
          )}

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.modalContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* ── ÉTAPE 1 : Formulaire ── */}
            {withdrawStep === "form" && (
              <>
                <View style={styles.balanceHeroCard}>
                  <View style={styles.balanceHeroDecor} />
                  <Text style={styles.balanceHeroLabel}>Solde disponible</Text>
                  <Text style={styles.balanceHeroAmount}>{formatAmount(available)}</Text>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Montant à retirer</Text>
                  <View style={styles.amountInputWrapper}>
                    <TextInput
                      style={styles.amountInput}
                      value={amount}
                      onChangeText={(val) => setAmount(val.replace(/\D/g, ""))}
                      keyboardType="number-pad"
                      placeholder="0"
                      placeholderTextColor={THEME.textFaint}
                    />
                    <Text style={styles.amountCurrency}>FCFA</Text>
                  </View>

                  <View style={styles.percentRow}>
                    {[0.25, 0.5, 0.75, 1.0].map((pct) => {
                      const val = Math.floor(available * pct);
                      const isActive = amtNum === val && val > 0;
                      return (
                        <TouchableOpacity
                          key={pct}
                          style={[styles.percentBtn, isActive && styles.percentBtnActive]}
                          onPress={() => setAmount(String(val))}
                          activeOpacity={0.7}
                        >
                          <Text style={[styles.percentBtnText, isActive && styles.percentBtnTextActive]}>
                            {pct === 1.0 ? "MAX" : `${pct * 100}%`}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {amtNum > 0 && amtNum <= available && (
                    <View style={styles.remainingRow}>
                      <Ionicons name="information-circle-outline" size={14} color={THEME.primary} />
                      <Text style={styles.remainingText}>
                        Solde restant : <Text style={{ fontWeight: "700", color: THEME.text }}>{formatAmount(remaining)}</Text>
                      </Text>
                    </View>
                  )}
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Opérateur de versement</Text>
                  <View style={styles.operatorSelector}>
                    {OPERATORS.map((op) => {
                      const isSelected = operator === op.key;
                      return (
                        <TouchableOpacity
                          key={op.key}
                          style={[styles.operatorCard, isSelected && styles.operatorCardActive]}
                          onPress={() => setOperator(op.key as any)}
                          activeOpacity={0.8}
                        >
                          <View style={[styles.operatorLogo, { backgroundColor: op.color + "18" }]}>
                            <Text style={[styles.operatorLogoText, { color: op.color }]}>
                              {op.short.charAt(0)}
                            </Text>
                          </View>
                          <Text style={styles.operatorCardText} numberOfLines={1}>{op.label}</Text>
                          <View style={[styles.radioOuter, isSelected && { borderColor: op.color }]}>
                            {isSelected && <View style={[styles.radioInner, { backgroundColor: op.color }]} />}
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Numéro Mobile Money</Text>
                  <View style={styles.standardInputBox}>
                    <Ionicons name="call-outline" size={18} color={THEME.textMuted} style={{ marginRight: 10 }} />
                    <TextInput
                      style={styles.standardInput}
                      value={phoneNumber}
                      onChangeText={setPhoneNumber}
                      keyboardType="phone-pad"
                      placeholder="97 00 00 00"
                      placeholderTextColor={THEME.textFaint}
                      autoCapitalize="none"
                    />
                  </View>
                  <Text style={styles.fieldHint}>
                    Ce numéro doit être enregistré chez l'opérateur sélectionné.
                  </Text>
                </View>

                {modalError ? (
                  <View style={styles.errorBanner}>
                    <Ionicons name="alert-circle" size={16} color={THEME.danger} />
                    <Text style={styles.errorBannerText}>{modalError}</Text>
                  </View>
                ) : null}

                <TouchableOpacity
                  style={[
                    styles.primaryBtn,
                    (!amount || amtNum <= 0 || amtNum > available) && styles.primaryBtnDisabled,
                  ]}
                  onPress={handleContinueWithdraw}
                  disabled={!amount || amtNum <= 0 || amtNum > available}
                  activeOpacity={0.85}
                >
                  <Text style={styles.primaryBtnText}>Continuer</Text>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </TouchableOpacity>
              </>
            )}

            {/* ── ÉTAPE 2 : Confirmation ── */}
            {withdrawStep === "confirm" && (
              <>
                <View style={styles.confirmHeroCard}>
                  <View style={styles.confirmHeroDecor} />
                  <Text style={styles.confirmHeroLabel}>Montant du retrait</Text>
                  <Text style={styles.confirmHeroAmount}>{formatAmount(amtNum)}</Text>
                </View>

                <View style={styles.summaryCard}>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Bénéficiaire</Text>
                    <Text style={styles.summaryValue}>{phoneNumber}</Text>
                  </View>
                  <View style={styles.summaryDivider} />
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Opérateur</Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <View style={[styles.dot, { backgroundColor: selectedOp.color }]} />
                      <Text style={styles.summaryValue}>{selectedOp.label}</Text>
                    </View>
                  </View>
                  <View style={styles.summaryDivider} />
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Solde après retrait</Text>
                    <Text style={styles.summaryValue}>{formatAmount(remaining)}</Text>
                  </View>
                </View>

                <View style={styles.warningBox}>
                  <Ionicons name="shield-checkmark-outline" size={16} color={THEME.warning} />
                  <Text style={styles.warningBoxText}>
                    Vérifiez les informations ci-dessus avant de valider votre demande.
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={handleConfirmWithdraw}
                  disabled={isSubmitting}
                  activeOpacity={0.85}
                >
                  <Ionicons name="lock-closed-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Confirmer le retrait</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={() => setWithdrawStep("form")}
                  disabled={isSubmitting}
                  activeOpacity={0.7}
                >
                  <Text style={styles.secondaryBtnText}>Modifier</Text>
                </TouchableOpacity>
              </>
            )}

            {/* ── ÉTAPE 3 : Loading ── */}
            {withdrawStep === "loading" && (
              <View style={styles.loadingStepBox}>
                <View style={styles.loadingSpinnerWrap}>
                  <ActivityIndicator size="large" color={THEME.primary} />
                </View>
                <Text style={styles.loadingStepTitle}>Traitement en cours</Text>
                <Text style={styles.loadingStepSub}>
                  Communication sécurisée avec le serveur de paiement. Veuillez patienter.
                </Text>
              </View>
            )}

            {/* ── ÉTAPE 4 : Succès ── */}
            {withdrawStep === "success" && payoutResult && (
              <Animated.View style={{ opacity: fadeAnim }}>
                <View style={styles.successHeader}>
                  <View style={styles.successIconWrap}>
                    <Ionicons name="checkmark" size={32} color="#FFFFFF" />
                  </View>
                  <Text style={styles.successTitle}>Demande enregistrée</Text>
                  <Text style={styles.successAmount}>{formatAmount(payoutResult.amount)}</Text>
                  <Text style={styles.successSub}>
                    Votre demande de retrait vers {payoutResult.phone_number || phoneNumber} a bien été transmise.
                  </Text>
                </View>

                <View style={styles.summaryCard}>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Référence</Text>
                    <Text style={[styles.summaryValue, { fontFamily: Platform.OS === "ios" ? "Courier" : "monospace", fontSize: 12 }]}>
                      {payoutResult.payout_reference || payoutResult.payout_id || "—"}
                    </Text>
                  </View>
                  <View style={styles.summaryDivider} />
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Mode</Text>
                    <Text style={styles.summaryValue}>
                      {payoutResult.payment_mode === "automatic" ? "Instantané" : "Manuel sécurisé"}
                    </Text>
                  </View>
                  <View style={styles.summaryDivider} />
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Statut</Text>
                    <PayoutBadge status={payoutResult.status || "pending"} />
                  </View>
                </View>

                <View style={styles.noticeBox}>
                  <Ionicons name="time-outline" size={16} color={THEME.primary} />
                  <Text style={styles.noticeText}>
                    {payoutResult.payment_mode === "automatic"
                      ? "Le virement est traité par l'opérateur. Vous recevrez une confirmation par SMS."
                      : "Votre demande est en cours de validation par l'équipe Zemy. Les fonds seront transférés sous peu."}
                  </Text>
                </View>

                <TouchableOpacity style={styles.primaryBtn} onPress={handleSuccessDone} activeOpacity={0.85}>
                  <Text style={styles.primaryBtnText}>Terminer</Text>
                </TouchableOpacity>
              </Animated.View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------
// Styles
// ---------------------------------------------------------------

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: THEME.background },
  loadingCenter: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: THEME.background },
  loadingCenterText: { fontSize: 14, color: THEME.textSecondary, fontWeight: "500" },

  scrollContent: { paddingBottom: 110 },

  // Hero card
  heroCard: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 14,
    borderRadius: 22,
    padding: 22,
    overflow: "hidden",
    shadowColor: THEME.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 20,
    elevation: 8,
  },
  heroDecorBig: {
    position: "absolute", top: -60, right: -60,
    width: 180, height: 180, borderRadius: 90,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  heroDecorSmall: {
    position: "absolute", bottom: -40, left: -40,
    width: 130, height: 130, borderRadius: 65,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  heroHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  heroLabelBox: { flexDirection: "row", alignItems: "center", gap: 6 },
  heroLabel: { fontSize: 11, fontWeight: "800", color: "rgba(255,255,255,0.9)", letterSpacing: 1 },
  heroBadge: {
    flexDirection: "row", alignItems: "center", gap: 5,
    backgroundColor: "rgba(255,255,255,0.15)",
    paddingHorizontal: 9, paddingVertical: 4, borderRadius: 20,
  },
  heroBadgeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#4ADE80" },
  heroBadgeText: { fontSize: 10, fontWeight: "700", color: "#FFFFFF", letterSpacing: 0.3 },
  heroAmount: { fontSize: 36, fontWeight: "800", color: "#FFFFFF", letterSpacing: -0.8, marginBottom: 6 },
  heroSubtext: { fontSize: 12.5, color: "rgba(255,255,255,0.75)", fontWeight: "500", marginBottom: 18, lineHeight: 17 },
  heroActionBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: "#FFFFFF", borderRadius: 14, paddingVertical: 14,
  },
  heroActionBtnDisabled: { backgroundColor: "rgba(255,255,255,0.25)" },
  heroActionBtnText: { fontSize: 14.5, fontWeight: "700", color: THEME.primary, letterSpacing: 0.1 },

  // Stats unified card
  statsCard: {
    flexDirection: "row", alignItems: "stretch",
    marginHorizontal: 16, marginBottom: 20,
    backgroundColor: THEME.surface, borderRadius: 18,
    borderWidth: 1, borderColor: THEME.border,
    paddingVertical: 16, paddingHorizontal: 6,
    shadowColor: "#0B1324", shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04, shadowRadius: 8, elevation: 1,
  },
  statColumn: { flex: 1, alignItems: "center", paddingHorizontal: 4 },
  statDivider: { width: 1, backgroundColor: THEME.border, marginVertical: 4 },
  statIcon: {
    width: 32, height: 32, borderRadius: 10,
    justifyContent: "center", alignItems: "center", marginBottom: 8,
  },
  statValue: { fontSize: 13, fontWeight: "800", color: THEME.text, textAlign: "center" },
  statLabel: { fontSize: 10.5, fontWeight: "600", color: THEME.textMuted, textAlign: "center", marginTop: 3 },

  // Refresh
  refreshBtn: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: THEME.surface, borderWidth: 1, borderColor: THEME.border,
    justifyContent: "center", alignItems: "center",
  },

  // History
  historySection: { marginHorizontal: 16 },
  historySectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  historyTitle: { fontSize: 16, fontWeight: "700", color: THEME.text, letterSpacing: -0.2 },

  rideCard: {
    backgroundColor: THEME.surface, borderRadius: 16, marginBottom: 10,
    borderWidth: 1, borderColor: THEME.border, overflow: "hidden",
    shadowColor: "#0B1324", shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03, shadowRadius: 6, elevation: 1,
  },
  rideCardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 14 },
  rideRoute: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1, marginRight: 10 },
  routeIconBox: {
    width: 38, height: 38, borderRadius: 12,
    backgroundColor: THEME.primaryLight, justifyContent: "center", alignItems: "center",
  },
  routeTextBox: { flex: 1 },
  routeCitiesRow: { flexDirection: "row", alignItems: "center" },
  routeCity: { fontSize: 14, fontWeight: "700", color: THEME.text, flexShrink: 1, letterSpacing: -0.1 },
  rideMetaText: { fontSize: 11, color: THEME.textMuted, marginTop: 3, fontWeight: "500" },
  rideRight: { flexDirection: "row", alignItems: "center" },
  rideAmount: { fontSize: 14.5, fontWeight: "800", color: THEME.primary, letterSpacing: -0.1 },

  commissionRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 14, paddingBottom: 12, paddingTop: 2,
  },
  commissionLabel: { fontSize: 11, color: THEME.textMuted, fontWeight: "500" },
  commissionValue: { fontSize: 11, fontWeight: "600", color: THEME.textSecondary },

  payoutsContainer: {
    borderTopWidth: 1, borderTopColor: THEME.border,
    backgroundColor: THEME.surfaceAlt, padding: 14, gap: 10,
  },
  payoutsSectionTitle: {
    fontSize: 10.5, fontWeight: "700", color: THEME.textSecondary,
    textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 2,
  },
  payoutRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  payoutLeft: { flexDirection: "row", alignItems: "center", gap: 7, flex: 1 },
  payoutPhone: { fontSize: 12, color: THEME.textSecondary, fontWeight: "500" },
  payoutAmt: { fontSize: 12, fontWeight: "700", color: THEME.text, minWidth: 70, textAlign: "right" },

  badge: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  badgeDot: { width: 5, height: 5, borderRadius: 3 },
  badgeText: { fontSize: 10, fontWeight: "700" },

  emptyCard: {
    alignItems: "center", padding: 32, borderRadius: 18,
    borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.surface,
  },
  emptyIconCircle: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: THEME.background,
    justifyContent: "center", alignItems: "center", marginBottom: 14,
  },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: THEME.text, marginBottom: 6 },
  emptySubtitle: { fontSize: 12.5, color: THEME.textMuted, textAlign: "center", lineHeight: 18, maxWidth: 260 },

  mainErrorBox: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: THEME.dangerLight, borderWidth: 1, borderColor: THEME.dangerBorder,
    borderRadius: 12, padding: 12, marginHorizontal: 16, marginBottom: 14,
  },
  mainErrorText: { fontSize: 12.5, color: THEME.danger, flex: 1, fontWeight: "500" },

  // ── Modal ──
  modalContainer: { flex: 1, backgroundColor: THEME.background },
  modalHeader: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingTop: Platform.OS === "ios" ? 16 : 14, paddingBottom: 14,
    backgroundColor: THEME.surface, borderBottomWidth: 1, borderBottomColor: THEME.border,
  },
  modalCloseBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: THEME.background, justifyContent: "center", alignItems: "center",
  },
  modalTitle: { fontSize: 16, fontWeight: "700", color: THEME.text, letterSpacing: -0.2 },

  stepIndicatorWrap: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    paddingVertical: 16, backgroundColor: THEME.surface,
    borderBottomWidth: 1, borderBottomColor: THEME.border, gap: 0,
  },
  stepDot: {
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: THEME.background, borderWidth: 1.5, borderColor: THEME.borderStrong,
    alignItems: "center", justifyContent: "center",
  },
  stepDotActive: { backgroundColor: THEME.primary, borderColor: THEME.primary },
  stepDotText: { fontSize: 11, fontWeight: "700", color: THEME.textMuted },
  stepDotTextActive: { color: "#FFFFFF" },
  stepLine: { width: 36, height: 2, backgroundColor: THEME.border, marginHorizontal: 4 },
  stepLineActive: { backgroundColor: THEME.primary },

  modalContent: { padding: 20, paddingBottom: 40 },

  balanceHeroCard: {
    backgroundColor: THEME.primaryLight,
    borderWidth: 1, borderColor: THEME.primaryBorder,
    borderRadius: 16, padding: 20, alignItems: "center",
    marginBottom: 24, overflow: "hidden",
  },
  balanceHeroDecor: {
    position: "absolute", top: -30, right: -30,
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: "rgba(37,99,235,0.06)",
  },
  balanceHeroLabel: { fontSize: 12, color: THEME.textSecondary, fontWeight: "600", marginBottom: 6 },
  balanceHeroAmount: { fontSize: 26, fontWeight: "800", color: THEME.primaryDark, letterSpacing: -0.4 },

  fieldGroup: { marginBottom: 22 },
  fieldLabel: {
    fontSize: 12, fontWeight: "700", color: THEME.textSecondary,
    marginBottom: 10, textTransform: "uppercase", letterSpacing: 0.6,
  },
  fieldHint: { fontSize: 11, color: THEME.textMuted, marginTop: 6, paddingHorizontal: 2, lineHeight: 15 },

  amountInputWrapper: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: THEME.surface, borderWidth: 1.5, borderColor: THEME.border,
    borderRadius: 14, height: 62, paddingHorizontal: 16,
  },
  amountInput: { flex: 1, fontSize: 26, fontWeight: "800", color: THEME.text, height: "100%", letterSpacing: -0.4 },
  amountCurrency: { fontSize: 13, fontWeight: "700", color: THEME.textMuted, marginLeft: 8 },

  percentRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  percentBtn: {
    flex: 1, backgroundColor: THEME.background,
    paddingVertical: 10, borderRadius: 10, alignItems: "center",
    borderWidth: 1, borderColor: THEME.border,
  },
  percentBtnActive: { backgroundColor: THEME.primaryLight, borderColor: THEME.primary },
  percentBtnText: { fontSize: 12, fontWeight: "700", color: THEME.textSecondary },
  percentBtnTextActive: { color: THEME.primary },

  remainingRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12, paddingHorizontal: 2 },
  remainingText: { fontSize: 12, color: THEME.textSecondary, fontWeight: "500" },

  operatorSelector: { gap: 8 },
  operatorCard: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: THEME.surface, borderWidth: 1.5, borderColor: THEME.border,
    borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14,
  },
  operatorCardActive: { borderColor: THEME.primary, backgroundColor: THEME.primaryLight },
  operatorLogo: {
    width: 34, height: 34, borderRadius: 10,
    justifyContent: "center", alignItems: "center",
  },
  operatorLogoText: { fontSize: 14, fontWeight: "800" },
  operatorCardText: { flex: 1, fontSize: 13.5, fontWeight: "600", color: THEME.text },
  radioOuter: {
    width: 18, height: 18, borderRadius: 9,
    borderWidth: 1.5, borderColor: THEME.borderStrong,
    alignItems: "center", justifyContent: "center",
  },
  radioInner: { width: 9, height: 9, borderRadius: 5 },

  standardInputBox: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: THEME.surface, borderWidth: 1.5, borderColor: THEME.border,
    borderRadius: 14, height: 54, paddingHorizontal: 14,
  },
  standardInput: { flex: 1, fontSize: 15, fontWeight: "600", color: THEME.text, height: "100%" },

  errorBanner: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: THEME.dangerLight, borderWidth: 1, borderColor: THEME.dangerBorder,
    borderRadius: 12, padding: 12, marginBottom: 16,
  },
  errorBannerText: { fontSize: 12, color: THEME.danger, flex: 1, fontWeight: "500" },

  primaryBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: THEME.primary, borderRadius: 14, paddingVertical: 16, marginTop: 6,
    shadowColor: THEME.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24, shadowRadius: 10, elevation: 4,
  },
  primaryBtnDisabled: { backgroundColor: "#CBD5E1", shadowOpacity: 0, elevation: 0 },
  primaryBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15, letterSpacing: 0.1 },
  secondaryBtn: { alignItems: "center", justifyContent: "center", paddingVertical: 14, marginTop: 4 },
  secondaryBtnText: { color: THEME.textSecondary, fontWeight: "600", fontSize: 13.5 },

  confirmHeroCard: {
    backgroundColor: THEME.primary, borderRadius: 18,
    padding: 24, alignItems: "center", marginBottom: 18, overflow: "hidden",
  },
  confirmHeroDecor: {
    position: "absolute", top: -40, right: -40,
    width: 120, height: 120, borderRadius: 60,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  confirmHeroLabel: { fontSize: 12, color: "rgba(255,255,255,0.85)", fontWeight: "600", marginBottom: 6 },
  confirmHeroAmount: { fontSize: 30, fontWeight: "800", color: "#FFFFFF", letterSpacing: -0.5 },

  summaryCard: {
    backgroundColor: THEME.surface, borderWidth: 1, borderColor: THEME.border,
    borderRadius: 16, overflow: "hidden", marginBottom: 16,
  },
  summaryRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingHorizontal: 16, paddingVertical: 14,
  },
  summaryDivider: { height: 1, backgroundColor: THEME.border, marginHorizontal: 16 },
  summaryLabel: { fontSize: 12.5, color: THEME.textSecondary, fontWeight: "500" },
  summaryValue: { fontSize: 13, fontWeight: "700", color: THEME.text },
  dot: { width: 7, height: 7, borderRadius: 4 },

  warningBox: {
    flexDirection: "row", alignItems: "flex-start", gap: 10,
    backgroundColor: THEME.warningLight, borderWidth: 1, borderColor: THEME.warningBorder,
    borderRadius: 12, padding: 14, marginBottom: 20,
  },
  warningBoxText: { fontSize: 12, color: "#92400E", flex: 1, lineHeight: 17, fontWeight: "500" },

  loadingStepBox: { alignItems: "center", justifyContent: "center", paddingVertical: 70, gap: 16 },
  loadingSpinnerWrap: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: THEME.primaryLight,
    justifyContent: "center", alignItems: "center",
  },
  loadingStepTitle: { fontSize: 17, fontWeight: "700", color: THEME.text },
  loadingStepSub: { fontSize: 13, color: THEME.textMuted, textAlign: "center", maxWidth: 280, lineHeight: 19 },

  successHeader: { alignItems: "center", paddingVertical: 10, marginBottom: 20 },
  successIconWrap: {
    width: 68, height: 68, borderRadius: 34,
    backgroundColor: THEME.success, justifyContent: "center", alignItems: "center",
    marginBottom: 16, shadowColor: THEME.success,
    shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 5,
  },
  successTitle: { fontSize: 20, fontWeight: "800", color: THEME.text, marginBottom: 6, letterSpacing: -0.3 },
  successAmount: { fontSize: 26, fontWeight: "800", color: THEME.primary, marginBottom: 8, letterSpacing: -0.4 },
  successSub: {
    fontSize: 13, color: THEME.textSecondary, textAlign: "center",
    maxWidth: 290, lineHeight: 19, paddingHorizontal: 10,
  },
  noticeBox: {
    flexDirection: "row", alignItems: "flex-start", gap: 10,
    backgroundColor: THEME.primaryLight, borderWidth: 1, borderColor: THEME.primaryBorder,
    borderRadius: 12, padding: 14, marginBottom: 20,
  },
  noticeText: { fontSize: 12, color: "#1E40AF", flex: 1, lineHeight: 17, fontWeight: "500" },
});
