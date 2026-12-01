/**
 * ==============================================================
 * Fichier : CartePosition.tsx
 *
 * Description :
 * Aperçu d'une position partagée dans la messagerie : petite carte
 * avec repère, adresse, et ouverture dans l'application de cartes.
 * Si l'image de carte ne charge pas, un fond « plan » la remplace.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ouvrirDansCartes, urlCarteStatique } from './position';

interface Props {
  lat: number;
  lng: number;
  /** Adresse ou texte joint à la position. */
  adresse?: string | null;
  /** Bulle de l'utilisateur connecté (fond bleu) ou du correspondant (fond blanc). */
  estMoi?: boolean;
  largeur?: number;
  hauteurCarte?: number;
  /** Désactive l'ouverture dans les cartes (aperçu avant envoi). */
  apercu?: boolean;
}

/** Fond de secours quand l'image de carte n'est pas disponible. */
function FondPlan({ hauteur }: { hauteur: number }) {
  return (
    <View style={[styles.plan, { height: hauteur }]}>
      <View style={[styles.route, { top: '30%', transform: [{ rotate: '-8deg' }] }]} />
      <View style={[styles.route, { top: '68%', transform: [{ rotate: '5deg' }] }]} />
      <View style={[styles.routeVerticale, { left: '36%' }]} />
      <View style={[styles.routeVerticale, { left: '74%', width: 6 }]} />
      <View style={styles.repere}>
        <Ionicons name="location" size={34} color="#2563EB" />
      </View>
    </View>
  );
}

export default function CartePosition({ lat, lng, adresse, estMoi, largeur = 240, hauteurCarte = 130, apercu }: Props) {
  const [imageKo, setImageKo] = useState(false);
  const titre = 'Position partagée';
  // Textes génériques (anciennes versions de l'app) : on montre plutôt les coordonnées
  const generique = !adresse || ['ma position actuelle', 'position partagée'].includes(adresse.trim().toLowerCase());
  const texteAdresse = generique ? `${lat.toFixed(5)}, ${lng.toFixed(5)}` : (adresse as string);

  return (
    <Pressable
      onPress={() => !apercu && ouvrirDansCartes(lat, lng, adresse)}
      disabled={apercu}
      accessibilityRole={apercu ? undefined : 'button'}
      accessibilityLabel={`${titre} : ${texteAdresse}. Ouvrir dans les cartes`}
      style={({ pressed }) => [styles.carte, { width: largeur }, pressed && { opacity: 0.85 }]}
    >
      {imageKo ? (
        <FondPlan hauteur={hauteurCarte} />
      ) : (
        <Image
          source={{ uri: urlCarteStatique(lat, lng, Math.round(largeur), Math.round(hauteurCarte)) }}
          style={[styles.image, { height: hauteurCarte }]}
          resizeMode="cover"
          onError={() => setImageKo(true)}
        />
      )}
      <View style={[styles.pied, estMoi ? styles.piedMoi : styles.piedAutre]}>
        <View style={styles.ligneTitre}>
          <Ionicons name="location" size={15} color={estMoi ? '#FFFFFF' : '#2563EB'} />
          <Text style={[styles.titre, estMoi && styles.blanc]} numberOfLines={1}>{titre}</Text>
        </View>
        <Text style={[styles.adresse, estMoi && styles.blancDoux]} numberOfLines={2}>{texteAdresse}</Text>
        {!apercu && (
          <Text style={[styles.lien, estMoi && styles.blanc]}>Ouvrir dans Maps</Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  carte: { borderRadius: 14, overflow: 'hidden' },
  image: { width: '100%', backgroundColor: '#E5EDF7' },
  plan: { width: '100%', backgroundColor: '#E8EEF5', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  route: { position: 'absolute', left: -20, right: -20, height: 8, backgroundColor: '#FFFFFF' },
  routeVerticale: { position: 'absolute', top: -20, bottom: -20, width: 8, backgroundColor: '#FFFFFF' },
  repere: { marginTop: -10 },
  pied: { paddingHorizontal: 10, paddingVertical: 8, gap: 2 },
  piedMoi: { backgroundColor: 'rgba(255,255,255,0.12)' },
  piedAutre: { backgroundColor: '#F8FAFC' },
  ligneTitre: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  titre: { fontSize: 14, fontWeight: '700', color: '#0F172A', flexShrink: 1 },
  adresse: { fontSize: 13, lineHeight: 18, color: '#475569' },
  lien: { fontSize: 13, fontWeight: '700', color: '#2563EB', marginTop: 4 },
  blanc: { color: '#FFFFFF' },
  blancDoux: { color: 'rgba(255,255,255,0.88)' },
});
