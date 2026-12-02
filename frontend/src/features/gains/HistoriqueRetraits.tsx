/**
 * ==============================================================
 * Fichier : HistoriqueRetraits.tsx
 *
 * Description :
 * « Mes retraits » sur l'écran des gains : chaque demande de retrait Mobile
 * Money avec son montant, sa date, son statut et, en cas d'échec, une
 * explication simple (jamais un message technique de l'opérateur).
 * Données : GET /driver/payouts/ (retraits du conducteur connecté). Tant qu'un
 * retrait est en attente ou en cours, la liste se recharge toutes les 10 s (le
 * serveur demande alors le résultat à FeexPay) et les soldes sont mis à jour dès
 * que le statut change.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DeviceEventEmitter, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { formatPrice } from '../../utils/money';
import { messageRetraitClair } from './messagesRetrait';

interface Retrait {
  id: string;
  amount: number;
  operator: string;
  phone_number: string;
  status: 'pending' | 'processing' | 'paid' | 'failed' | 'cancelled';
  failure_reason?: string | null;
  failure_code?: string | null;
  requested_at?: string | null;
}

const STATUTS: Record<Retrait['status'], { libelle: string; couleur: string; fond: string; icone: keyof typeof Ionicons.glyphMap }> = {
  pending: { libelle: 'En attente', couleur: '#8A6400', fond: '#FFF4CC', icone: 'time' },
  processing: { libelle: 'En cours', couleur: '#1D4ED8', fond: '#DBEAFE', icone: 'sync' },
  paid: { libelle: 'Reçu', couleur: '#047857', fond: '#D1FAE5', icone: 'checkmark-circle' },
  failed: { libelle: 'Échoué', couleur: '#B91C1C', fond: '#FEE2E2', icone: 'close-circle' },
  cancelled: { libelle: 'Annulé', couleur: '#475569', fond: '#F1F5F9', icone: 'remove-circle' },
};

const OPERATEURS: Record<string, string> = { mtn: 'MTN MoMo', moov: 'Moov Money', celtiis: 'Celtiis Cash' };

function dateCourte(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })} à ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function numeroMasque(n?: string) {
  const chiffres = (n || '').replace(/\D/g, '');
  return chiffres.length >= 4 ? `•• ${chiffres.slice(-4)}` : n || '';
}

/** Ce qui se passe ensuite, en clair, selon le statut. */
const SUITE: Partial<Record<Retrait['status'], string>> = {
  pending: 'Demande reçue : elle va être traitée. Vous recevrez une notification avec le résultat.',
  processing: "Envoi en cours chez l'opérateur, en général quelques minutes. Cet écran se met à jour tout seul et vous recevrez une notification.",
  paid: "L'argent a été envoyé sur votre compte Mobile Money.",
};

const EN_COURS: Retrait['status'][] = ['pending', 'processing'];
const INTERVALLE_SUIVI = 10000; // 10 s entre deux rechargements
const DUREE_SUIVI = 5 * 60 * 1000; // on arrête de recharger après 5 min sans changement

export default function HistoriqueRetraits({ actualisation, misEnAvant, onStatutChange }: {
  actualisation: number;
  misEnAvant?: string;
  /** Un retrait vient de passer à « reçu » ou « échoué » : l'écran recharge les soldes. */
  onStatutChange?: () => void;
}) {
  const { authFetch } = useAuth();
  const [retraits, setRetraits] = useState<Retrait[]>([]);
  const [charge, setCharge] = useState(false);
  const [tout, setTout] = useState(false);
  const statutsPrecedents = useRef<Record<string, Retrait['status']>>({});
  const suiviDepuis = useRef(Date.now());
  const surStatutChange = useRef(onStatutChange);
  surStatutChange.current = onStatutChange;

  const charger = useCallback(async () => {
    try {
      const res = await authFetch('/driver/payouts/');
      const liste: Retrait[] = Array.isArray(res?.payouts) ? res.payouts : [];
      const avant = statutsPrecedents.current;
      const termine = liste.some((r) => avant[r.id] && EN_COURS.includes(avant[r.id]) && !EN_COURS.includes(r.status));
      statutsPrecedents.current = Object.fromEntries(liste.map((r) => [r.id, r.status]));
      setRetraits(liste);
      if (termine) {
        suiviDepuis.current = Date.now();
        surStatutChange.current?.();
      }
    } catch {
      // l'écran des gains affiche déjà une erreur de chargement si besoin
    } finally {
      setCharge(true);
    }
  }, [authFetch]);

  useEffect(() => {
    suiviDepuis.current = Date.now();
    charger();
  }, [charger, actualisation]);

  // Un retrait est en attente ou en cours : on redemande la liste régulièrement.
  const unEnCours = retraits.some((r) => EN_COURS.includes(r.status));
  useEffect(() => {
    if (!unEnCours) return;
    const minuterie = setInterval(() => {
      if (Date.now() - suiviDepuis.current > DUREE_SUIVI) return;
      charger();
    }, INTERVALLE_SUIVI);
    return () => clearInterval(minuterie);
  }, [unEnCours, charger]);

  // Une notification de retrait (réussi ou échoué) vient d'arriver : on recharge.
  useEffect(() => {
    const abonnement = DeviceEventEmitter.addListener('refreshPayouts', () => {
      suiviDepuis.current = Date.now();
      charger();
    });
    return () => abonnement.remove();
  }, [charger]);

  if (!charge || retraits.length === 0) return null;
  const visibles = tout ? retraits : retraits.slice(0, 5);

  return (
    <View style={styles.section}>
      <Text style={styles.titre}>Mes retraits</Text>
      {visibles.map((r) => {
        const s = STATUTS[r.status] || STATUTS.pending;
        const nouveau = !!misEnAvant && r.id === misEnAvant;
        return (
          <View key={r.id} style={[styles.carte, nouveau && styles.carteNouvelle]}>
            {nouveau && <Text style={styles.etiquette}>Votre demande</Text>}
            <View style={styles.ligne}>
              <View style={[styles.icone, { backgroundColor: s.fond }]}>
                <Ionicons name={s.icone} size={18} color={s.couleur} />
              </View>
              <View style={styles.centre}>
                <Text style={styles.montant}>{formatPrice(r.amount)}</Text>
                <Text style={styles.detail} numberOfLines={1}>
                  {OPERATEURS[r.operator] || r.operator} {numeroMasque(r.phone_number)} · {dateCourte(r.requested_at)}
                </Text>
              </View>
              <View style={[styles.badge, { backgroundColor: s.fond }]}>
                <Text style={[styles.badgeTexte, { color: s.couleur }]}>{s.libelle}</Text>
              </View>
            </View>
            {r.status === 'failed' && (
              <View style={styles.explication}>
                <Text style={styles.explicationTexte}>{messageRetraitClair(r.failure_reason, r.failure_code)}</Text>
                <TouchableOpacity onPress={() => router.push('/support_chat')} accessibilityRole="button" hitSlop={{ top: 8, bottom: 8 }}>
                  <Text style={styles.lienSupport}>Vous avez quand même reçu l'argent ? Écrivez au support</Text>
                </TouchableOpacity>
              </View>
            )}
            {nouveau && SUITE[r.status] ? (
              <Text style={styles.suite}>{SUITE[r.status]}</Text>
            ) : null}
          </View>
        );
      })}
      {retraits.length > 5 && (
        <TouchableOpacity onPress={() => setTout(!tout)} style={styles.plus} accessibilityRole="button">
          <Text style={styles.plusTexte}>{tout ? 'Voir moins' : `Voir les ${retraits.length} retraits`}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginHorizontal: 16, marginTop: 20 },
  titre: { fontSize: 17, fontWeight: '800', color: '#13203B', marginBottom: 10 },
  carte: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  carteNouvelle: { borderColor: '#2563EB', borderWidth: 2 },
  etiquette: { alignSelf: 'flex-start', fontSize: 11, fontWeight: '800', color: '#2563EB', backgroundColor: '#DBEAFE', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, marginBottom: 8 },
  suite: { marginTop: 10, fontSize: 13, lineHeight: 19, color: '#334155' },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icone: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  centre: { flex: 1, minWidth: 0 },
  montant: { fontSize: 16, fontWeight: '800', color: '#13203B' },
  detail: { fontSize: 12, color: '#667089', marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeTexte: { fontSize: 12, fontWeight: '700' },
  explication: { marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: '#FEF2F2' },
  explicationTexte: { fontSize: 13, lineHeight: 19, color: '#7F1D1D' },
  lienSupport: { marginTop: 8, fontSize: 13, fontWeight: '700', color: '#1D4ED8', textDecorationLine: 'underline' },
  plus: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12 },
  plusTexte: { fontSize: 14, fontWeight: '700', color: '#2563EB' },
});
