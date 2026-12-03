/**
 * Modifier le mot de passe depuis le profil.
 *
 * 1. Par défaut : mot de passe actuel + nouveau mot de passe.
 * 2. « Mot de passe actuel oublié ? » : un code est envoyé sur l'email du compte,
 *    puis le nouveau mot de passe est choisi.
 *
 * Dans les deux cas l'enregistrement passe par /auth/change-password/ : la session
 * en cours reste ouverte (l'ancienne version passait par /auth/reset-password/, la
 * route « mot de passe oublié », qui ferme toutes les sessions et déconnectait
 * l'utilisateur juste après le message de succès).
 */
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { theme } from '../../../../../styles/theme';
import { styles } from '../styles';
import { AppBottomSheet } from '../../../../../components/AppBottomSheet';
import { CustomAlert } from '../../../../../utils/CustomAlert';
import { fetchApi } from '../../../../../services/api';
import { useAuth } from '../../../../../context/AuthContext';

interface ChangePasswordModalProps {
  visible: boolean;
  onClose: () => void;
  user: any;
}

type Etape = 'actuel' | 'envoi' | 'code' | 'nouveau' | 'succes';

/** Mêmes règles que le serveur (AUTH_PASSWORD_VALIDATORS). */
const LONGUEUR_MIN = 8;
const reglesMotDePasse = (mdp: string) => [
  { ok: mdp.length >= LONGUEUR_MIN, texte: `${LONGUEUR_MIN} caractères minimum` },
  { ok: mdp.length > 0 && !/^\d+$/.test(mdp), texte: 'Pas uniquement des chiffres' },
];

export function ChangePasswordModal({
  visible,
  onClose,
  user,
}: ChangePasswordModalProps) {
  const { authFetch, logout } = useAuth();
  const [etape, setEtape] = useState<Etape>('actuel');
  const [ancien, setAncien] = useState('');
  const [code, setCode] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [voir, setVoir] = useState({ ancien: false, nouveau: false, confirmation: false });
  const [erreur, setErreur] = useState('');
  const [chargement, setChargement] = useState(false);
  const [delaiRenvoi, setDelaiRenvoi] = useState(0);

  const refCode = useRef<React.ComponentRef<typeof TextInput>>(null);
  const opacite = useRef(new Animated.Value(1)).current;
  const decalage = useRef(new Animated.Value(0)).current;

  const email = (user?.email || '').trim().toLowerCase();

  useEffect(() => {
    if (visible) {
      setEtape('actuel');
      setAncien('');
      setCode('');
      setNouveau('');
      setConfirmation('');
      setVoir({ ancien: false, nouveau: false, confirmation: false });
      setErreur('');
      setDelaiRenvoi(0);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible || etape !== 'code' || delaiRenvoi <= 0) return;
    const minuteur = setInterval(() => setDelaiRenvoi((s) => s - 1), 1000);
    return () => clearInterval(minuteur);
  }, [visible, etape, delaiRenvoi]);

  useEffect(() => {
    if (etape === 'code' && visible) {
      const t = setTimeout(() => refCode.current?.focus(), 300);
      return () => clearTimeout(t);
    }
  }, [etape, visible]);

  const allerA = useCallback((suivante: Etape) => {
    setErreur('');
    Animated.parallel([
      Animated.timing(opacite, { toValue: 0, duration: 150, useNativeDriver: true }),
      Animated.timing(decalage, { toValue: -20, duration: 150, useNativeDriver: true }),
    ]).start(() => {
      setEtape(suivante);
      decalage.setValue(20);
      Animated.parallel([
        Animated.timing(opacite, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.timing(decalage, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]).start();
    });
  }, [opacite, decalage]);

  /** Contrôle du nouveau mot de passe avant l'envoi ; message d'erreur ou null. */
  const erreurNouveau = (): string | null => {
    if (!nouveau || !confirmation) return 'Saisissez et confirmez le nouveau mot de passe.';
    if (reglesMotDePasse(nouveau).some((r) => !r.ok)) {
      return `Le mot de passe doit contenir au moins ${LONGUEUR_MIN} caractères, pas uniquement des chiffres.`;
    }
    if (nouveau !== confirmation) return 'Les deux mots de passe ne correspondent pas.';
    return null;
  };

  /** Enregistre le nouveau mot de passe, confirmé par l'ancien ou par le code reçu par email. */
  const enregistrer = async (preuve: { old_password: string } | { code: string }) => {
    const probleme = erreurNouveau();
    if (probleme) {
      setErreur(probleme);
      return;
    }
    setChargement(true);
    setErreur('');
    try {
      const res = await authFetch('/auth/change-password/', {
        method: 'POST',
        body: JSON.stringify({ ...preuve, new_password: nouveau }),
      });
      if (res?.reconnect_required) {
        // Compte administrateur : le serveur ferme toutes ses sessions
        onClose();
        CustomAlert.alert('Mot de passe modifié', 'Reconnectez-vous avec votre nouveau mot de passe.');
        logout();
        return;
      }
      allerA('succes');
    } catch (e: any) {
      setErreur(e?.data?.error || e?.message || 'Impossible de modifier le mot de passe. Réessayez.');
    } finally {
      setChargement(false);
    }
  };

  const envoyerCode = async (renvoi = false) => {
    if (!email) return;
    setChargement(true);
    setErreur('');
    try {
      await fetchApi('/auth/send-reset-code/', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setDelaiRenvoi(60);
      if (renvoi) CustomAlert.alert('Code renvoyé', `Un nouveau code a été envoyé à ${email}.`);
      else allerA('code');
    } catch (e: any) {
      setErreur(e?.data?.error || e?.message || "Impossible d'envoyer le code. Réessayez.");
    } finally {
      setChargement(false);
    }
  };

  const verifierCode = async () => {
    if (code.length !== 6) return;
    setChargement(true);
    setErreur('');
    try {
      await fetchApi('/auth/verify-reset-code/', {
        method: 'POST',
        body: JSON.stringify({ email, code }),
      });
      allerA('nouveau');
    } catch (e: any) {
      setErreur(e?.data?.error || e?.message || 'Code incorrect ou expiré.');
    } finally {
      setChargement(false);
    }
  };

  // ── Éléments communs ─────────────────────────────────────────────

  const champ = (
    cle: keyof typeof voir,
    libelle: string,
    valeur: string,
    changer: (v: string) => void,
  ) => (
    <View style={{ marginBottom: 14 }}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: theme.colors.textMuted, marginBottom: 6 }}>{libelle}</Text>
      <View style={[styles.inputWrapper, { marginBottom: 0 }]}>
        <Ionicons name="lock-closed-outline" size={18} color={theme.colors.primary} style={styles.inputIcon} />
        <TextInput
          style={styles.modalInputModern}
          placeholder={libelle}
          placeholderTextColor={theme.colors.textMuted}
          value={valeur}
          onChangeText={(v) => {
            changer(v);
            setErreur('');
          }}
          secureTextEntry={!voir[cle]}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel={libelle}
        />
        <TouchableOpacity
          onPress={() => setVoir((v) => ({ ...v, [cle]: !v[cle] }))}
          style={{ padding: 8 }}
          accessibilityRole="button"
          accessibilityLabel={voir[cle] ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        >
          <Ionicons name={voir[cle] ? 'eye-off-outline' : 'eye-outline'} size={18} color={theme.colors.textMuted} />
        </TouchableOpacity>
      </View>
    </View>
  );

  const regles = () => (
    <View style={{ marginTop: -4, marginBottom: 14, gap: 4 }}>
      {reglesMotDePasse(nouveau).map((r) => (
        <View key={r.texte} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons
            name={r.ok ? 'checkmark-circle' : 'ellipse-outline'}
            size={15}
            color={r.ok ? theme.colors.success : theme.colors.textMuted}
          />
          <Text style={{ fontSize: 12, color: r.ok ? theme.colors.text : theme.colors.textMuted }}>{r.texte}</Text>
        </View>
      ))}
    </View>
  );

  const messageErreur = () =>
    erreur ? (
      <View
        style={{
          flexDirection: 'row',
          gap: 8,
          padding: 12,
          borderRadius: 12,
          backgroundColor: theme.colors.errorLight,
          marginBottom: 12,
        }}
        accessibilityLiveRegion="polite"
      >
        <Ionicons name="alert-circle" size={18} color={theme.colors.error} />
        <Text style={{ flex: 1, fontSize: 13, color: theme.colors.error, lineHeight: 18 }}>{erreur}</Text>
      </View>
    ) : null;

  const bouton = (texte: string, onPress: () => void, actif: boolean) => (
    <TouchableOpacity
      style={[styles.modalButton, (!actif || chargement) && styles.disabledButton]}
      onPress={onPress}
      disabled={!actif || chargement}
      activeOpacity={0.9}
      accessibilityRole="button"
      accessibilityLabel={texte}
      accessibilityState={{ disabled: !actif || chargement }}
    >
      <LinearGradient
        colors={actif ? [theme.colors.primary, '#3B82F6'] : [theme.colors.border, theme.colors.border]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.modalBtnGradient}
      >
        {chargement ? (
          <ActivityIndicator color="#fff" size="small" />
        ) : (
          <Text style={[styles.modalButtonText, !actif && { color: theme.colors.textMuted }]}>{texte}</Text>
        )}
      </LinearGradient>
    </TouchableOpacity>
  );

  const lien = (texte: string, onPress: () => void) => (
    <TouchableOpacity onPress={onPress} disabled={chargement} style={{ alignSelf: 'center', paddingVertical: 12 }} accessibilityRole="button">
      <Text style={styles.resendLinkText}>{texte}</Text>
    </TouchableOpacity>
  );

  // ── Étapes ───────────────────────────────────────────────────────

  const etapeActuel = () => (
    <View style={styles.stepWrapper}>
      <Text style={styles.modalTitle}>Modifier le mot de passe</Text>
      <Text style={styles.modalSubtitle}>Saisissez votre mot de passe actuel, puis le nouveau.</Text>
      {champ('ancien', 'Mot de passe actuel', ancien, setAncien)}
      {champ('nouveau', 'Nouveau mot de passe', nouveau, setNouveau)}
      {regles()}
      {champ('confirmation', 'Confirmez le nouveau mot de passe', confirmation, setConfirmation)}
      {messageErreur()}
      {bouton('Changer le mot de passe', () => enregistrer({ old_password: ancien }), !!ancien && !!nouveau && !!confirmation)}
      {lien('Mot de passe actuel oublié ?', () => allerA('envoi'))}
    </View>
  );

  const etapeEnvoi = () => (
    <View style={styles.stepWrapper}>
      <Text style={styles.modalTitle}>Recevoir un code</Text>
      {email ? (
        <>
          <Text style={styles.modalSubtitle}>
            Nous allons envoyer un code à 6 chiffres à <Text style={styles.modalHighlightText}>{email}</Text>. Il
            vous permettra de choisir un nouveau mot de passe sans l'ancien.
          </Text>
          {messageErreur()}
          {bouton('Envoyer le code', () => envoyerCode(), true)}
        </>
      ) : (
        <Text style={styles.modalSubtitle}>
          Votre compte n'a pas d'adresse email pour recevoir le code. Ajoutez-en une dans « Informations
          personnelles », puis revenez ici.
        </Text>
      )}
      {lien('Retour', () => allerA('actuel'))}
    </View>
  );

  const casesCode = () => (
    <TouchableOpacity style={styles.otpRow} activeOpacity={1} onPress={() => refCode.current?.focus()} accessibilityLabel="Code à 6 chiffres">
      {Array.from({ length: 6 }).map((_, i) => {
        const chiffre = code[i] || '';
        return (
          <View
            key={i}
            style={[styles.otpBox, code.length === i && styles.otpBoxFocused, chiffre !== '' && styles.otpBoxFilled]}
          >
            <Text style={styles.otpText}>{chiffre}</Text>
          </View>
        );
      })}
    </TouchableOpacity>
  );

  const etapeCode = () => (
    <View style={styles.stepWrapper}>
      <Text style={styles.modalTitle}>Vérification</Text>
      <Text style={styles.modalSubtitle}>
        Saisissez le code à 6 chiffres envoyé à <Text style={styles.modalHighlightText}>{email}</Text>.
      </Text>
      <View style={styles.otpContainer}>
        {casesCode()}
        <TextInput
          ref={refCode}
          style={styles.hiddenInput}
          value={code}
          onChangeText={(t) => {
            setCode(t.replace(/\D/g, '').slice(0, 6));
            setErreur('');
          }}
          keyboardType="number-pad"
          maxLength={6}
          caretHidden
          accessibilityLabel="Code reçu par email"
        />
      </View>
      <View style={styles.resendContainer}>
        {delaiRenvoi > 0 ? (
          <Text style={styles.resendText}>
            Renvoyer le code dans <Text style={styles.timerText}>{delaiRenvoi}s</Text>
          </Text>
        ) : (
          <TouchableOpacity onPress={() => envoyerCode(true)} activeOpacity={0.7} disabled={chargement}>
            <Text style={styles.resendLinkText}>Renvoyer le code</Text>
          </TouchableOpacity>
        )}
      </View>
      {messageErreur()}
      {bouton('Vérifier', verifierCode, code.length === 6)}
    </View>
  );

  const etapeNouveau = () => (
    <View style={styles.stepWrapper}>
      <Text style={styles.modalTitle}>Nouveau mot de passe</Text>
      <Text style={styles.modalSubtitle}>Choisissez un mot de passe que vous n'utilisez pas ailleurs.</Text>
      {champ('nouveau', 'Nouveau mot de passe', nouveau, setNouveau)}
      {regles()}
      {champ('confirmation', 'Confirmez le nouveau mot de passe', confirmation, setConfirmation)}
      {messageErreur()}
      {bouton('Changer le mot de passe', () => enregistrer({ code }), !!nouveau && !!confirmation)}
    </View>
  );

  const etapeSucces = () => (
    <View style={[styles.stepWrapper, styles.successWrapper]}>
      <View style={styles.successIconWrapper}>
        <Ionicons name="checkmark-circle" size={72} color={theme.colors.success || '#10B981'} />
      </View>
      <Text style={styles.modalTitle}>Mot de passe modifié</Text>
      <Text style={[styles.modalSubtitle, { textAlign: 'center', marginTop: 8 }]}>
        Utilisez-le à votre prochaine connexion. Vous restez connecté sur ce téléphone.
      </Text>
      <TouchableOpacity style={{ width: '100%', marginTop: 20 }} onPress={onClose} activeOpacity={0.9} accessibilityRole="button">
        <LinearGradient
          colors={[theme.colors.primary, '#3B82F6']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.modalBtnGradient}
        >
          <Text style={styles.modalButtonText}>Fermer</Text>
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );

  return (
    <AppBottomSheet visible={visible} onClose={onClose} snapPoints={['80%', '95%']}>
      <View style={{ minHeight: 320 }}>
        {etape !== 'succes' && (
          <TouchableOpacity
            style={{
              position: 'absolute',
              right: 0,
              top: 0,
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: '#F3F4F6',
              justifyContent: 'center',
              alignItems: 'center',
              zIndex: 10,
            }}
            onPress={onClose}
            disabled={chargement}
            accessibilityRole="button"
            accessibilityLabel="Fermer"
          >
            <Ionicons name="close" size={20} color={theme.colors.text} />
          </TouchableOpacity>
        )}

        <Animated.View style={[styles.modalStepContainer, { opacity: opacite, transform: [{ translateX: decalage }] }]}>
          {etape === 'actuel' && etapeActuel()}
          {etape === 'envoi' && etapeEnvoi()}
          {etape === 'code' && etapeCode()}
          {etape === 'nouveau' && etapeNouveau()}
          {etape === 'succes' && etapeSucces()}
        </Animated.View>
      </View>
    </AppBottomSheet>
  );
}
