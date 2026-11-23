/**
 * ==============================================================
 * Fichier :
 * earnings.tsx
 *
 * Description :
 * Portefeuille et gains conducteur Zemy — Interface fintech premium
 * inspirée de l'UI bancaire moderne (carte virtuelle, header sombre
 * élégant, sheet blanc incurvé, gestion parfaite du clavier).
 *
 * Projet :
 * Zemy
 * ==============================================================
 */

import React, { useState, useCallback, useRef, useEffect } from "react";
import { useFocusEffect, useRouter } from "expo-router";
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
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "../../src/context/AuthContext";

// ---------------------------------------------------------------
// Palette & Constantes
// ---------------------------------------------------------------

const THEME = {
  // Fond sombre / nuit pour le haut de l'écran
  darkBg: "#0B1329",
  darkSurface: "#131F3F",
  darkCard: "rgba(255, 255, 255, 0.08)",
  darkBorder: "rgba(255, 255, 255, 0.12)",

  // Couleurs de marque Zemy
  primary: "#2563EB",
  primaryDark: "#1D4ED8",
  primaryLight: "#EFF6FF",
  primarySoft: "#DBEAFE",

  // Accents statutaires
  accent: "#F59E0B",
  accentLight: "#FEF3C7",
  success: "#10B981",
  successLight: "#ECFDF5",
  danger: "#EF4444",
  dangerLight: "#FEF2F2",

  // Surfaces claires (Sheet inférieur)
  surface: "#FFFFFF",
  background: "#F8FAFC",
  border: "#E2E8F0",

  // Typographie
  text: "#0F172A",
  textSecondary: "#64748B",
  textMuted: "#94A3B8",
  textWhite: "#FFFFFF",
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
      return { label: "Versé", color: "#10B981", bg: "#ECFDF5" };
    case "processing":
      return { label: "En cours", color: "#2563EB", bg: "#EFF6FF" };
    case "pending":
      return { label: "En attente", color: "#F59E0B", bg: "#FEF3C7" };
    case "failed":
      return { label: "Échoué", color: "#EF4444", bg: "#FEF2F2" };
    case "cancelled":
      return { label: "Annulé", color: "#64748B", bg: "#F1F5F9" };
    default:
      return { label: status || "Inconnu", color: "#64748B", bg: "#F1F5F9" };
  }
}

// ---------------------------------------------------------------
// Badge Statut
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

// ---------------------------------------------------------------
// Carte de trajet d'historique (Transaction Item)
// ---------------------------------------------------------------

const RideEarningCard = ({ item }: { item: RideEarning }) => {
  const [expanded, setExpanded] = useState(false);
  const hasPayouts = Array.isArray(item.payouts) && item.payouts.length > 0;

  const depCity = (item.departure_location || "Départ").split(",")[0].trim();
  const arrCity = (item.arrival_location || "Arrivée").split(",")[0].trim();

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
            {formatDate(item.departure_date)} · {item.bookings_count} passager{item.bookings_count > 1 ? "s" : ""}
          </Text>
        </View>

        <View style={styles.txRight}>
          <Text style={styles.txAmount}>+{formatAmount(item.driver_amount)}</Text>
          {hasPayouts ? (
            <View style={styles.expandTag}>
              <Ionicons
                name={expanded ? "chevron-up" : "chevron-down"}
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
// Modal de Retrait avec gestion fluide du clavier
// ---------------------------------------------------------------

const WithdrawModal = ({
  visible,
  availableBalance,
  onClose,
  onSuccess,
  authFetch,
}: {
  visible: boolean;
  availableBalance: number;
  onClose: () => void;
  onSuccess: () => void;
  authFetch: (endpoint: string, options?: RequestInit) => Promise<any>;
}) => {
  const [step, setStep] = useState<"form" | "confirm" | "loading" | "success">("form");
  const [amount, setAmount] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [operator, setOperator] = useState<"mtn" | "moov" | "celtiis">("mtn");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [payoutResult, setPayoutResult] = useState<any>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const handleClose = () => {
    if (isSubmitting) return;
    setStep("form");
    setAmount("");
    setPhoneNumber("");
    setOperator("mtn");
    setError("");
    setIsSubmitting(false);
    setPayoutResult(null);
    onClose();
  };

  const handleContinue = () => {
    setError("");
    const amtNum = parseInt(amount.replace(/\s/g, ""), 10);
    if (!amount || isNaN(amtNum) || amtNum <= 0) {
      setError("Veuillez entrer un montant valide supérieur à 0.");
      return;
    }
    if (amtNum > availableBalance) {
      setError(`Le montant dépasse votre solde disponible (${formatAmount(availableBalance)}).`);
      return;
    }
    const cleanPhone = phoneNumber.trim().replace(/\s/g, "");
    if (!cleanPhone || cleanPhone.length < 8) {
      setError("Veuillez entrer un numéro Mobile Money valide (au moins 8 chiffres).");
      return;
    }
    setStep("confirm");
  };

  const handleConfirm = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setStep("loading");
    setError("");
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
      setStep("success");
      Animated.timing(fadeAnim, { toValue: 1, duration: 350, useNativeDriver: true }).start();
    } catch (e: any) {
      setStep("form");
      setError(e.message || "Une erreur est survenue lors de la demande.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDone = () => {
    handleClose();
    onSuccess();
  };

  const amtNum = parseInt(amount.replace(/\s/g, ""), 10) || 0;
  const remaining = Math.max(0, availableBalance - amtNum);
  const selectedOp = OPERATORS.find((o) => o.key === operator) || OPERATORS[0];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={handleClose}
    >
      <SafeAreaView style={styles.modalSafeArea} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={styles.modalKAV}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={Platform.OS === "ios" ? 10 : 0}
        >
          {/* Header de la Modal avec bouton retour propre */}
          <View style={styles.modalHeader}>
            {step !== "success" && step !== "loading" ? (
              <TouchableOpacity
                onPress={step === "confirm" ? () => setStep("form") : handleClose}
                style={styles.modalHeaderBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons
                  name={step === "confirm" ? "arrow-back" : "close"}
                  size={20}
                  color={THEME.text}
                />
              </TouchableOpacity>
            ) : (
              <View style={{ width: 40 }} />
            )}

            <Text style={styles.modalHeaderTitle}>
              {step === "form" && "Retirer mes gains"}
              {step === "confirm" && "Confirmation du transfert"}
              {step === "loading" && "Traitement en cours"}
              {step === "success" && "Transfert initié"}
            </Text>

            <View style={{ width: 40 }} />
          </View>

          {/* Stepper visuel 1 → 2 → 3 */}
          {(step === "form" || step === "confirm") && (
            <View style={styles.modalStepper}>
              <View style={[styles.stepBubble, styles.stepBubbleActive]}>
                <Text style={styles.stepBubbleTextActive}>1</Text>
              </View>
              <View style={[styles.stepBar, step === "confirm" && styles.stepBarActive]} />
              <View style={[styles.stepBubble, step === "confirm" && styles.stepBubbleActive]}>
                <Text style={step === "confirm" ? styles.stepBubbleTextActive : styles.stepBubbleText}>2</Text>
              </View>
              <View style={styles.stepBar} />
              <View style={styles.stepBubble}>
                <Text style={styles.stepBubbleText}>3</Text>
              </View>
            </View>
          )}

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.modalScrollContent}
          >
            {/* ── ÉTAPE 1 : FORMULAIRE ── */}
            {step === "form" && (
              <>
                <View style={styles.modalAvailableBox}>
                  <Text style={styles.modalAvailableLabel}>Solde disponible à retirer</Text>
                  <Text style={styles.modalAvailableAmount}>{formatAmount(availableBalance)}</Text>
                </View>

                {/* Saisie Montant */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Montant du retrait</Text>
                  <View style={styles.amountInputRow}>
                    <TextInput
                      style={styles.amountInput}
                      value={amount}
                      onChangeText={(val) => setAmount(val.replace(/\D/g, ""))}
                      keyboardType="number-pad"
                      placeholder="0"
                      placeholderTextColor={THEME.textMuted}
                    />
                    <Text style={styles.amountCurrency}>FCFA</Text>
                  </View>

                  {/* Raccourcis de pourcentage */}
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
                            {pct === 1.0 ? "MAX" : `${pct * 100}%`}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {amtNum > 0 && amtNum <= availableBalance && (
                    <Text style={styles.remainingHint}>
                      Solde restant après retrait : <Text style={{ fontWeight: "700" }}>{formatAmount(remaining)}</Text>
                    </Text>
                  )}
                </View>

                {/* Choix Opérateur */}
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
                            isSelected && { borderColor: op.color, backgroundColor: op.color + "12" },
                          ]}
                          onPress={() => setOperator(op.key as any)}
                          activeOpacity={0.8}
                        >
                          <View style={[styles.operatorInitialCircle, { backgroundColor: op.color + "25" }]}>
                            <Text style={[styles.operatorInitialText, { color: op.color }]}>{op.short.charAt(0)}</Text>
                          </View>
                          <Text style={[styles.operatorTitle, isSelected && { color: op.color, fontWeight: "700" }]}>
                            {op.label}
                          </Text>
                          <Ionicons
                            name={isSelected ? "radio-button-on" : "radio-button-off"}
                            size={18}
                            color={isSelected ? op.color : THEME.textMuted}
                          />
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Numéro Mobile Money */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Numéro bénéficiaire</Text>
                  <View style={styles.phoneInputRow}>
                    <Ionicons name="phone-portrait-outline" size={18} color={THEME.textSecondary} style={{ marginRight: 8 }} />
                    <TextInput
                      style={styles.phoneInput}
                      value={phoneNumber}
                      onChangeText={setPhoneNumber}
                      keyboardType="phone-pad"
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
              </>
            )}

            {/* ── ÉTAPE 2 : CONFIRMATION ── */}
            {step === "confirm" && (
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
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <View style={[styles.opMiniDot, { backgroundColor: selectedOp.color }]} />
                      <Text style={styles.confirmRowValue}>{selectedOp.label}</Text>
                    </View>
                  </View>
                  <View style={styles.confirmDivider} />
                  <View style={styles.confirmRow}>
                    <Text style={styles.confirmRowLabel}>Nouveau solde restant</Text>
                    <Text style={styles.confirmRowValue}>{formatAmount(remaining)}</Text>
                  </View>
                </View>

                <View style={styles.securityNotice}>
                  <Ionicons name="shield-checkmark" size={16} color={THEME.primary} />
                  <Text style={styles.securityNoticeText}>
                    Les fonds sont transférés de manière sécurisée vers votre portefeuille Mobile Money.
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.primaryActionBtn}
                  onPress={handleConfirm}
                  disabled={isSubmitting}
                  activeOpacity={0.85}
                >
                  <Ionicons name="lock-closed" size={16} color="#FFFFFF" />
                  <Text style={styles.primaryActionBtnText}>Confirmer le transfert</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.secondaryActionBtn}
                  onPress={() => setStep("form")}
                  disabled={isSubmitting}
                  activeOpacity={0.7}
                >
                  <Text style={styles.secondaryActionBtnText}>Modifier</Text>
                </TouchableOpacity>
              </>
            )}

            {/* ── ÉTAPE 3 : CHARGEMENT ── */}
            {step === "loading" && (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="large" color={THEME.primary} />
                <Text style={styles.loadingTitle}>Traitement en cours</Text>
                <Text style={styles.loadingSub}>
                  Connexion sécurisée à l'opérateur de paiement. Veuillez patienter...
                </Text>
              </View>
            )}

            {/* ── ÉTAPE 4 : SUCCÈS ── */}
            {step === "success" && payoutResult && (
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
                      {payoutResult.payout_reference || payoutResult.payout_id || "—"}
                    </Text>
                  </View>
                  <View style={styles.confirmDivider} />
                  <View style={styles.confirmRow}>
                    <Text style={styles.confirmRowLabel}>Statut</Text>
                    <PayoutBadge status={payoutResult.status || "pending"} />
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.primaryActionBtn}
                  onPress={handleDone}
                  activeOpacity={0.85}
                >
                  <Text style={styles.primaryActionBtnText}>Terminer</Text>
                </TouchableOpacity>
              </Animated.View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

// ---------------------------------------------------------------
// Écran Principal
// ---------------------------------------------------------------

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
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [activeFilter, setActiveFilter] = useState<"all" | "available" | "paid">("all");

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadEarnings = useCallback(async (isRefresh = false) => {
    try {
      if (!isRefresh) setError("");
      const res = await authFetch("/driver/earnings/");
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
        setError(e?.message || "Impossible de charger vos gains.");
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
        setRefreshing(false);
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
      router.replace("/(tabs)/home");
    }
  };

  const available = summary?.available_balance || 0;

  // Filtrage des trajets
  const filteredHistory = history.filter((item) => {
    if (activeFilter === "available") {
      return item.payment_status === "available" || item.payment_status === "escrow";
    }
    if (activeFilter === "paid") {
      return item.payouts && item.payouts.some((p) => p.status === "paid");
    }
    return true;
  });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={THEME.darkBg} />

      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.mainScrollContent}
      >
        {/* ======================================================== */}
        {/* SECTION SUPÉRIEURE SOMBRE (Inspirée de la maquette)      */}
        {/* ======================================================== */}
        <LinearGradient
          colors={[THEME.darkBg, "#0E1A38", "#1E3A8A"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={styles.topSection}
        >
          <SafeAreaView edges={["top"]} style={styles.topSafeArea}>
            {/* Header avec bouton retour et bouton rafraîchir */}
            <View style={styles.topHeader}>
              <TouchableOpacity
                onPress={handleBack}
                style={styles.headerCircleBtn}
                activeOpacity={0.7}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
              </TouchableOpacity>

              <View style={styles.headerCenter}>
                <Text style={styles.headerTitle}>Portefeuille Zemy</Text>
                <Text style={styles.headerSubtitle}>Conducteur vérifié</Text>
              </View>

              <TouchableOpacity
                onPress={() => loadEarnings(true)}
                style={styles.headerCircleBtn}
                activeOpacity={0.7}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="refresh" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            {/* Total Balance Hero Header */}
            <View style={styles.balanceHeaderBlock}>
              <Text style={styles.balanceHeaderLabel}>Solde disponible</Text>
              <Text style={styles.balanceHeaderAmount} numberOfLines={1} adjustsFontSizeToFit>
                {loading ? "---" : formatAmount(available)}
              </Text>
            </View>

            {/* ── CARTE BANCAIRE VIRTUELLE CONDUCTEUR (Design comme sur l'image) ── */}
            <View style={styles.virtualCard}>
              {/* Cercles décoratifs de fond */}
              <View style={styles.cardDecorCircle1} />
              <View style={styles.cardDecorCircle2} />

              <View style={styles.cardTopRow}>
                <View style={styles.cardLogoBox}>
                  <Ionicons name="flash" size={14} color="#F59E0B" />
                  <Text style={styles.cardLogoText}>ZEMY PAY</Text>
                </View>
                <Ionicons name="wifi-outline" size={20} color="rgba(255, 255, 255, 0.7)" style={{ transform: [{ rotate: "90deg" }] }} />
              </View>

              <View style={styles.cardNumberRow}>
                <Text style={styles.cardNumberDots}>••••  ••••  ••••</Text>
                <Text style={styles.cardNumberLast}>{user?.phone ? user.phone.slice(-4) : "8934"}</Text>
              </View>

              <View style={styles.cardBottomRow}>
                <View>
                  <Text style={styles.cardHolderLabel}>TITULAIRE</Text>
                  <Text style={styles.cardHolderName} numberOfLines={1}>
                    {user?.full_name || "Conducteur Zemy"}
                  </Text>
                </View>
                <View style={styles.cardStatusBadge}>
                  <View style={styles.cardStatusDot} />
                  <Text style={styles.cardStatusText}>Actif</Text>
                </View>
              </View>
            </View>

            {/* ── 4 BOUTONS D'ACTION ET STATS (Rangée comme l'image : Send/Request/...) ── */}
            <View style={styles.actionRow}>
              {/* 1. Action Retrait */}
              <TouchableOpacity
                style={[
                  styles.actionButton,
                  available <= 0 && styles.actionButtonDisabled,
                ]}
                onPress={() => available > 0 && setShowWithdraw(true)}
                disabled={available <= 0}
                activeOpacity={0.85}
              >
                <View style={styles.actionIconCirclePrimary}>
                  <Ionicons name="arrow-up" size={18} color="#FFFFFF" />
                </View>
                <Text style={styles.actionBtnLabel}>Retirer</Text>
                <Text style={styles.actionBtnSub}>Mobile Money</Text>
              </TouchableOpacity>

              {/* 2. Statut En attente */}
              <View style={styles.actionStatCard}>
                <View style={[styles.actionIconCircle, { backgroundColor: "rgba(245, 158, 11, 0.18)" }]}>
                  <Ionicons name="time" size={16} color="#F59E0B" />
                </View>
                <Text style={[styles.actionStatAmount, { color: "#F59E0B" }]} numberOfLines={1} adjustsFontSizeToFit>
                  {formatAmount(summary.in_processing)}
                </Text>
                <Text style={styles.actionBtnSub}>En cours</Text>
              </View>

              {/* 3. Statut Déjà reçu */}
              <View style={styles.actionStatCard}>
                <View style={[styles.actionIconCircle, { backgroundColor: "rgba(16, 185, 129, 0.18)" }]}>
                  <Ionicons name="checkmark-done" size={16} color="#10B981" />
                </View>
                <Text style={[styles.actionStatAmount, { color: "#10B981" }]} numberOfLines={1} adjustsFontSizeToFit>
                  {formatAmount(summary.already_paid)}
                </Text>
                <Text style={styles.actionBtnSub}>Déjà reçu</Text>
              </View>

              {/* 4. Statut Total cumulé */}
              <View style={styles.actionStatCard}>
                <View style={[styles.actionIconCircle, { backgroundColor: "rgba(59, 130, 246, 0.18)" }]}>
                  <Ionicons name="stats-chart" size={16} color="#60A5FA" />
                </View>
                <Text style={[styles.actionStatAmount, { color: "#60A5FA" }]} numberOfLines={1} adjustsFontSizeToFit>
                  {formatAmount(summary.driver_amount)}
                </Text>
                <Text style={styles.actionBtnSub}>Total gains</Text>
              </View>
            </View>
          </SafeAreaView>
        </LinearGradient>

        {/* ======================================================== */}
        {/* SHEET INFÉRIEUR BLANC INCURVÉ (Inspiré de l'image)       */}
        {/* ======================================================== */}
        <View style={styles.bottomSheetContainer}>
          {/* Poignée tactile élégante */}
          <View style={styles.sheetHandle} />

          {/* En-tête de section avec Titre et Compteur */}
          <View style={styles.sectionHeaderRow}>
            <View>
              <Text style={styles.sectionTitle}>Historique des gains</Text>
              <Text style={styles.sectionSubtitle}>
                {history.length} trajet{history.length > 1 ? "s" : ""} complété{history.length > 1 ? "s" : ""}
              </Text>
            </View>

            {/* Filtres compacts (Tous / Dispos / Versés) */}
            <View style={styles.pillContainer}>
              {(["all", "available", "paid"] as const).map((filterKey) => {
                const isActive = activeFilter === filterKey;
                return (
                  <TouchableOpacity
                    key={filterKey}
                    style={[styles.pillItem, isActive && styles.pillItemActive]}
                    onPress={() => setActiveFilter(filterKey)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.pillItemText, isActive && styles.pillItemTextActive]}>
                      {filterKey === "all" ? "Tous" : filterKey === "available" ? "Dispos" : "Versés"}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Message d'erreur s'il y a lieu */}
          {error ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={16} color={THEME.danger} />
              <Text style={styles.errorBannerText}>{error}</Text>
            </View>
          ) : null}

          {/* Liste des trajets ou état vide */}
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
                {activeFilter === "all"
                  ? "Vos gains de covoiturage s'afficheront ici au fur et à mesure de vos trajets terminés."
                  : "Aucun gain ne correspond au filtre sélectionné pour l'instant."}
              </Text>
            </View>
          ) : (
            filteredHistory.map((item) => <RideEarningCard key={item.ride_id} item={item} />)
          )}
        </View>
      </ScrollView>

      {/* ── MODAL DE RETRAIT MOBILE MONEY ── */}
      <WithdrawModal
        visible={showWithdraw}
        availableBalance={available}
        onClose={() => setShowWithdraw(false)}
        onSuccess={() => {
          setShowWithdraw(false);
          loadEarnings(true);
        }}
        authFetch={authFetch}
      />
    </View>
  );
}

// ---------------------------------------------------------------
// Feuilles de Styles
// ---------------------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.darkBg,
  },
  mainScrollContent: {
    flexGrow: 1,
    paddingBottom: 110,
  },

  // ── Top Section (Fintech sombre) ──
  topSection: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  topSafeArea: {
    width: "100%",
  },
  topHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    marginBottom: 8,
  },
  headerCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.18)",
    justifyContent: "center",
    alignItems: "center",
  },
  headerCenter: {
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    fontSize: 11.5,
    color: "rgba(255, 255, 255, 0.65)",
    fontWeight: "500",
    marginTop: 1,
  },

  // ── Solde Hero ──
  balanceHeaderBlock: {
    alignItems: "center",
    marginVertical: 12,
  },
  balanceHeaderLabel: {
    fontSize: 12.5,
    color: "rgba(255, 255, 255, 0.7)",
    fontWeight: "500",
    marginBottom: 4,
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  balanceHeaderAmount: {
    fontSize: 36,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.8,
  },

  // ── Carte Virtuelle Inspirée de l'image ──
  virtualCard: {
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    borderWidth: 1.2,
    borderColor: "rgba(255, 255, 255, 0.22)",
    borderRadius: 20,
    padding: 18,
    marginVertical: 10,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8,
  },
  cardDecorCircle1: {
    position: "absolute",
    top: -50,
    right: -50,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: "rgba(37, 99, 235, 0.25)",
  },
  cardDecorCircle2: {
    position: "absolute",
    bottom: -40,
    left: -40,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  cardLogoBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0, 0, 0, 0.25)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  cardLogoText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: 0.6,
  },
  cardNumberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 18,
  },
  cardNumberDots: {
    fontSize: 14,
    color: "rgba(255, 255, 255, 0.75)",
    letterSpacing: 2,
    fontWeight: "600",
  },
  cardNumberLast: {
    fontSize: 14,
    color: "#FFFFFF",
    fontWeight: "700",
    letterSpacing: 1,
  },
  cardBottomRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
  },
  cardHolderLabel: {
    fontSize: 9.5,
    color: "rgba(255, 255, 255, 0.6)",
    fontWeight: "600",
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  cardHolderName: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: 0.2,
    maxWidth: 200,
  },
  cardStatusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(16, 185, 129, 0.2)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.4)",
  },
  cardStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#10B981",
  },
  cardStatusText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#A7F3D0",
  },

  // ── 4 Boutons d'Action / Stats ──
  actionRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  actionButton: {
    flex: 1.1,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
  },
  actionButtonDisabled: {
    opacity: 0.5,
  },
  actionIconCirclePrimary: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: THEME.primary,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 6,
  },
  actionStatCard: {
    flex: 1,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
  },
  actionIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 6,
  },
  actionBtnLabel: {
    fontSize: 11.5,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  actionStatAmount: {
    fontSize: 11,
    fontWeight: "800",
    textAlign: "center",
  },
  actionBtnSub: {
    fontSize: 9,
    fontWeight: "500",
    color: "rgba(255, 255, 255, 0.6)",
    marginTop: 2,
  },

  // ── Sheet Inférieur Blanc Incurvé ──
  bottomSheetContainer: {
    backgroundColor: THEME.surface,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingTop: 12,
    paddingHorizontal: 16,
    minHeight: 450,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E2E8F0",
    alignSelf: "center",
    marginBottom: 14,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: THEME.text,
    letterSpacing: -0.3,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: THEME.textSecondary,
    marginTop: 1,
  },

  // Filtres
  pillContainer: {
    flexDirection: "row",
    backgroundColor: "#F1F5F9",
    borderRadius: 16,
    padding: 3,
    gap: 2,
  },
  pillItem: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 13,
  },
  pillItemActive: {
    backgroundColor: THEME.primary,
  },
  pillItemText: {
    fontSize: 11,
    fontWeight: "600",
    color: THEME.textSecondary,
  },
  pillItemTextActive: {
    color: "#FFFFFF",
    fontWeight: "700",
  },

  // Transactions
  txCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: THEME.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  txHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  txIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: THEME.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  txInfo: {
    flex: 1,
  },
  txRouteRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  txCity: {
    fontSize: 13.5,
    fontWeight: "700",
    color: THEME.text,
    flexShrink: 1,
  },
  txMeta: {
    fontSize: 11,
    color: THEME.textSecondary,
    marginTop: 2,
  },
  txRight: {
    alignItems: "flex-end",
  },
  txAmount: {
    fontSize: 14,
    fontWeight: "800",
    color: THEME.primary,
    marginBottom: 3,
  },
  expandTag: {
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  availableTag: {
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  availableTagText: {
    fontSize: 9.5,
    fontWeight: "700",
    color: "#059669",
  },

  commissionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  commissionLabel: {
    fontSize: 11,
    color: THEME.textMuted,
  },
  commissionValue: {
    fontSize: 11,
    fontWeight: "600",
    color: THEME.textSecondary,
  },

  payoutsContainer: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    gap: 8,
  },
  payoutsSectionTitle: {
    fontSize: 10,
    fontWeight: "700",
    color: THEME.textSecondary,
    textTransform: "uppercase",
  },
  payoutRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  payoutLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  payoutPhone: {
    fontSize: 11.5,
    color: THEME.textSecondary,
  },
  payoutAmt: {
    fontSize: 12,
    fontWeight: "700",
    color: THEME.text,
    marginRight: 8,
  },

  badge: {
    flexDirection: "row",
    alignItems: "center",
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
    fontWeight: "700",
  },

  centerLoading: {
    paddingVertical: 40,
    alignItems: "center",
    gap: 10,
  },
  centerLoadingText: {
    fontSize: 13,
    color: THEME.textSecondary,
  },

  emptyCard: {
    alignItems: "center",
    paddingVertical: 36,
    paddingHorizontal: 20,
  },
  emptyCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: THEME.text,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 12.5,
    color: THEME.textMuted,
    textAlign: "center",
    lineHeight: 18,
    maxWidth: 280,
  },

  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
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

  // ── Styles Modal avec gestion Clavier ──
  modalSafeArea: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  modalKAV: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  modalHeaderBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },
  modalHeaderTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: THEME.text,
  },
  modalStepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    backgroundColor: "#F8FAFC",
  },
  stepBubble: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#E2E8F0",
    justifyContent: "center",
    alignItems: "center",
  },
  stepBubbleActive: {
    backgroundColor: THEME.primary,
  },
  stepBubbleText: {
    fontSize: 11,
    fontWeight: "700",
    color: THEME.textMuted,
  },
  stepBubbleTextActive: {
    fontSize: 11,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  stepBar: {
    width: 32,
    height: 2,
    backgroundColor: "#E2E8F0",
    marginHorizontal: 4,
  },
  stepBarActive: {
    backgroundColor: THEME.primary,
  },
  modalScrollContent: {
    padding: 20,
    paddingBottom: 150, // Permet de toujours voir les inputs même avec le clavier ouvert
  },
  modalAvailableBox: {
    backgroundColor: THEME.primaryLight,
    borderRadius: 14,
    padding: 16,
    alignItems: "center",
    marginBottom: 20,
  },
  modalAvailableLabel: {
    fontSize: 12,
    color: THEME.primaryDark,
    fontWeight: "600",
    marginBottom: 4,
  },
  modalAvailableAmount: {
    fontSize: 26,
    fontWeight: "800",
    color: THEME.primaryDark,
  },
  inputGroup: {
    marginBottom: 18,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: THEME.textSecondary,
    marginBottom: 8,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  amountInputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: THEME.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 56,
  },
  amountInput: {
    flex: 1,
    fontSize: 22,
    fontWeight: "800",
    color: THEME.text,
  },
  amountCurrency: {
    fontSize: 13,
    fontWeight: "700",
    color: THEME.textMuted,
  },
  pctRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  pctBtn: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
  },
  pctBtnActive: {
    backgroundColor: THEME.primaryLight,
    borderWidth: 1,
    borderColor: THEME.primary,
  },
  pctBtnText: {
    fontSize: 11.5,
    fontWeight: "700",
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
    gap: 8,
  },
  operatorItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: THEME.border,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  operatorInitialCircle: {
    width: 32,
    height: 32,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  operatorInitialText: {
    fontSize: 14,
    fontWeight: "800",
  },
  operatorTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: THEME.text,
  },
  phoneInputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: THEME.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 50,
  },
  phoneInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: "600",
    color: THEME.text,
  },
  phoneHint: {
    fontSize: 11,
    color: THEME.textMuted,
    marginTop: 4,
  },
  modalErrorBox: {
    flexDirection: "row",
    alignItems: "center",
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: THEME.primary,
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 8,
  },
  primaryActionBtnDisabled: {
    backgroundColor: "#CBD5E1",
  },
  primaryActionBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14.5,
  },
  secondaryActionBtn: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    marginTop: 4,
  },
  secondaryActionBtnText: {
    color: THEME.textSecondary,
    fontWeight: "600",
    fontSize: 13,
  },
  confirmHeader: {
    backgroundColor: THEME.primary,
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
    marginBottom: 16,
  },
  confirmHeaderLabel: {
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.8)",
    fontWeight: "600",
    marginBottom: 4,
  },
  confirmHeaderAmount: {
    fontSize: 28,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  confirmSummaryCard: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 14,
    overflow: "hidden",
    marginBottom: 14,
  },
  confirmRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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
    fontWeight: "500",
  },
  confirmRowValue: {
    fontSize: 12.5,
    fontWeight: "700",
    color: THEME.text,
  },
  opMiniDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  securityNotice: {
    flexDirection: "row",
    alignItems: "center",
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
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
    gap: 12,
  },
  loadingTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: THEME.text,
  },
  loadingSub: {
    fontSize: 12.5,
    color: THEME.textMuted,
    textAlign: "center",
    maxWidth: 260,
  },
  successBox: {
    alignItems: "center",
    paddingVertical: 10,
    marginBottom: 16,
  },
  successIconBubble: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: THEME.success,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: THEME.text,
    marginBottom: 4,
  },
  successAmount: {
    fontSize: 24,
    fontWeight: "800",
    color: THEME.primary,
    marginBottom: 6,
  },
  successDesc: {
    fontSize: 12.5,
    color: THEME.textSecondary,
    textAlign: "center",
    maxWidth: 280,
    lineHeight: 18,
  },
});
