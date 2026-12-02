/**
 * ==============================================================
 * Fichier : Discussion.tsx
 *
 * Description :
 * Briques communes aux écrans de discussion (entre utilisateurs et
 * support client) : bulle de message (texte, position, photo),
 * séparateurs de jour (« Aujourd'hui », « Hier »…) et barre de saisie.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import CartePosition from './CartePosition';
import { PhotoMessage } from './PhotoMessage';
import { sansSeparateurLieu } from '@/src/utils/lieu';

/** Message prêt à afficher, quelle que soit sa provenance (serveur, temps réel, envoi en cours). */
export interface MessageAffiche {
  id: string;
  type: 'text' | 'image' | 'location' | 'audio' | 'file';
  contenu: string;
  creeLe: string;
  estMoi: boolean;
  lu?: boolean;
  lat?: number | null;
  lng?: number | null;
  /** Adresse de la photo (serveur) ou du fichier local pendant l'envoi. */
  fichier?: string | null;
  /** Nom affiché au-dessus des messages reçus (support). */
  expediteur?: string | null;
  /** Envoi en cours ou échoué (message encore local). */
  etatLocal?: 'envoi' | 'echec';
}

export type ElementDiscussion =
  | { genre: 'jour'; id: string; libelle: string }
  | { genre: 'message'; id: string; message: MessageAffiche; suiteDuPrecedent: boolean };

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

/** « Aujourd'hui », « Hier », « mardi », ou « 12 nov. 2026 ». */
export function libelleJour(date: Date, maintenant = new Date()): string {
  const debut = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const ecart = Math.round((debut(maintenant) - debut(date)) / 86400000);
  if (ecart === 0) return "Aujourd'hui";
  if (ecart === 1) return 'Hier';
  if (ecart > 1 && ecart < 7) return JOURS[date.getDay()].replace(/^./, (c) => c.toUpperCase());
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: date.getFullYear() === maintenant.getFullYear() ? undefined : 'numeric' });
}

export function heureCourte(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Insère un séparateur à chaque changement de jour et repère les messages groupés. */
export function avecJours(messages: MessageAffiche[]): ElementDiscussion[] {
  const elements: ElementDiscussion[] = [];
  let jourPrecedent = '';
  let precedent: MessageAffiche | null = null;
  for (const m of messages) {
    const d = new Date(m.creeLe);
    const cle = Number.isNaN(d.getTime()) ? '' : d.toDateString();
    if (cle && cle !== jourPrecedent) {
      elements.push({ genre: 'jour', id: `jour-${cle}`, libelle: libelleJour(d) });
      jourPrecedent = cle;
      precedent = null;
    }
    const suite = !!precedent && precedent.estMoi === m.estMoi
      && Math.abs(new Date(m.creeLe).getTime() - new Date(precedent.creeLe).getTime()) < 5 * 60000;
    elements.push({ genre: 'message', id: m.id, message: m, suiteDuPrecedent: suite });
    precedent = m;
  }
  return elements;
}

export function SeparateurJour({ libelle }: { libelle: string }) {
  return (
    <View style={styles.jour} accessibilityRole="header">
      <Text style={styles.jourTexte}>{libelle}</Text>
    </View>
  );
}

/** Heure + coches de lecture, en bas à droite de la bulle. */
function Meta({ m, surPhoto }: { m: MessageAffiche; surPhoto?: boolean }) {
  const couleur = surPhoto ? '#FFFFFF' : m.estMoi ? 'rgba(255,255,255,0.78)' : '#7A8499';
  return (
    <View style={[styles.meta, surPhoto && styles.metaSurPhoto]}>
      {m.etatLocal === 'echec' ? (
        <Text style={[styles.heure, { color: surPhoto ? '#FFFFFF' : m.estMoi ? '#FFE4E6' : '#DC2626' }]}>Non envoyé</Text>
      ) : (
        <Text style={[styles.heure, { color: couleur }]}>{heureCourte(m.creeLe)}</Text>
      )}
      {m.estMoi && !m.etatLocal && (
        <Ionicons name={m.lu ? 'checkmark-done' : 'checkmark'} size={14} color={m.lu ? (surPhoto ? '#FFFFFF' : '#BFDBFE') : couleur} />
      )}
      {m.estMoi && m.etatLocal === 'envoi' && <Ionicons name="time-outline" size={12} color={couleur} />}
    </View>
  );
}

export function BulleMessage({ m, suiteDuPrecedent, onReessayer }: { m: MessageAffiche; suiteDuPrecedent?: boolean; onReessayer?: (m: MessageAffiche) => void }) {
  const media = m.type === 'image' || m.type === 'location';
  const legende = m.type === 'image' ? m.contenu?.trim() : '';

  return (
    <View style={[styles.ligne, m.estMoi ? styles.ligneMoi : styles.ligneAutre, !suiteDuPrecedent && styles.ligneEspacee]}>
      <View
        style={[
          styles.bulle,
          m.estMoi ? styles.bulleMoi : styles.bulleAutre,
          !suiteDuPrecedent && (m.estMoi ? styles.queueMoi : styles.queueAutre),
          media && styles.bulleMedia,
          m.etatLocal === 'envoi' && { opacity: 0.85 },
        ]}
      >
        {!m.estMoi && m.expediteur && !suiteDuPrecedent ? (
          <Text style={[styles.expediteur, media && styles.expediteurMedia]} numberOfLines={1}>{m.expediteur}</Text>
        ) : null}

        {m.type === 'text' && (
          <Text style={[styles.texte, m.estMoi ? styles.texteMoi : styles.texteAutre]} selectable>{sansSeparateurLieu(m.contenu)}</Text>
        )}

        {m.type === 'location' && m.lat != null && m.lng != null && (
          <CartePosition lat={m.lat} lng={m.lng} adresse={m.contenu} estMoi={m.estMoi} />
        )}

        {m.type === 'image' && m.fichier && (
          <PhotoMessage
            uri={m.fichier}
            envoiEnCours={m.etatLocal === 'envoi'}
            echec={m.etatLocal === 'echec'}
            onReessayer={() => onReessayer?.(m)}
          />
        )}
        {legende ? (
          <Text style={[styles.texte, styles.legende, m.estMoi ? styles.texteMoi : styles.texteAutre]}>{legende}</Text>
        ) : null}

        {(m.type === 'audio' || m.type === 'file') && (
          <Pressable style={styles.fichier} onPress={() => m.fichier && Linking.openURL(m.fichier)} accessibilityRole="button">
            <Ionicons name={m.type === 'audio' ? 'mic' : 'document-attach'} size={20} color={m.estMoi ? '#FFFFFF' : '#2563EB'} />
            <Text style={[styles.texte, m.estMoi ? styles.texteMoi : styles.texteAutre]}>
              {m.type === 'audio' ? 'Message vocal' : 'Fichier joint'}
            </Text>
          </Pressable>
        )}

        {m.type === 'text' && m.etatLocal === 'echec' ? (
          <Pressable onPress={() => onReessayer?.(m)} accessibilityRole="button" style={styles.reessayerTexte}>
            <Ionicons name="refresh" size={13} color={m.estMoi ? '#FFFFFF' : '#2563EB'} />
            <Text style={[styles.reessayerLibelle, m.estMoi && { color: '#FFFFFF' }]}>Réessayer</Text>
          </Pressable>
        ) : null}

        <Meta m={m} />
      </View>
    </View>
  );
}

interface BarreProps {
  valeur: string;
  onChange: (t: string) => void;
  onEnvoyer: () => void;
  envoiEnCours?: boolean;
  placeholder?: string;
  paddingBas: number;
  /** Bouton à gauche du champ : « Joindre » (support) ou « Position » (trajet). */
  boutonGauche?: { icone: keyof typeof Ionicons.glyphMap; libelle: string; onPress: () => void };
  avertissement?: string | null;
}

export function BarreSaisie({ valeur, onChange, onEnvoyer, envoiEnCours, placeholder = 'Écrire un message', paddingBas, boutonGauche, avertissement }: BarreProps) {
  const peutEnvoyer = !!valeur.trim() && !envoiEnCours;
  return (
    <View style={[styles.barre, { paddingBottom: paddingBas }]}>
      {avertissement ? (
        <View style={styles.avertissement}>
          <Ionicons name="shield-checkmark" size={15} color="#92400E" />
          <Text style={styles.avertissementTexte}>{avertissement}</Text>
        </View>
      ) : null}
      <View style={styles.barreLigne}>
        {boutonGauche && (
          <Pressable
            onPress={boutonGauche.onPress}
            disabled={envoiEnCours}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={boutonGauche.libelle}
            style={({ pressed }) => [styles.boutonRond, styles.boutonJoindre, pressed && { opacity: 0.7 }]}
          >
            <Ionicons name={boutonGauche.icone} size={22} color="#2563EB" />
          </Pressable>
        )}
        <TextInput
          style={styles.champ}
          placeholder={placeholder}
          placeholderTextColor="#8A93A6"
          value={valeur}
          onChangeText={onChange}
          multiline
          maxLength={1000}
          accessibilityLabel="Votre message"
        />
        <Pressable
          onPress={onEnvoyer}
          disabled={!peutEnvoyer}
          accessibilityRole="button"
          accessibilityLabel="Envoyer"
          accessibilityState={{ disabled: !peutEnvoyer, busy: !!envoiEnCours }}
          style={({ pressed }) => [styles.boutonRond, styles.boutonEnvoyer, !peutEnvoyer && styles.boutonEnvoyerInactif, pressed && { opacity: 0.85 }]}
        >
          {envoiEnCours ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="send" size={18} color="#FFFFFF" style={{ marginLeft: 2 }} />}
        </Pressable>
      </View>
    </View>
  );
}

const BLEU = '#2563EB';

const styles = StyleSheet.create({
  jour: { alignSelf: 'center', backgroundColor: '#E2E8F0', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, marginVertical: 12 },
  jourTexte: { fontSize: 12, fontWeight: '700', color: '#475569' },

  ligne: { flexDirection: 'row', marginTop: 3, paddingHorizontal: 12 },
  ligneEspacee: { marginTop: 10 },
  ligneMoi: { justifyContent: 'flex-end' },
  ligneAutre: { justifyContent: 'flex-start' },

  bulle: { maxWidth: '80%', borderRadius: 18, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6 },
  bulleMoi: { backgroundColor: BLEU },
  bulleAutre: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7ECF3' },
  queueMoi: { borderBottomRightRadius: 6 },
  queueAutre: { borderBottomLeftRadius: 6 },
  bulleMedia: { padding: 4, paddingBottom: 4 },

  expediteur: { fontSize: 12, fontWeight: '800', color: BLEU, marginBottom: 2 },
  expediteurMedia: { marginHorizontal: 6, marginTop: 2, marginBottom: 4 },
  texte: { fontSize: 15, lineHeight: 21 },
  texteMoi: { color: '#FFFFFF' },
  texteAutre: { color: '#0F172A' },
  legende: { paddingHorizontal: 6, paddingTop: 6 },

  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 3, marginTop: 2, alignSelf: 'flex-end', paddingHorizontal: 4 },
  metaSurPhoto: { position: 'absolute', right: 10, bottom: 8, backgroundColor: 'rgba(0,0,0,0.4)', borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2 },
  heure: { fontSize: 11 },

  fichier: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  reessayerTexte: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  reessayerLibelle: { fontSize: 13, fontWeight: '700', color: BLEU },

  barre: { backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E7ECF3', paddingHorizontal: 10, paddingTop: 8 },
  avertissement: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFF7E6', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7, marginBottom: 8 },
  avertissementTexte: { flex: 1, fontSize: 12, lineHeight: 17, color: '#92400E', fontWeight: '600' },
  barreLigne: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  boutonRond: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  boutonJoindre: { backgroundColor: '#EEF4FF' },
  boutonEnvoyer: { backgroundColor: BLEU },
  boutonEnvoyerInactif: { backgroundColor: '#B8C7E6' },
  champ: {
    flex: 1, minHeight: 46, maxHeight: 120, borderRadius: 23, backgroundColor: '#F1F5F9',
    paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, fontSize: 15, color: '#0F172A',
  },
});
