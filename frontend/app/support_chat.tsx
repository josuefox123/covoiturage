/**
 * ==============================================================
 * Fichier : support_chat.tsx
 *
 * Description :
 * Discussion avec le support client Zemy. On peut écrire, envoyer une
 * photo (galerie ou appareil photo, avec légende) et partager sa
 * position, comme sur WhatsApp. Les messages envoyés s'affichent tout
 * de suite ; en cas d'échec, « Réessayer » sur le message.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, Keyboard, KeyboardEvent, Platform, Pressable, StyleSheet, Text, View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../src/context/AuthContext';
import { useBadges } from '../src/context/BadgeContext';
import { appendFileToFormData, getMediaUrl } from '../src/utils/media';
import { CustomAlert } from '../src/utils/CustomAlert';
import {
  avecJours, BarreSaisie, BulleMessage, ElementDiscussion, MessageAffiche, SeparateurJour,
} from '../src/features/messagerie/Discussion';
import FeuilleJointe from '../src/features/messagerie/FeuilleJointe';
import FenetrePhoto from '../src/features/messagerie/FenetrePhoto';
import FenetrePosition from '../src/features/messagerie/FenetrePosition';
import { PositionPartagee } from '../src/features/messagerie/position';

interface MessageServeur {
  id: string;
  sender: string;
  sender_details?: { id: string; full_name?: string };
  content: string;
  message_type: MessageAffiche['type'];
  attachment_url: string | null;
  location_lat: number | null;
  location_lng: number | null;
  is_read: boolean;
  created_at: string;
}

/** Ce qu'il faut renvoyer au serveur pour retenter un envoi échoué. */
type Envoi =
  | { genre: 'texte'; contenu: string }
  | { genre: 'photo'; uri: string; legende: string }
  | { genre: 'position'; position: PositionPartagee };

type MessageLocal = MessageAffiche & { envoi: Envoi };

const NOM_SUPPORT = 'Support Zemy';

export default function SupportChatScreen() {
  const router = useRouter();
  const { user, authFetch } = useAuth();
  const { refresh: rafraichirBadges } = useBadges();
  const insets = useSafeAreaInsets();
  const listeRef = useRef<FlatList<ElementDiscussion>>(null);
  const sondageRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageServeur[]>([]);
  const [locaux, setLocaux] = useState<MessageLocal[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreurInit, setErreurInit] = useState<string | null>(null);
  const [texte, setTexte] = useState('');
  const [hauteurClavier, setHauteurClavier] = useState(0);
  const [menuJoindre, setMenuJoindre] = useState(false);
  const [photoChoisie, setPhotoChoisie] = useState<string | null>(null);
  const [choixPosition, setChoixPosition] = useState(false);

  // Hauteur du clavier (le plus fiable sur Android)
  useEffect(() => {
    const ouvert = Keyboard.addListener(Platform.OS === 'android' ? 'keyboardDidShow' : 'keyboardWillShow', (e: KeyboardEvent) => {
      setHauteurClavier(e.endCoordinates.height);
      setTimeout(() => listeRef.current?.scrollToEnd({ animated: true }), 100);
    });
    const ferme = Keyboard.addListener(Platform.OS === 'android' ? 'keyboardDidHide' : 'keyboardWillHide', () => setHauteurClavier(0));
    return () => { ouvert.remove(); ferme.remove(); };
  }, []);

  const chargerMessages = useCallback(async (convId: string) => {
    try {
      const data = await authFetch(`/messages/?conversation=${convId}`);
      const liste: MessageServeur[] = Array.isArray(data) ? data : (data?.results || []);
      setMessages([...liste].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()));
      // Les réponses du support sont lues puisque l'écran est ouvert
      if (liste.some((m) => !m.is_read && String(m.sender_details?.id || m.sender) !== String(user?.id))) {
        authFetch(`/messages/${convId}/mark-read/`, { method: 'POST' }).catch(() => {});
      }
    } catch {
      // erreurs de rafraîchissement silencieuses
    }
  }, [authFetch, user?.id]);

  const demarrer = useCallback(async () => {
    setChargement(true);
    setErreurInit(null);
    try {
      const conv = await authFetch('/conversations/support-chat/');
      setConversationId(conv.id);
      await chargerMessages(conv.id);
      if (sondageRef.current) clearInterval(sondageRef.current);
      sondageRef.current = setInterval(() => chargerMessages(conv.id), 5000);
    } catch (e: any) {
      setErreurInit(e?.message || 'Impossible de joindre le support pour le moment.');
    } finally {
      setChargement(false);
    }
  }, [authFetch, chargerMessages]);

  useEffect(() => {
    demarrer();
    return () => {
      if (sondageRef.current) clearInterval(sondageRef.current);
      rafraichirBadges?.();
    };
  }, []);

  // ── Envoi (texte, photo, position) avec affichage immédiat ───────────────
  const envoyer = useCallback(async (envoi: Envoi, idLocal?: string) => {
    if (!conversationId) return;
    const id = idLocal || `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const base: MessageLocal = {
      id, estMoi: true, creeLe: new Date().toISOString(), etatLocal: 'envoi', envoi,
      type: envoi.genre === 'photo' ? 'image' : envoi.genre === 'position' ? 'location' : 'text',
      contenu: envoi.genre === 'texte' ? envoi.contenu : envoi.genre === 'photo' ? envoi.legende : (envoi.position.adresse || ''),
      fichier: envoi.genre === 'photo' ? envoi.uri : null,
      lat: envoi.genre === 'position' ? envoi.position.lat : null,
      lng: envoi.genre === 'position' ? envoi.position.lng : null,
    };
    setLocaux((l) => [...l.filter((m) => m.id !== id), base]);
    setTimeout(() => listeRef.current?.scrollToEnd({ animated: true }), 120);

    try {
      if (envoi.genre === 'photo') {
        const formulaire = new FormData();
        formulaire.append('conversation', String(conversationId));
        formulaire.append('content', envoi.legende);
        formulaire.append('message_type', 'image');
        await appendFileToFormData(formulaire, 'attachment', envoi.uri, 'photo.jpg');
        await authFetch('/messages/', { method: 'POST', body: formulaire });
      } else if (envoi.genre === 'position') {
        await authFetch('/messages/', {
          method: 'POST',
          body: JSON.stringify({
            conversation: conversationId, message_type: 'location',
            content: envoi.position.adresse || 'Position partagée',
            location_lat: Number(envoi.position.lat.toFixed(6)), location_lng: Number(envoi.position.lng.toFixed(6)),
          }),
        });
      } else {
        await authFetch('/messages/', {
          method: 'POST',
          body: JSON.stringify({ conversation: conversationId, content: envoi.contenu, message_type: 'text' }),
        });
      }
      await chargerMessages(conversationId);
      setLocaux((l) => l.filter((m) => m.id !== id));
    } catch (e: any) {
      setLocaux((l) => l.map((m) => (m.id === id ? { ...m, etatLocal: 'echec' } : m)));
      if (e?.message && !/network|réseau|fetch/i.test(e.message)) {
        CustomAlert.alert('Message non envoyé', e.message);
      }
    }
  }, [conversationId, authFetch, chargerMessages]);

  const envoyerTexte = () => {
    const contenu = texte.trim();
    if (!contenu) return;
    setTexte('');
    envoyer({ genre: 'texte', contenu });
  };

  const reessayer = useCallback((m: MessageAffiche) => {
    const local = locaux.find((x) => x.id === m.id);
    if (local) envoyer(local.envoi, local.id);
  }, [locaux, envoyer]);

  // ── Choix d'une photo ───────────────────────────────────────────────────
  const choisirPhoto = useCallback(async (source: 'galerie' | 'camera') => {
    const permission = source === 'galerie'
      ? await ImagePicker.requestMediaLibraryPermissionsAsync()
      : await ImagePicker.requestCameraPermissionsAsync();
    if (permission.status !== 'granted') {
      CustomAlert.alert(
        'Accès refusé',
        source === 'galerie'
          ? 'Autorisez Zemy à accéder à vos photos pour en envoyer une.'
          : "Autorisez Zemy à utiliser l'appareil photo pour prendre une photo.",
      );
      return;
    }
    const resultat = source === 'galerie'
      ? await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 })
      : await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (!resultat.canceled && resultat.assets?.[0]?.uri) {
      setPhotoChoisie(resultat.assets[0].uri);
    }
  }, []);

  // ── Affichage ─────────────────────────────────────────────────────────────
  const elements = useMemo(() => {
    const monId = String(user?.id || '');
    const serveur: MessageAffiche[] = messages.map((m) => {
      const estMoi = monId !== '' && String(m.sender_details?.id || m.sender) === monId;
      return {
        id: String(m.id), type: m.message_type || 'text', contenu: m.content || '', creeLe: m.created_at,
        estMoi, lu: m.is_read, lat: m.location_lat, lng: m.location_lng,
        fichier: getMediaUrl(m.attachment_url) || null,
        expediteur: estMoi ? null : NOM_SUPPORT,
      };
    });
    return avecJours([...serveur, ...locaux]);
  }, [messages, locaux, user?.id]);

  // Toujours afficher le dernier message (ouverture, nouvel envoi, nouvelle réponse)
  const nbElements = elements.length;
  useEffect(() => {
    if (!nbElements) return;
    const t = setTimeout(() => listeRef.current?.scrollToEnd({ animated: true }), 250);
    return () => clearTimeout(t);
  }, [nbElements]);

  if (chargement) {
    return (
      <SafeAreaView style={styles.centre}>
        <ActivityIndicator size="large" color="#2563EB" />
        <Text style={styles.chargementTexte}>Connexion au support…</Text>
      </SafeAreaView>
    );
  }

  if (erreurInit) {
    return (
      <SafeAreaView style={[styles.centre, { paddingHorizontal: 28 }]}>
        <Ionicons name="cloud-offline-outline" size={56} color="#94A3B8" />
        <Text style={styles.erreurTitre}>Support injoignable</Text>
        <Text style={styles.erreurTexte}>{erreurInit}</Text>
        <Pressable style={styles.bouton} onPress={demarrer} accessibilityRole="button">
          <Text style={styles.boutonTexte}>Réessayer</Text>
        </Pressable>
        <Pressable style={{ marginTop: 14, padding: 8 }} onPress={() => router.back()} accessibilityRole="button">
          <Text style={styles.retour}>Retour</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <View style={[styles.ecran, { paddingTop: insets.top }]}>
      {/* En-tête */}
      <View style={styles.entete}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.retourBouton} accessibilityRole="button" accessibilityLabel="Retour">
          <Ionicons name="arrow-back" size={24} color="#0F172A" />
        </Pressable>
        <View style={styles.avatar}>
          <Ionicons name="headset" size={20} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.enteteTitre}>{NOM_SUPPORT}</Text>
          <Text style={styles.enteteSousTitre} numberOfLines={1}>Notre équipe vous répond ici</Text>
        </View>
      </View>

      <FlatList
        ref={listeRef}
        data={elements}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) =>
          item.genre === 'jour'
            ? <SeparateurJour libelle={item.libelle} />
            : <BulleMessage m={item.message} suiteDuPrecedent={item.suiteDuPrecedent} onReessayer={reessayer} />
        }
        contentContainerStyle={styles.liste}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => listeRef.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={
          <View style={styles.accueil}>
            <View style={styles.accueilIcone}>
              <Ionicons name="headset" size={30} color="#2563EB" />
            </View>
            <Text style={styles.accueilTitre}>Comment pouvons-nous vous aider ?</Text>
            <Text style={styles.accueilTexte}>
              Décrivez votre souci : un trajet, un paiement, un retrait… Vous pouvez joindre une photo
              (reçu, capture d’écran) ou votre position avec le bouton +.
            </Text>
          </View>
        }
      />

      <BarreSaisie
        valeur={texte}
        onChange={setTexte}
        onEnvoyer={envoyerTexte}
        paddingBas={hauteurClavier > 0 ? hauteurClavier + 8 : Math.max(insets.bottom, 10)}
        boutonGauche={{ icone: 'add', libelle: 'Joindre une photo ou votre position', onPress: () => setMenuJoindre(true) }}
      />

      <FeuilleJointe
        visible={menuJoindre}
        onFermer={() => setMenuJoindre(false)}
        options={[
          { cle: 'galerie', libelle: 'Galerie', icone: 'images', couleur: '#7C3AED', onPress: () => choisirPhoto('galerie') },
          { cle: 'camera', libelle: 'Appareil photo', icone: 'camera', couleur: '#E11D48', onPress: () => choisirPhoto('camera') },
          { cle: 'position', libelle: 'Position', icone: 'location', couleur: '#16A34A', onPress: () => setChoixPosition(true) },
        ]}
      />
      <FenetrePhoto
        uri={photoChoisie}
        onFermer={() => setPhotoChoisie(null)}
        onEnvoyer={(legende) => {
          const uri = photoChoisie;
          setPhotoChoisie(null);
          if (uri) envoyer({ genre: 'photo', uri, legende });
        }}
      />
      <FenetrePosition
        visible={choixPosition}
        onFermer={() => setChoixPosition(false)}
        onEnvoyer={(position) => {
          setChoixPosition(false);
          envoyer({ genre: 'position', position });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: '#EEF2F7' },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F8FAFC' },
  chargementTexte: { marginTop: 12, color: '#667089', fontSize: 14 },
  erreurTitre: { fontSize: 18, fontWeight: '800', color: '#0F172A', marginTop: 14 },
  erreurTexte: { fontSize: 14, lineHeight: 20, color: '#475569', textAlign: 'center', marginTop: 6 },
  bouton: { marginTop: 22, backgroundColor: '#2563EB', paddingHorizontal: 26, paddingVertical: 13, borderRadius: 14 },
  boutonTexte: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  retour: { color: '#667089', fontSize: 14, fontWeight: '600' },

  entete: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10,
    backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E7ECF3',
  },
  retourBouton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center' },
  enteteTitre: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  enteteSousTitre: { fontSize: 12, color: '#667089', marginTop: 1 },

  liste: { paddingVertical: 10, flexGrow: 1 },
  accueil: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingVertical: 40 },
  accueilIcone: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  accueilTitre: { fontSize: 17, fontWeight: '800', color: '#0F172A', textAlign: 'center' },
  accueilTexte: { fontSize: 14, lineHeight: 21, color: '#475569', textAlign: 'center', marginTop: 6 },
});
