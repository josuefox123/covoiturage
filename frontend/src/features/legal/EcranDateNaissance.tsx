/**
 * ==============================================================
 * Fichier : EcranDateNaissance.tsx
 *
 * Description :
 * Écran « Votre date de naissance », présenté aux comptes créés avant que
 * la date soit demandée à l'inscription. Il faut la renseigner pour
 * continuer (18 ans minimum, article 3 des CGU). Mise en page inspirée de
 * l'étape « Informations générales » de la création d'un compte Google.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../../theme';
import ChampDateNaissance from './ChampDateNaissance';
import { lireDateNaissance, SAISIE_VIDE, SaisieDate } from './dateNaissance';

interface Props {
  /** Enregistre la date (AAAA-MM-JJ) ; rejette avec le message du serveur en cas de refus. */
  onValider: (iso: string) => Promise<void>;
  onDeconnexion: () => void;
}

export default function EcranDateNaissance({ onValider, onDeconnexion }: Props) {
  const insets = useSafeAreaInsets();
  const [saisie, setSaisie] = useState<SaisieDate>(SAISIE_VIDE);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [pourquoi, setPourquoi] = useState(false);

  const changer = (valeur: SaisieDate) => {
    setSaisie(valeur);
    if (erreur) setErreur(null);
  };

  const suivant = async () => {
    if (envoi) return;
    const lu = lireDateNaissance(saisie);
    if (!lu.iso) {
      setErreur(lu.erreur ?? 'Indiquez votre date de naissance complète.');
      return;
    }
    setEnvoi(true);
    try {
      await onValider(lu.iso);
    } catch (e: any) {
      setErreur(e?.message || "La date n'a pas pu être enregistrée. Vérifiez votre connexion et réessayez.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.ecran} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.contenu, { paddingTop: insets.top + 20 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Image
          source={require('../../../assets/images/logozemy.png')}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="Zemy"
        />
        <Text style={styles.titre} accessibilityRole="header">Votre date de naissance</Text>
        <Text style={styles.chapo}>
          Zemy est réservé aux personnes de 18 ans ou plus. Indiquez votre date de naissance pour continuer.
        </Text>

        <View style={styles.champ}>
          <ChampDateNaissance valeur={saisie} onChange={changer} erreur={erreur} />
        </View>

        <Pressable
          onPress={() => setPourquoi(!pourquoi)}
          style={styles.lienPourquoi}
          accessibilityRole="button"
          accessibilityState={{ expanded: pourquoi }}
        >
          <Text style={styles.texteLien}>Pourquoi cette question ?</Text>
          <Ionicons name={pourquoi ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.primary} />
        </Pressable>
        {pourquoi && (
          <Text style={styles.explication}>
            Nos conditions générales d'utilisation (article 3) réservent les comptes Zemy aux adultes. Votre date de
            naissance n'est jamais montrée aux autres utilisateurs : seule l'équipe Zemy peut la voir. Une fois
            enregistrée, elle ne se corrige qu'en contactant le support.
          </Text>
        )}
      </ScrollView>

      <View style={[styles.barre, { paddingBottom: insets.bottom + 12 }]}>
        <Pressable onPress={onDeconnexion} disabled={envoi} style={styles.boutonTexte} accessibilityRole="button" hitSlop={6}>
          <Text style={styles.texteSecondaire}>Se déconnecter</Text>
        </Pressable>
        <Pressable
          onPress={suivant}
          disabled={envoi}
          style={({ pressed }) => [styles.pilule, pressed && styles.presse]}
          accessibilityRole="button"
          accessibilityState={{ busy: envoi }}
        >
          {envoi ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.textePilule}>Suivant</Text>}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ecran: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  contenu: {
    paddingHorizontal: 24,
    paddingBottom: 28,
  },
  logo: {
    width: 83,
    height: 30,
    marginBottom: 28,
  },
  titre: {
    fontSize: 28,
    lineHeight: 35,
    fontWeight: '800',
    color: theme.colors.ink,
  },
  chapo: {
    marginTop: 12,
    fontSize: 16,
    lineHeight: 24,
    color: theme.colors.textLight,
  },
  champ: {
    marginTop: 32,
  },
  lienPourquoi: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 22,
    paddingVertical: 6,
  },
  texteLien: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  explication: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 21,
    color: theme.colors.textLight,
  },
  barre: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    backgroundColor: '#FFFFFF',
  },
  boutonTexte: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 8,
    marginLeft: -8,
  },
  texteSecondaire: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  pilule: {
    minWidth: 132,
    height: 48,
    paddingHorizontal: 26,
    borderRadius: 24,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textePilule: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  presse: {
    opacity: 0.8,
  },
});
