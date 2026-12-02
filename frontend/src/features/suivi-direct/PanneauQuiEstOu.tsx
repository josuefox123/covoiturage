/**
 * ==============================================================
 * Fichier : PanneauQuiEstOu.tsx
 *
 * Description :
 * Panneau « Qui est où » du suivi en direct : une carte par personne du
 * trajet (conducteur, passagers, vous) avec sa situation en clair —
 * « En route · 32 km/h », « À bord », « Attend à Étoile Rouge »,
 * la distance, et la fraîcheur de la position. Toucher une carte centre
 * la carte sur la personne. Les passagers peuvent mettre leur partage en pause.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { distanceLisible, distanceMetres, fraicheur, MaPosition, Participant } from './useSuiviDirect';
import { nomLieu } from '@/src/utils/lieu';

interface Props {
  participants: Participant[];
  maPosition: MaPosition | null;
  estConducteur: boolean;
  partager: boolean;
  onPartager: (valeur: boolean) => void;
  onVoir: (p: Participant) => void;
  onToutVoir: () => void;
  enLigne: boolean;
  derniereMaj: number | null;
}

const ANCIENNE = 120; // secondes : au-delà, la position est grisée

function Avatar({ p, taille = 42 }: { p: Participant; taille?: number }) {
  return (
    <View style={[styles.avatar, { width: taille, height: taille, borderRadius: taille / 2, borderColor: p.couleur }]}>
      {p.avatar ? (
        <Image source={{ uri: p.avatar }} style={{ width: taille - 6, height: taille - 6, borderRadius: (taille - 6) / 2 }} />
      ) : (
        <View style={[styles.avatarFond, { backgroundColor: p.couleur, width: taille - 6, height: taille - 6, borderRadius: (taille - 6) / 2 }]}>
          <Text style={styles.avatarTexte}>{p.initiales}</Text>
        </View>
      )}
      {p.role === 'conducteur' && (
        <View style={styles.badgeVoiture}>
          <Ionicons name="car-sport" size={11} color="#FFFFFF" />
        </View>
      )}
    </View>
  );
}

/** Situation d'une personne, vue par l'utilisateur connecté. */
function situation(p: Participant, conducteur: Participant | undefined, moi: { lat: number; lng: number } | null) {
  const pos = p.moi && moi ? { ...moi } : p.position ? { lat: p.position.lat, lng: p.position.lng } : null;
  const ancienne = !p.moi && !!p.position && p.position.age_secondes > ANCIENNE;
  let ligne1 = '';
  let ligne2 = '';
  let icone: keyof typeof Ionicons.glyphMap = 'location';

  if (p.role === 'conducteur') {
    const vitesse = p.position?.vitesse ?? null;
    if (!pos) { ligne1 = 'Position pas encore partagée'; icone = 'time-outline'; }
    else if (vitesse != null && vitesse >= 5) { ligne1 = `En route · ${Math.round(vitesse)} km/h`; icone = 'navigate'; }
    else { ligne1 = 'À l’arrêt'; icone = 'pause-circle'; }
  } else if (p.a_bord) {
    ligne1 = 'À bord du véhicule';
    icone = 'checkmark-circle';
  } else if (pos) {
    ligne1 = p.point_montee?.adresse ? `Attend · ${nomLieu(p.point_montee.adresse, { court: true })}` : 'En attente du conducteur';
    icone = 'hand-left';
  } else {
    ligne1 = 'Position pas encore partagée';
    icone = 'time-outline';
  }

  if (pos && !p.moi) {
    // Distance par rapport à moi ; pour un passager vu par un autre passager, par rapport au conducteur
    const reference = moi || (conducteur?.position ? { lat: conducteur.position.lat, lng: conducteur.position.lng } : null);
    if (reference) ligne2 = `à ${distanceLisible(distanceMetres(reference, pos))} de vous`;
  } else if (p.moi && p.role === 'passager' && pos && conducteur?.position && !p.a_bord) {
    ligne2 = `Conducteur à ${distanceLisible(distanceMetres(pos, { lat: conducteur.position.lat, lng: conducteur.position.lng }))}`;
  }
  if (p.position && !p.moi) {
    ligne2 = ligne2 ? `${ligne2} · ${fraicheur(p.position.age_secondes)}` : fraicheur(p.position.age_secondes);
  }
  return { ligne1, ligne2, icone, ancienne, aPosition: !!pos };
}

export default function PanneauQuiEstOu({ participants, maPosition, estConducteur, partager, onPartager, onVoir, onToutVoir, enLigne }: Props) {
  const conducteur = participants.find((p) => p.role === 'conducteur');
  const moi = maPosition ? { lat: maPosition.lat, lng: maPosition.lon } : null;
  // Ordre : moi d'abord, puis le conducteur, puis les passagers
  const ordonnes = [...participants].sort((a, b) => (Number(b.moi) - Number(a.moi)) || (a.role === 'conducteur' ? -1 : b.role === 'conducteur' ? 1 : 0));

  return (
    <View style={styles.panneau}>
      <View style={styles.entete}>
        <View style={styles.titreLigne}>
          <Text style={styles.titre}>Qui est où</Text>
          <View style={[styles.direct, !enLigne && styles.directHors]}>
            <View style={[styles.point, { backgroundColor: enLigne ? '#10B981' : '#F59E0B' }]} />
            <Text style={[styles.directTexte, !enLigne && { color: '#92400E' }]}>{enLigne ? 'En direct' : 'Connexion faible'}</Text>
          </View>
        </View>
        <Pressable onPress={onToutVoir} hitSlop={8} accessibilityRole="button" style={({ pressed }) => [styles.toutVoir, pressed && { opacity: 0.7 }]}>
          <Ionicons name="scan-outline" size={15} color="#2563EB" />
          <Text style={styles.toutVoirTexte}>Tout voir</Text>
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cartes}>
        {ordonnes.map((p) => {
          const s = situation(p, conducteur, moi);
          return (
            <Pressable
              key={p.id}
              onPress={() => s.aPosition && onVoir(p)}
              accessibilityRole="button"
              accessibilityLabel={`${p.moi ? 'Vous' : p.nom}, ${p.role}. ${s.ligne1}. ${s.ligne2}`}
              style={({ pressed }) => [styles.carte, p.moi && styles.carteMoi, s.ancienne && { opacity: 0.6 }, pressed && { opacity: 0.8 }]}
            >
              <Avatar p={p} />
              <View style={styles.carteTexte}>
                <Text style={styles.nom} numberOfLines={1}>
                  {p.moi ? 'Vous' : p.nom}
                  <Text style={styles.role}>{p.role === 'conducteur' ? '  · Conducteur' : p.moi ? '' : '  · Passager'}</Text>
                </Text>
                <View style={styles.etatLigne}>
                  <Ionicons name={s.icone} size={13} color={p.couleur} />
                  <Text style={styles.etat} numberOfLines={1}>{s.ligne1}</Text>
                </View>
                {s.ligne2 ? <Text style={styles.detail} numberOfLines={1}>{s.ligne2}</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {!estConducteur ? (
        <View style={styles.partage}>
          <Ionicons name={partager ? 'eye' : 'eye-off'} size={16} color={partager ? '#2563EB' : '#64748B'} />
          <Text style={styles.partageTexte} numberOfLines={2}>
            {partager ? 'Votre position est visible par le conducteur et les passagers de ce trajet.' : 'Partage de votre position en pause.'}
          </Text>
          <Switch value={partager} onValueChange={onPartager} trackColor={{ true: '#93C5FD', false: '#CBD5E1' }} thumbColor={partager ? '#2563EB' : '#F8FAFC'} />
        </View>
      ) : (
        <View style={styles.partage}>
          <Ionicons name="eye" size={16} color="#10B981" />
          <Text style={styles.partageTexte}>Vos passagers voient votre position pendant le trajet.</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panneau: {
    backgroundColor: '#FFFFFF', borderRadius: 22, paddingTop: 12, paddingBottom: 10,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.18, shadowRadius: 12, elevation: 10,
  },
  entete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, marginBottom: 8 },
  titreLigne: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titre: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  direct: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#ECFDF5', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  directHors: { backgroundColor: '#FFF7E6' },
  point: { width: 7, height: 7, borderRadius: 4 },
  directTexte: { fontSize: 11, fontWeight: '800', color: '#047857' },
  toutVoir: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#EEF4FF' },
  toutVoirTexte: { fontSize: 13, fontWeight: '700', color: '#2563EB' },
  cartes: { paddingHorizontal: 12, gap: 8 },
  carte: {
    width: 212, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10,
    borderRadius: 16, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E7ECF3',
  },
  carteMoi: { backgroundColor: '#EEF4FF', borderColor: '#BFDBFE' },
  avatar: { borderWidth: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  avatarFond: { alignItems: 'center', justifyContent: 'center' },
  avatarTexte: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  badgeVoiture: {
    position: 'absolute', right: -4, bottom: -4, width: 20, height: 20, borderRadius: 10,
    backgroundColor: '#10B981', borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
  },
  carteTexte: { flex: 1, minWidth: 0 },
  nom: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  role: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  etatLigne: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  etat: { flex: 1, fontSize: 12, fontWeight: '600', color: '#334155' },
  detail: { fontSize: 11, color: '#64748B', marginTop: 1 },
  partage: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 8 },
  partageTexte: { flex: 1, fontSize: 12, lineHeight: 16, color: '#475569' },
});
