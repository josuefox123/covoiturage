/**
 * Informations personnelles : photo, nom, numéro de téléphone et adresse email.
 *
 * - Le numéro et l'email sont vérifiés avant l'envoi (format, déjà utilisés).
 * - Changer le numéro ou l'email (vos identifiants de connexion et l'adresse qui
 *   reçoit les codes) demande le mot de passe actuel, comme chez Google.
 * - Les erreurs du serveur s'affichent sous le champ concerné.
 */
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getMediaUrl, appendFileToFormData } from '../../../../../utils/media';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { theme } from '../../../../../styles/theme';
import { styles } from '../styles';
import { AppBottomSheet } from '../../../../../components/AppBottomSheet';
import { CustomAlert } from '../../../../../utils/CustomAlert';
import { numeroInternational, numeroLisible, numeroValide } from '../../../telephone';

interface PersonalInfoModalProps {
  visible: boolean;
  onClose: () => void;
  user: any;
  authFetch: any;
  updateUser: (data: any) => void;
}

const EMAIL_VALIDE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normaliserEmail = (v: string) => (v || '').trim().toLowerCase();
/** Premier message d'une erreur de champ renvoyée par le serveur ({champ: ['message']}). */
const premier = (v: any): string => (Array.isArray(v) ? String(v[0] ?? '') : v ? String(v) : '');

export function PersonalInfoModal({
  visible,
  onClose,
  user,
  authFetch,
  updateUser,
}: PersonalInfoModalProps) {
  const [isSaving, setIsSaving] = useState(false);
  const [editFullName, setEditFullName] = useState(user?.full_name || '');
  const [editPhone, setEditPhone] = useState(numeroLisible(user?.phone || ''));
  const [editEmail, setEditEmail] = useState(user?.email || '');
  const [motDePasse, setMotDePasse] = useState('');
  const [voirMotDePasse, setVoirMotDePasse] = useState(false);
  const [nameError, setNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [motDePasseError, setMotDePasseError] = useState('');
  const [avatarUri, setAvatarUri] = useState<string | null>(user?.avatar || null);

  useEffect(() => {
    if (visible && user) {
      setEditFullName(user.full_name || '');
      setEditPhone(numeroLisible(user.phone || ''));
      setEditEmail(user.email || '');
      setAvatarUri(user.avatar || null);
      setMotDePasse('');
      setVoirMotDePasse(false);
      setNameError('');
      setEmailError('');
      setPhoneError('');
      setMotDePasseError('');
    }
    // Réinitialisé à chaque ouverture : pas à chaque mise à jour du profil pendant la saisie
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const telephone = numeroInternational(editPhone);
  const email = normaliserEmail(editEmail);
  const telephoneChange = !!telephone && telephone !== (user?.phone || '');
  const emailChange = email !== normaliserEmail(user?.email || '');
  // Ajouter un email à un compte qui n'en a pas ne demande pas de mot de passe (même règle que le serveur)
  const identifiantChange = telephoneChange || (emailChange && !!user?.email);
  const avatarChange = !!avatarUri && avatarUri !== user?.avatar;
  const nomChange = editFullName.trim() !== (user?.full_name || '').trim();
  const modifie = nomChange || telephoneChange || emailChange || avatarChange;

  const pickAvatar = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      CustomAlert.alert('Permission refusée', 'Vous devez autoriser l\'accès à votre caméra.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: false,
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      setAvatarUri(result.assets[0].uri);
    }
  };

  /** Format de l'email ; null s'il est bon. */
  const erreurFormatEmail = (): string | null => {
    if (!email) return 'L\'adresse email est obligatoire : elle sert à recevoir vos codes de sécurité.';
    if (!EMAIL_VALIDE.test(email)) return 'Adresse email invalide (exemple : nom@mail.com).';
    return null;
  };

  /** Format du numéro ; null s'il est bon. */
  const erreurFormatTelephone = (): string | null => {
    if (!telephone) return 'Le numéro de téléphone est obligatoire.';
    if (!numeroValide(telephone)) {
      return telephone.startsWith('+229')
        ? 'Numéro invalide : 10 chiffres au Bénin (ex. 01 61 00 00 99).'
        : 'Numéro invalide : vérifiez l\'indicatif et le nombre de chiffres.';
    }
    return null;
  };

  const handleEmailBlur = async () => {
    if (!emailChange) {
      setEmailError('');
      return;
    }
    const format = erreurFormatEmail();
    if (format) {
      setEmailError(format);
      return;
    }
    try {
      const data = await authFetch('/users/check_email/', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setEmailError(data?.exists ? 'Cette adresse email est déjà utilisée par un autre compte.' : '');
    } catch {
      // vérification impossible (réseau) : le serveur contrôlera à l'enregistrement
    }
  };

  const handlePhoneBlur = async () => {
    if (telephone) setEditPhone(numeroLisible(telephone));
    if (!telephoneChange) {
      setPhoneError('');
      return;
    }
    const format = erreurFormatTelephone();
    if (format) {
      setPhoneError(format);
      return;
    }
    try {
      const data = await authFetch('/users/check_phone/', {
        method: 'POST',
        body: JSON.stringify({ phone: telephone }),
      });
      setPhoneError(data?.exists ? 'Ce numéro est déjà associé à un autre compte.' : '');
    } catch {
      // le serveur contrôlera à l'enregistrement
    }
  };

  const handleSave = async () => {
    const erreurNom = editFullName.trim() ? '' : 'Le nom complet est obligatoire.';
    const erreurEmail = emailChange ? erreurFormatEmail() || emailError : '';
    const erreurTel = telephoneChange ? erreurFormatTelephone() || phoneError : '';
    const erreurMdp = identifiantChange && !motDePasse ? 'Saisissez votre mot de passe actuel pour confirmer.' : '';
    setNameError(erreurNom);
    setEmailError(erreurEmail || '');
    setPhoneError(erreurTel || '');
    setMotDePasseError(erreurMdp);
    if (erreurNom || erreurEmail || erreurTel || erreurMdp) return;

    setIsSaving(true);
    try {
      const formData = new FormData();
      formData.append('full_name', editFullName.trim());
      if (telephoneChange) formData.append('phone', telephone);
      if (emailChange) formData.append('email', email);
      if (identifiantChange) formData.append('current_password', motDePasse);
      if (avatarChange) {
        await appendFileToFormData(formData, 'avatar', avatarUri as string, 'avatar.jpg');
      }

      const res = await authFetch(`/users/${user.id}/`, {
        method: 'PATCH',
        body: formData,
      });

      // Valeurs enregistrées par le serveur (numéro normalisé, email en minuscules, URL de la photo)
      updateUser({
        full_name: res?.full_name ?? editFullName.trim(),
        email: res?.email ?? email,
        phone: res?.phone ?? (telephoneChange ? telephone : user.phone),
        avatar: res?.avatar ?? avatarUri,
      });

      const details: string[] = [];
      if (telephoneChange) details.push(`Connectez-vous désormais avec le ${numeroLisible(res?.phone ?? telephone)}.`);
      if (emailChange) details.push(`Vos codes de sécurité seront envoyés à ${res?.email ?? email}.`);
      CustomAlert.alert('Modifications enregistrées', details.join('\n') || 'Vos informations personnelles sont à jour.');
      onClose();
    } catch (e: any) {
      const data = e?.data || {};
      const champs = {
        nom: premier(data.full_name),
        email: premier(data.email),
        tel: premier(data.phone),
        mdp: premier(data.current_password),
      };
      if (champs.nom) setNameError(champs.nom);
      if (champs.email) setEmailError(champs.email);
      if (champs.tel) setPhoneError(champs.tel);
      if (champs.mdp) {
        setMotDePasseError(champs.mdp);
        setMotDePasse('');
      }
      if (!champs.nom && !champs.email && !champs.tel && !champs.mdp) {
        CustomAlert.alert('Modification impossible', data.error || data.detail || e?.message || 'Réessayez dans un instant.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const initials = editFullName
    ? editFullName.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase()
    : '?';

  const libelle = { fontSize: 13, fontWeight: '600' as const, color: theme.colors.textMuted, marginBottom: 6 };
  const actif = modifie && !isSaving;

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      snapPoints={['75%', '95%']}
      // La feuille monte quand l'encadré « mot de passe actuel » apparaît : il reste visible avec le bouton
      initialIndex={identifiantChange ? 1 : 0}
    >
      <View style={styles.modalHeader}>
        <Text style={styles.modalTitle}>Informations personnelles</Text>
      </View>

      <View style={{ flex: 1 }}>
        <TouchableOpacity onPress={pickAvatar} style={styles.modernAvatarPicker} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Changer la photo de profil">
          <View style={styles.avatarWrapper}>
            {avatarUri ? (
              <Image source={{ uri: getMediaUrl(avatarUri) }} style={styles.modernAvatar} resizeMode="cover" />
            ) : (
              <LinearGradient colors={[theme.colors.primaryLight, theme.colors.primary]} style={styles.modernAvatarPlaceholder}>
                <Ionicons name="person" size={40} color={theme.colors.white} />
                <Text style={styles.modernAvatarText}>{initials}</Text>
              </LinearGradient>
            )}
            <View style={styles.modernAvatarEditBadge}>
              <Ionicons name="camera" size={16} color={theme.colors.white} />
            </View>
          </View>
        </TouchableOpacity>

        <View style={{ marginBottom: 16 }}>
          <Text style={libelle}>Nom complet</Text>
          <View style={[styles.inputWrapper, nameError ? { borderColor: theme.colors.error } : null]}>
            <Ionicons name="person-outline" size={18} color={nameError ? theme.colors.error : theme.colors.primary} style={styles.inputIcon} />
            <TextInput
              style={styles.modalInputModern}
              placeholder="Votre nom complet"
              value={editFullName}
              onChangeText={(v) => {
                setEditFullName(v);
                setNameError('');
              }}
              accessibilityLabel="Nom complet"
              placeholderTextColor={theme.colors.textMuted}
            />
          </View>
          {nameError ? <Text style={styles.errorText}>{nameError}</Text> : null}
        </View>

        <View style={{ marginBottom: 16 }}>
          <Text style={libelle}>Numéro de téléphone</Text>
          <View style={[styles.inputWrapper, phoneError ? { borderColor: theme.colors.error } : null]}>
            <Ionicons name="call-outline" size={18} color={phoneError ? theme.colors.error : theme.colors.primary} style={styles.inputIcon} />
            <TextInput
              style={styles.modalInputModern}
              placeholder="+229 01 61 00 00 99"
              value={editPhone}
              onChangeText={(v) => {
                setEditPhone(v);
                setPhoneError('');
              }}
              onBlur={handlePhoneBlur}
              keyboardType="phone-pad"
              accessibilityLabel="Numéro de téléphone"
              placeholderTextColor={theme.colors.textMuted}
            />
          </View>
          {phoneError ? <Text style={styles.errorText}>{phoneError}</Text> : null}
        </View>

        <View style={{ marginBottom: 16 }}>
          <Text style={libelle}>Adresse email</Text>
          <View style={[styles.inputWrapper, emailError ? { borderColor: theme.colors.error } : null]}>
            <Ionicons name="mail-outline" size={18} color={emailError ? theme.colors.error : theme.colors.primary} style={styles.inputIcon} />
            <TextInput
              style={styles.modalInputModern}
              placeholder="nom@mail.com"
              value={editEmail}
              onChangeText={(v) => {
                setEditEmail(v);
                setEmailError('');
              }}
              onBlur={handleEmailBlur}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              accessibilityLabel="Adresse email"
              placeholderTextColor={theme.colors.textMuted}
            />
          </View>
          {emailError ? <Text style={styles.errorText}>{emailError}</Text> : null}
        </View>

        {identifiantChange ? (
          <View
            style={{
              marginBottom: 16,
              padding: 14,
              borderRadius: 16,
              backgroundColor: theme.colors.primaryLight,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6, gap: 8 }}>
              <Ionicons name="shield-checkmark" size={18} color={theme.colors.primary} />
              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.colors.text }}>Confirmez que c'est bien vous</Text>
            </View>
            <Text style={{ fontSize: 13, color: theme.colors.text, lineHeight: 19, marginBottom: 10 }}>
              {telephoneChange && emailChange && user?.email
                ? 'Votre numéro et votre email servent à vous connecter et à recevoir vos codes. '
                : telephoneChange
                ? 'Votre numéro sert à vous connecter. '
                : 'Votre email reçoit vos codes de sécurité. '}
              Saisissez votre mot de passe actuel pour les changer.
            </Text>
            <View style={[styles.inputWrapper, { marginBottom: 0 }, motDePasseError ? { borderColor: theme.colors.error } : null]}>
              <Ionicons name="lock-closed-outline" size={18} color={motDePasseError ? theme.colors.error : theme.colors.primary} style={styles.inputIcon} />
              <TextInput
                style={styles.modalInputModern}
                placeholder="Mot de passe actuel"
                value={motDePasse}
                onChangeText={(v) => {
                  setMotDePasse(v);
                  setMotDePasseError('');
                }}
                secureTextEntry={!voirMotDePasse}
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel="Mot de passe actuel"
                placeholderTextColor={theme.colors.textMuted}
              />
              <TouchableOpacity
                onPress={() => setVoirMotDePasse(!voirMotDePasse)}
                style={{ padding: 8 }}
                accessibilityRole="button"
                accessibilityLabel={voirMotDePasse ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              >
                <Ionicons name={voirMotDePasse ? 'eye-off-outline' : 'eye-outline'} size={18} color={theme.colors.textMuted} />
              </TouchableOpacity>
            </View>
            {motDePasseError ? <Text style={[styles.errorText, { marginTop: 6, marginBottom: 0 }]}>{motDePasseError}</Text> : null}
          </View>
        ) : null}

        <TouchableOpacity
          onPress={handleSave}
          disabled={!actif}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Enregistrer"
          accessibilityState={{ disabled: !actif }}
        >
          <LinearGradient
            colors={modifie ? [theme.colors.primary, '#3B82F6'] : [theme.colors.border, theme.colors.border]}
            style={styles.modalBtnGradient}
          >
            {isSaving ? (
              <ActivityIndicator color={theme.colors.white} />
            ) : (
              <>
                <Ionicons name="checkmark-circle" size={20} color={modifie ? theme.colors.white : theme.colors.textMuted} />
                <Text style={[styles.modalBtnSaveText, !modifie && { color: theme.colors.textMuted }]}>Enregistrer</Text>
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </AppBottomSheet>
  );
}
