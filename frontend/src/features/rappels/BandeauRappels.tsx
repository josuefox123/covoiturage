/**
 * ==============================================================
 * Fichier : BandeauRappels.tsx
 *
 * Description :
 * Bandeau des actions à faire, en haut de l'accueil et de « Mes trajets » :
 * le rappel le plus urgent en grand (compte à rebours, bouton d'action),
 * les autres dépliables en dessous.
 *
 * - urgent (payer, demandes à traiter) : carte encre, compte à rebours jaune ;
 * - important (offre, départ dans moins de 3 h) : carte blanche, repère jaune ;
 * - information (départ dans les 24 h) : carte blanche, repère bleu.
 *
 * Chaque rappel a une croix « Masquer » : il disparaît jusqu'à son échéance.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useRappels } from './RappelsContext';
import { dureeRestante, Rappel } from './calculRappels';

const C = {
  encre: '#13203B',
  encreDouce: '#46506A',
  gris: '#667089',
  bleu: '#2563EB',
  jaune: '#FFC20E',
  jauneClair: '#FFF4CC',
  rouge: '#E5484D',
  ligne: '#DDE2EC',
  blanc: '#FFFFFF',
};

const ICONES: Record<string, keyof typeof Ionicons.glyphMap> = {
  payer: 'card',
  offre: 'chatbubbles',
  depart: 'car',
  demandes: 'notifications',
  conduite: 'navigate',
  paye: 'cash',
  annule: 'close-circle',
};

function iconeDe(rappel: Rappel): keyof typeof Ionicons.glyphMap {
  return ICONES[rappel.cle.split('-')[0]] || 'alert-circle';
}

/** Point rouge qui pulse sur les rappels urgents (immobile si l'animation est réduite). */
function PointUrgent() {
  const opacite = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let boucle: Animated.CompositeAnimation | null = null;
    AccessibilityInfo.isReduceMotionEnabled().then((reduit) => {
      if (reduit) return;
      boucle = Animated.loop(
        Animated.sequence([
          Animated.timing(opacite, { toValue: 0.25, duration: 650, useNativeDriver: true }),
          Animated.timing(opacite, { toValue: 1, duration: 650, useNativeDriver: true }),
        ]),
      );
      boucle.start();
    });
    return () => boucle?.stop();
  }, [opacite]);
  return <Animated.View style={[styles.point, { opacity: opacite }]} />;
}

/** Croix pour masquer un rappel (zone de toucher élargie). */
function BoutonMasquer({ onPress, clair }: { onPress: () => void; clair?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel="Masquer ce rappel"
      style={({ pressed }) => [styles.masquer, clair && styles.masquerClair, pressed && styles.presse]}
    >
      <Ionicons name="close" size={16} color={clair ? 'rgba(255,255,255,0.85)' : C.gris} />
    </Pressable>
  );
}

function CarteRappel({ rappel, maintenant, compacte, onMasquer }: { rappel: Rappel; maintenant: number; compacte?: boolean; onMasquer: () => void }) {
  const router = useRouter();
  const urgent = rappel.urgence === 'critique';
  const restant = rappel.echeance !== undefined ? rappel.echeance - maintenant : undefined;
  const compteur = rappel.libelleEcheance && restant !== undefined && restant > 0
    ? `${rappel.libelleEcheance} ${dureeRestante(restant)}`
    : null;
  const ouvrir = () => router.push(rappel.action.route as any);

  // La croix est à côté de la zone cliquable, jamais dedans (pas de bouton dans un bouton).
  if (compacte) {
    return (
      <View style={styles.compacte}>
        <View style={[styles.repere, { backgroundColor: urgent ? C.rouge : rappel.urgence === 'haute' ? C.jaune : C.bleu }]} />
        <Pressable
          onPress={ouvrir}
          accessibilityRole="button"
          accessibilityLabel={`${rappel.titre}. ${compteur || ''}`}
          style={({ pressed }) => [styles.compacteZone, pressed && styles.presse]}
        >
          <Ionicons name={iconeDe(rappel)} size={18} color={C.encre} />
          <View style={{ flex: 1 }}>
            <Text style={styles.compacteTitre} numberOfLines={1}>{rappel.titre}</Text>
            {compteur ? <Text style={styles.compacteCompteur}>{compteur}</Text> : null}
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.gris} />
        </Pressable>
        <BoutonMasquer onPress={onMasquer} />
      </View>
    );
  }

  return (
    <View style={[styles.carte, urgent ? styles.carteUrgente : styles.carteClaire]}>
      {!urgent && (
        <View style={[styles.bandeLaterale, { backgroundColor: rappel.urgence === 'haute' ? C.jaune : C.bleu }]} />
      )}
      <Pressable
        onPress={ouvrir}
        accessibilityRole="button"
        accessibilityLabel={`${rappel.titre}. ${rappel.message} ${compteur || ''}`}
        style={({ pressed }) => [pressed && styles.presse]}
      >
        <View style={styles.ligneHaut}>
          <View style={[styles.pastille, urgent ? styles.pastilleUrgente : styles.pastilleClaire]}>
            <Ionicons name={iconeDe(rappel)} size={18} color={urgent ? C.encre : C.bleu} />
          </View>
          <Text style={[styles.titre, urgent && styles.texteBlanc]} numberOfLines={2}>{rappel.titre}</Text>
          {urgent && <PointUrgent />}
        </View>

        <Text style={[styles.message, urgent && styles.messageUrgent]} numberOfLines={3}>{rappel.message}</Text>

        <View style={styles.ligneBas}>
          {compteur ? (
            <View style={[styles.compteur, urgent ? styles.compteurUrgent : styles.compteurClair]}>
              <Ionicons name="time" size={14} color={C.encre} />
              <Text style={styles.compteurTexte}>{compteur}</Text>
            </View>
          ) : <View />}
          <View style={[styles.bouton, urgent ? styles.boutonUrgent : styles.boutonClair]}>
            <Text style={[styles.boutonTexte, urgent ? { color: C.encre } : { color: C.blanc }]}>{rappel.action.libelle}</Text>
            <Ionicons name="arrow-forward" size={16} color={urgent ? C.encre : C.blanc} />
          </View>
        </View>
      </Pressable>
      <View style={styles.coinMasquer}>
        <BoutonMasquer onPress={onMasquer} clair={urgent} />
      </View>
    </View>
  );
}

export default function BandeauRappels() {
  const { rappels, masquer } = useRappels();
  const [maintenant, setMaintenant] = useState(Date.now());
  const [deplie, setDeplie] = useState(false);
  const apparition = useRef(new Animated.Value(0)).current;
  const nombre = rappels.length;

  // Le compte à rebours avance toutes les 15 secondes tant que le bandeau est affiché.
  useEffect(() => {
    if (nombre === 0) return;
    setMaintenant(Date.now());
    const t = setInterval(() => setMaintenant(Date.now()), 15 * 1000);
    return () => clearInterval(t);
  }, [nombre]);

  useEffect(() => {
    if (nombre > 0) {
      Animated.timing(apparition, { toValue: 1, duration: 260, useNativeDriver: true }).start();
    } else {
      apparition.setValue(0);
    }
  }, [nombre, apparition]);

  if (nombre === 0) return null;
  const [principal, ...autres] = rappels;

  return (
    <Animated.View
      style={[
        styles.conteneur,
        { opacity: apparition, transform: [{ translateY: apparition.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }] },
      ]}
    >
      <CarteRappel rappel={principal} maintenant={maintenant} onMasquer={() => masquer(principal)} />
      {autres.length > 0 && (
        <>
          <Pressable
            onPress={() => setDeplie((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: deplie }}
            style={styles.autres}
          >
            <Text style={styles.autresTexte}>
              {deplie ? 'Réduire' : `${autres.length} autre${autres.length > 1 ? 's' : ''} rappel${autres.length > 1 ? 's' : ''}`}
            </Text>
            <Ionicons name={deplie ? 'chevron-up' : 'chevron-down'} size={16} color={C.bleu} />
          </Pressable>
          {deplie && autres.slice(0, 5).map((r) => (
            <CarteRappel key={r.cle} rappel={r} maintenant={maintenant} compacte onMasquer={() => masquer(r)} />
          ))}
        </>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  masquer: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  masquerClair: {
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  conteneur: {
    marginBottom: 16,
    gap: 8,
  },
  carte: {
    borderRadius: 16,
    padding: 16,
    overflow: 'hidden',
  },
  carteUrgente: {
    backgroundColor: C.encre,
  },
  carteClaire: {
    backgroundColor: C.blanc,
    borderWidth: 1,
    borderColor: C.ligne,
    paddingLeft: 20,
  },
  presse: {
    opacity: 0.85,
  },
  bandeLaterale: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 5,
  },
  ligneHaut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingRight: 30, // place de la croix
  },
  coinMasquer: {
    position: 'absolute',
    top: 12,
    right: 12,
  },
  pastille: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastilleUrgente: {
    backgroundColor: C.jaune,
  },
  pastilleClaire: {
    backgroundColor: '#E3ECFE',
  },
  titre: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    color: C.encre,
  },
  texteBlanc: {
    color: C.blanc,
  },
  point: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: C.rouge,
  },
  message: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
    color: C.encreDouce,
  },
  messageUrgent: {
    color: 'rgba(255,255,255,0.82)',
  },
  ligneBas: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  compteur: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  compteurUrgent: {
    backgroundColor: C.jaune,
  },
  compteurClair: {
    backgroundColor: C.jauneClair,
  },
  compteurTexte: {
    fontSize: 13,
    fontWeight: '800',
    color: C.encre,
  },
  bouton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    minHeight: 44,
  },
  boutonUrgent: {
    backgroundColor: C.jaune,
  },
  boutonClair: {
    backgroundColor: C.bleu,
  },
  boutonTexte: {
    fontSize: 14,
    fontWeight: '800',
  },
  autres: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 4,
    minHeight: 36,
  },
  autresTexte: {
    fontSize: 14,
    fontWeight: '700',
    color: C.bleu,
  },
  compacte: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingRight: 8,
    paddingLeft: 18,
    borderRadius: 12,
    backgroundColor: C.blanc,
    borderWidth: 1,
    borderColor: C.ligne,
    overflow: 'hidden',
  },
  repere: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
  },
  compacteZone: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  compacteTitre: {
    fontSize: 14,
    fontWeight: '700',
    color: C.encre,
  },
  compacteCompteur: {
    fontSize: 12,
    color: C.gris,
    marginTop: 2,
  },
});
