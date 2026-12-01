/**
 * ==============================================================
 * Fichier : SupportBubble.tsx
 *
 * Description :
 * Bulle d'aide de l'accueil : ouvre la discussion avec le support
 * client. Affichée uniquement sur l'accueil (elle ne cache rien sur
 * les autres écrans), masquée quand le clavier est ouvert, avec une
 * pastille rouge quand le support a répondu.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, DeviceEventEmitter, Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBadges } from '../context/BadgeContext';

const BLEU = '#2563EB';

export default function SupportBubble() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { supportCount } = useBadges();
  const echelle = useRef(new Animated.Value(1)).current;
  const halo = useRef(new Animated.Value(0)).current;
  const [autorisee, setAutorisee] = useState(true);
  const [clavierOuvert, setClavierOuvert] = useState(false);

  // Certains écrans (publication) demandent à masquer la bulle
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('toggleSupportBubble', (show: boolean) => setAutorisee(show));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const ouvert = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setClavierOuvert(true));
    const ferme = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setClavierOuvert(false));
    return () => { ouvert.remove(); ferme.remove(); };
  }, []);

  // Halo animé seulement quand une réponse du support attend (sinon la bulle reste calme)
  useEffect(() => {
    if (supportCount <= 0) {
      halo.setValue(0);
      return;
    }
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(halo, { toValue: 1, duration: 1300, useNativeDriver: true }),
        Animated.timing(halo, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(900),
      ]),
    );
    boucle.start();
    return () => boucle.stop();
  }, [supportCount, halo]);

  const surAccueil = pathname === '/home' || pathname === '/(tabs)/home';
  if (!autorisee || !surAccueil || clavierOuvert) return null;

  // Juste au-dessus de la barre d'onglets (même calcul que app/(tabs)/_layout.tsx)
  const hauteurOnglets = 60 + (insets.bottom > 0 ? insets.bottom + 8 : Platform.OS === 'ios' ? 22 : 18);
  const presser = (valeur: number) => Animated.spring(echelle, { toValue: valeur, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  const nouveaux = supportCount > 9 ? '9+' : String(supportCount);

  return (
    <View style={[styles.conteneur, { bottom: hauteurOnglets + 16 }]} pointerEvents="box-none">
      {supportCount > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.halo,
            {
              opacity: halo.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
              transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }],
            },
          ]}
        />
      )}
      <Animated.View style={{ transform: [{ scale: echelle }] }}>
        <Pressable
          onPress={() => router.push('/support_chat')}
          onPressIn={() => presser(0.92)}
          onPressOut={() => presser(1)}
          style={styles.bulle}
          accessibilityRole="button"
          accessibilityLabel={
            supportCount > 0
              ? `Support client : ${supportCount} nouvelle${supportCount > 1 ? 's' : ''} réponse${supportCount > 1 ? 's' : ''}`
              : 'Contacter le support client'
          }
        >
          <Ionicons name="headset" size={26} color="#FFFFFF" />
        </Pressable>
        {supportCount > 0 && (
          <View style={styles.pastille} pointerEvents="none">
            <Text style={styles.pastilleTexte}>{nouveaux}</Text>
          </View>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  conteneur: { position: 'absolute', right: 18, alignItems: 'center', justifyContent: 'center', zIndex: 50, elevation: 50 },
  halo: { position: 'absolute', width: 58, height: 58, borderRadius: 29, backgroundColor: BLEU },
  bulle: {
    width: 58, height: 58, borderRadius: 29, backgroundColor: BLEU,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: '#FFFFFF',
    shadowColor: '#0F172A', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.22, shadowRadius: 12, elevation: 8,
  },
  pastille: {
    position: 'absolute', top: -2, right: -2, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5,
    backgroundColor: '#EF4444', borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
  },
  pastilleTexte: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
});
