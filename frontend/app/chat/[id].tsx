/**
 * ==============================================================
 * Fichier : chat/[id].tsx
 *
 * Description :
 * Discussion entre passager et conducteur d'un trajet : messages texte
 * et partage de position uniquement (pas de photo). Temps réel par
 * WebSocket, avec relecture régulière pour ne rien manquer.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  StyleSheet, Text, View, FlatList, TextInput,
  TouchableOpacity, KeyboardAvoidingView, Platform, ActivityIndicator,
  Image, Linking
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { theme } from '../../src/styles/theme';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../src/context/AuthContext';
import { WebSocketService, buildWsUrl, WSMessage } from '../../src/services/websocketService';
import { API_URL } from '../../src/services/api';
import { getMediaUrl } from '../../src/utils/media';
import { CustomAlert } from '../../src/utils/CustomAlert';
import { avecJours, BarreSaisie, BulleMessage, ElementDiscussion, MessageAffiche, SeparateurJour } from '../../src/features/messagerie/Discussion';
import FenetrePosition from '../../src/features/messagerie/FenetrePosition';
import { PositionPartagee } from '../../src/features/messagerie/position';
import { nomLieu } from '@/src/utils/lieu';

/**
 * Composant ChatScreen.
 *
 * Responsabilités :
 * - Affichage et gestion de l'état lié à ChatScreen.
 */
export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, token, authFetch } = useAuth();

  const flatListRef = useRef<FlatList>(null);
  const wsRef = useRef<WebSocketService | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [conversation, setConversation] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [inputText, setInputText] = useState('');
  const [showWarning, setShowWarning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [sending, setSending] = useState(false);
  const [choixPosition, setChoixPosition] = useState(false);


  // Numéro de téléphone regex Bénin
  const PHONE_REGEX = /(\+229|00229)?\s?\d{2}\s?\d{2}\s?\d{2}\s?\d{2}/g;

  // ── Chargement initial des données (REST) ─────────────────────────────
  const fetchChatData = useCallback(async () => {
    try {
      setLoading(true);
      const convData = await authFetch(`/conversations/${id}/`);
      setConversation(convData);

      // Charger l'historique des messages via REST (une seule fois)
      const msgsData = await authFetch(`/messages/?conversation=${id}`);
      const msgsList = Array.isArray(msgsData) ? msgsData : (msgsData?.results || []);
      const sorted = [...msgsList].sort(
        (a: any, b: any) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
      setMessages(sorted);

      // Marquer comme lus
      await authFetch(`/messages/${id}/mark-read/`, { method: 'POST' }).catch(() => {});
    } catch (error) {
      console.error('Erreur chargement conversation:', error);
    } finally {
      setLoading(false);
    }
  }, [id, authFetch]);

  // ── Connexion WebSocket ───────────────────────────────────────────────
  useEffect(() => {
    if (!id || !token) return;

    // Charger les données puis connecter le WebSocket
    fetchChatData().then(() => {
      const wsUrl = buildWsUrl(API_URL, id);
      const ws = new WebSocketService(wsUrl, token);
      wsRef.current = ws;

      ws.onOpen = () => {
        setWsConnected(true);
      };

      ws.onClose = () => {
        setWsConnected(false);
      };

      ws.onError = () => {
        setWsConnected(false);
        console.warn('[Chat] WebSocket erreur');
      };

      ws.onReconnecting = (attempt) => {
      };

      ws.onMessage = (msg: WSMessage) => {
        if (msg.type === 'message' && msg.message) {
          // Ajouter le nouveau message en temps réel
          setMessages(prev => {
            // Éviter les doublons (si le message existe déjà, ne pas l'ajouter)
            if (prev.some(m => m.id === msg.message!.id)) return prev;
            return [...prev, msg.message!];
          });
          // Scroller vers le bas
          setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
          // Marquer comme lu (on est dans la conversation)
          ws.sendReadReceipt();
        } else if (msg.type === 'typing') {
          if (msg.user_id !== user?.id) {
            setPartnerTyping(msg.is_typing ?? false);
            // Auto-effacer l'indicateur après 3 secondes
            if (msg.is_typing) {
              setTimeout(() => setPartnerTyping(false), 3000);
            }
          }
        } else if (msg.type === 'read') {
          // Mise à jour des indicateurs de lecture si nécessaire
        }
      };

      ws.connect();
    });

    return () => {
      // Nettoyage : déconnecter le WebSocket
      wsRef.current?.disconnect();
      wsRef.current = null;
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, [id, token]);

  // ── Polling de repli (HTTP REST) si le WebSocket est déconnecté ─────────
  useEffect(() => {
    if (!id) return;

    const interval = setInterval(async () => {
      try {
        const msgsData = await authFetch(`/messages/?conversation=${id}`);
        const msgsList = Array.isArray(msgsData) ? msgsData : (msgsData?.results || []);
        const sorted = [...msgsList].sort(
          (a: any, b: any) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );
        
        setMessages(prev => {
          if (sorted.length !== prev.length || sorted.some((m, idx) => !prev[idx] || prev[idx].id !== m.id)) {
            // Marquer comme lus car l'utilisateur est actif sur l'écran
            authFetch(`/messages/${id}/mark-read/`, { method: 'POST' }).catch(() => {});
            // Scroller vers le bas si un nouveau message arrive
            setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
            return sorted;
          }
          return prev;
        });
      } catch (error) {
        console.error('[Chat] Erreur lors du polling de messages:', error);
      }
    }, wsConnected ? 12000 : 4000);

    return () => clearInterval(interval);
  }, [id, wsConnected, authFetch]);

  // ── Gestion de l'input ────────────────────────────────────────────────
  const handleInputChange = (text: string) => {
    setInputText(text);
    PHONE_REGEX.lastIndex = 0;
    setShowWarning(PHONE_REGEX.test(text));

    // Envoyer l'indicateur "en train d'écrire"
    if (wsRef.current?.isConnected) {
      wsRef.current.sendTyping(true);
      // Stopper l'indicateur après 2 secondes d'inactivité
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => {
        wsRef.current?.sendTyping(false);
      }, 2000);
    }
  };

  // ── Envoi d'un message ────────────────────────────────────────────────
  const handleSend = async () => {
    if (!inputText.trim()) return;

    PHONE_REGEX.lastIndex = 0;
    if (PHONE_REGEX.test(inputText)) {
      setShowWarning(true);
      return;
    }

    const content = inputText.trim();
    setInputText('');
    setShowWarning(false);

    // Arrêter l'indicateur de frappe
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    wsRef.current?.sendTyping(false);

    if (wsRef.current?.isConnected) {
      // Envoi via WebSocket (temps réel)
      wsRef.current.sendMessage(content);
    } else {
      // Fallback REST si WebSocket déconnecté
      setSending(true);
      try {
        const newMsg = await authFetch('/messages/', {
          method: 'POST',
          body: JSON.stringify({ conversation: id, content }),
        });
        setMessages(prev => (prev.some(m => m.id === newMsg?.id) ? prev : [...prev, newMsg]));
        setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 300);
      } catch (error) {
        console.error('[Chat] Erreur envoi REST:', error);
        setInputText(content); // Restaurer le message en cas d'erreur
      } finally {
        setSending(false);
      }
    }
  };


  // ── Envoi de la position (comme WhatsApp) ───────────────────────────
  const envoyerPosition = async (position: PositionPartagee) => {
    setChoixPosition(false);
    setSending(true);
    try {
      const nouveau = await authFetch('/messages/', {
        method: 'POST',
        body: JSON.stringify({
          conversation: id,
          message_type: 'location',
          content: position.adresse || 'Position partagée',
          location_lat: Number(position.lat.toFixed(6)),
          location_lng: Number(position.lng.toFixed(6)),
        }),
      });
      if (nouveau?.id) {
        setMessages(prev => (prev.some(m => m.id === nouveau.id) ? prev : [...prev, nouveau]));
        setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 200);
      }
    } catch (e: any) {
      CustomAlert.alert('Position non envoyée', e?.message || 'Vérifiez votre connexion puis réessayez.');
    } finally {
      setSending(false);
    }
  };

  // ── Rendu des messages ────────────────────────────────────────────────
  const isSystemMessage = (item: any) => item.content?.startsWith('Bienvenue dans votre espace') || item.content?.startsWith('🤝');

  const otherUser = conversation?.participant_1_details?.id === user?.id
    ? conversation?.participant_2_details
    : conversation?.participant_1_details;
  const partnerName = otherUser?.full_name || 'Utilisateur';
  const partnerInitials = partnerName.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase();
  const rideInfo = conversation?.ride_details || null;
  const isPassenger = conversation?.ride_details?.driver !== user?.id && conversation?.ride_details?.driver_details?.id !== user?.id;

  // Messages du serveur → bulles (séparateurs de jour, messages groupés)
  const elements = useMemo(() => {
    const monId = String(user?.id || '');
    const affiches: (MessageAffiche & { systeme?: boolean })[] = messages
      .filter((m: any) => m && m.id)
      .map((m: any) => ({
        id: String(m.id),
        type: m.message_type || 'text',
        contenu: m.content || '',
        creeLe: m.created_at,
        estMoi: monId !== '' && String(m.sender_details?.id || m.sender) === monId,
        lu: !!m.is_read,
        lat: m.location_lat,
        lng: m.location_lng,
        fichier: getMediaUrl(m.attachment_url) || null,
        systeme: isSystemMessage(m),
      }));
    return avecJours(affiches);
  }, [messages, user?.id]);

  const renderMessage = useCallback(({ item }: { item: ElementDiscussion }) => {
    if (item.genre === 'jour') return <SeparateurJour libelle={item.libelle} />;
    if ((item.message as any).systeme) {
      return (
        <View style={styles.systemMsgContainer}>
          <View style={styles.systemMsgBubble}>
            <Text style={styles.systemMsgText}>{item.message.contenu}</Text>
          </View>
        </View>
      );
    }
    return <BulleMessage m={item.message} suiteDuPrecedent={item.suiteDuPrecedent} />;
  }, []);

  if (loading || !conversation) {
    return (
      <SafeAreaView style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </SafeAreaView>
    );
  }


  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
        </TouchableOpacity>

        <View style={styles.headerUser}>
          <View style={{ position: 'relative' }}>
            {otherUser?.avatar ? (
              <Image source={{ uri: getMediaUrl(otherUser.avatar) }} style={styles.avatarMiniImage} />
            ) : (
              <View style={styles.avatarMini}>
                <Text style={styles.avatarMiniText}>{partnerInitials}</Text>
              </View>
            )}
            <View style={[
              styles.onlineMiniDot,
              { backgroundColor: otherUser?.is_online ? '#22C55E' : '#9CA3AF' }
            ]} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerName} numberOfLines={1}>{partnerName}</Text>
            {(conversation?.booking_details || rideInfo) && (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[styles.rideInfoText, { flexShrink: 1 }]} numberOfLines={1}>
                  {nomLieu(conversation?.booking_details?.departure_location || rideInfo?.departure_location, { court: true })}
                </Text>
                <Ionicons name="arrow-forward" size={10} color="#6B7280" style={{ marginHorizontal: 3 }} />
                <Text style={[styles.rideInfoText, { flexShrink: 1 }]} numberOfLines={1}>
                  {nomLieu(conversation?.booking_details?.arrival_location || rideInfo?.arrival_location, { court: true })}
                </Text>
                <Text style={styles.rideInfoText}>
                  {` • ${otherUser?.is_online ? 'En ligne' : 'Hors ligne'}`}
                </Text>
              </View>
            )}
          </View>
        </View>

        {otherUser?.phone && (
          <TouchableOpacity 
            style={[
              styles.callButton,
              ['cancelled', 'rejected', 'expired', 'payment_failed'].includes(conversation?.booking_details?.status) && styles.disabledCallButton
            ]} 
            onPress={() => {
              if (!['cancelled', 'rejected', 'expired', 'payment_failed'].includes(conversation?.booking_details?.status)) {
                Linking.openURL(`tel:${otherUser.phone}`);
              }
            }}
            disabled={['cancelled', 'rejected', 'expired', 'payment_failed'].includes(conversation?.booking_details?.status)}
            activeOpacity={0.7}
          >
            <Ionicons 
              name="call" 
              size={18} 
              color={
                ['cancelled', 'rejected', 'expired', 'payment_failed'].includes(conversation?.booking_details?.status)
                  ? '#94A3B8'
                  : theme.colors.primary
              } 
            />
          </TouchableOpacity>
        )}
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
        style={{ flex: 1 }}
      >
        <FlatList
          ref={flatListRef}
          data={elements}
          renderItem={renderMessage}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.messagesList}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          initialNumToRender={15}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          ListEmptyComponent={
            <View style={styles.emptyChat}>
              <Ionicons name="chatbubbles-outline" size={40} color={theme.colors.textMuted} />
              <Text style={styles.emptyChatText}>Aucun message pour l’instant</Text>
              <Text style={styles.emptyChatSub}>Écrivez au conducteur ou envoyez votre position pour qu’il vous retrouve.</Text>
            </View>
          }
          ListFooterComponent={
            partnerTyping ? (
              <View style={styles.typingContainer}>
                <View style={styles.avatarMini}>
                  <Text style={styles.avatarMiniText}>{partnerInitials}</Text>
                </View>
                <View style={styles.typingBubble}>
                  <Text style={styles.typingDots}>···</Text>
                </View>
              </View>
            ) : undefined
          }
        />

        {/* Blocage du chat et infos de remboursement si la réservation est annulée */}
        {['cancelled', 'rejected', 'expired', 'payment_failed'].includes(conversation?.booking_details?.status) ? (
          <View style={[styles.blockedContainer, { paddingBottom: Math.max(theme.spacing.md, insets.bottom) }]}>
            <View style={styles.blockedHeader}>
              <Ionicons name="lock-closed" size={18} color="#EF4444" />
              <Text style={styles.blockedTitle}>Discussion fermée</Text>
            </View>
            <Text style={styles.blockedText}>
              Cette discussion est bloquée car la réservation associée a été annulée ou a expiré.
            </Text>
            
            {isPassenger && (
              <View style={styles.refundContainer}>
                <Text style={styles.refundTitle}>ℹ️ Conditions & Demande de remboursement</Text>
                <Text style={styles.refundText}>
                  Si vous avez déjà payé en ligne pour ce trajet, vous pouvez demander son remboursement intégral. 
                  Rendez-vous dans votre historique de paiement pour soumettre votre demande qui sera confirmée par l'administrateur.
                </Text>
                <TouchableOpacity 
                  style={styles.refundBtn} 
                  onPress={() => router.push('/payment-history')}
                  activeOpacity={0.8}
                >
                  <Ionicons name="card-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                  <Text style={styles.refundBtnText}>Demander un remboursement</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ) : (
          /* Barre de saisie : texte + position */
          <BarreSaisie
            valeur={inputText}
            onChange={handleInputChange}
            onEnvoyer={handleSend}
            envoiEnCours={sending}
            paddingBas={Math.max(10, insets.bottom)}
            boutonGauche={{ icone: 'location', libelle: 'Envoyer ma position', onPress: () => setChoixPosition(true) }}
            avertissement={showWarning ? 'Pour votre sécurité, ne partagez pas de numéro de téléphone : ce message ne sera pas envoyé.' : null}
          />
        )}
      </KeyboardAvoidingView>

      <FenetrePosition visible={choixPosition} onFermer={() => setChoixPosition(false)} onEnvoyer={envoyerPosition} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#EEF2F7' },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm,
    backgroundColor: theme.colors.card, borderBottomWidth: 1,
    borderBottomColor: theme.colors.border, ...theme.shadows.sm, gap: theme.spacing.sm
  },
  backButton: { width: 36, height: 36, justifyContent: 'center', alignItems: 'flex-start' },
  headerUser: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  headerName: { ...theme.typography.bodyLarge, fontWeight: '700', color: theme.colors.text },
  rideInfoText: { fontSize: 11, color: theme.colors.textMuted, marginTop: 1 },
  // WS indicator
  wsIndicator: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12, borderWidth: 1,
  },
  wsConnected: { backgroundColor: '#f0fdf4', borderColor: '#86efac' },
  wsDisconnected: { backgroundColor: '#fef2f2', borderColor: '#fca5a5' },
  wsDot: { width: 6, height: 6, borderRadius: 3 },
  wsDotConnected: { backgroundColor: '#22c55e' },
  wsDotDisconnected: { backgroundColor: '#ef4444' },
  wsText: { fontSize: 10, fontWeight: '600' },
  wsTextConnected: { color: '#16a34a' },
  wsTextDisconnected: { color: '#dc2626' },
  // Warning
  warningBanner: {
    backgroundColor: theme.colors.warningLight, borderBottomWidth: 1,
    borderBottomColor: theme.colors.warning, flexDirection: 'row',
    alignItems: 'center', padding: theme.spacing.sm, gap: 6
  },
  warningText: { fontSize: 11, color: theme.colors.warningDark, fontWeight: '600', flex: 1 },
  // Messages
  messagesList: { paddingVertical: 10, paddingBottom: 16, flexGrow: 1 },
  systemMsgContainer: { alignItems: 'center', marginVertical: theme.spacing.md },
  systemMsgBubble: {
    backgroundColor: theme.colors.primaryLight, borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.md, maxWidth: '90%', borderWidth: 1,
    borderColor: theme.colors.primaryLight
  },
  systemMsgText: { fontSize: 13, color: theme.colors.primaryDark, lineHeight: 20, textAlign: 'left' },
  messageRow: {
    flexDirection: 'row', alignItems: 'flex-end',
    gap: theme.spacing.sm, maxWidth: '80%'
  },
  myRow: { alignSelf: 'flex-end' },
  otherRow: { alignSelf: 'flex-start' },
  avatarMini: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: theme.colors.secondaryLight,
    justifyContent: 'center', alignItems: 'center'
  },
  avatarMiniText: { color: theme.colors.secondaryDark, fontWeight: '700', fontSize: 12 },
  avatarMiniImage: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  onlineMiniDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#22C55E', // success green
    borderWidth: 1.5,
    borderColor: theme.colors.card,
  },
  callButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 4,
  },
  disabledCallButton: {
    backgroundColor: '#F1F5F9',
  },
  bubble: {
    borderRadius: theme.borderRadius.lg,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 10, ...theme.shadows.sm
  },
  myBubble: { backgroundColor: theme.colors.primary, borderBottomRightRadius: 2 },
  otherBubble: { backgroundColor: theme.colors.card, borderBottomLeftRadius: 2 },
  messageText: { ...theme.typography.bodyMedium },
  myText: { color: theme.colors.white },
  otherText: { color: theme.colors.text },
  messageMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 3, marginTop: 4 },
  timeText: { fontSize: 9 },
  myTime: { color: 'rgba(255, 255, 255, 0.7)' },
  otherTime: { color: theme.colors.textMuted },
  // Typing indicator
  typingContainer: {
    flexDirection: 'row', alignItems: 'flex-end',
    gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.sm
  },
  typingBubble: {
    backgroundColor: theme.colors.card, borderRadius: theme.borderRadius.lg,
    paddingHorizontal: 16, paddingVertical: 12, borderBottomLeftRadius: 2,
    ...theme.shadows.sm
  },
  typingDots: { fontSize: 20, color: theme.colors.textMuted, letterSpacing: 2 },
  // Empty
  emptyChat: { alignItems: 'center', justifyContent: 'center', paddingTop: 60, gap: 8 },
  emptyChatText: { ...theme.typography.bodyLarge, color: theme.colors.text, fontWeight: '600' },
  emptyChatSub: { ...theme.typography.bodyMedium, color: theme.colors.textMuted, textAlign: 'center', paddingHorizontal: 32 },
  // Input
  inputContainer: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: theme.colors.card, padding: theme.spacing.md,
    borderTopWidth: 1, borderTopColor: theme.colors.border, gap: theme.spacing.sm
  },
  textInput: {
    flex: 1, backgroundColor: theme.colors.background, borderWidth: 1,
    borderColor: theme.colors.border, borderRadius: theme.borderRadius.xl,
    paddingHorizontal: theme.spacing.md, paddingVertical: 10,
    maxHeight: 100, color: theme.colors.text, ...theme.typography.bodyMedium
  },
  sendButton: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center', alignItems: 'center', ...theme.shadows.sm
  },
  disabledSend: { backgroundColor: theme.colors.border, shadowOpacity: 0, elevation: 0 },

  // Styles pour l'affichage de chat bloqué et remboursement
  blockedContainer: {
    backgroundColor: '#FFF1F2',
    borderTopWidth: 1,
    borderTopColor: '#FEE2E2',
    padding: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  blockedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  blockedTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#EF4444',
  },
  blockedText: {
    fontSize: 13,
    color: '#991B1B',
    lineHeight: 18,
  },
  refundContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#FFE4E6',
    marginTop: 8,
    gap: 8,
    ...theme.shadows.sm,
  },
  refundTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  refundText: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
  },
  refundBtn: {
    backgroundColor: theme.colors.primary,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 4,
  },
  refundBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
