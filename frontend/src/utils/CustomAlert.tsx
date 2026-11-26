/**
 * ==============================================================
 * Fichier : CustomAlert.tsx
 *
 * Description :
 * Fenêtre d'alerte de l'application : CustomAlert.alert(titre, message, boutons),
 * même usage que Alert.alert de React Native.
 *
 * Garanties :
 * - file d'attente : deux alertes rapprochées s'affichent l'une après l'autre ;
 * - un bouton ne déclenche son action qu'une seule fois (double appui ignoré) ;
 * - toucher en dehors ou « retour » Android = bouton « cancel » s'il existe,
 *   ou l'unique bouton (évite de rester bloqué après « Succès → OK ») ;
 *   avec plusieurs choix sans « cancel », la fenêtre reste ouverte.
 *
 * Projet : Zemy
 * ==============================================================
 */
import React, { useEffect, useRef, useState } from 'react';
import { Modal, View, Text, Pressable, StyleSheet, Animated } from 'react-native';
import { theme } from '../styles/theme';
import { Ionicons } from '@expo/vector-icons';

type AlertButton = {
  text: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
};

type AlertOptions = {
  title: string;
  message?: string;
  buttons?: AlertButton[];
};

let alertListener: ((options: AlertOptions) => void) | null = null;
const pendingBeforeMount: AlertOptions[] = [];

export const showCustomAlert = (title: string, message?: string, buttons?: AlertButton[]) => {
  const options = { title, message, buttons };
  if (alertListener) {
    alertListener(options);
  } else {
    // Fenêtre pas encore montée (démarrage) : affichée dès qu'elle le sera.
    pendingBeforeMount.push(options);
  }
};

export const CustomAlert = {
  alert: showCustomAlert,
};

const COULEURS = {
  encre: '#13203B',
  voile: 'rgba(19, 32, 59, 0.55)',
};

function apparence(title: string): { icon: keyof typeof Ionicons.glyphMap; color: string; fond: string } {
  const t = title.toLowerCase();
  if (t.includes('erreur') || t.includes('refus') || t.includes('échec') || t.includes('impossible')) {
    return { icon: 'alert-circle', color: theme.colors.error, fond: theme.colors.errorLight };
  }
  if (t.includes('succès') || t.includes('confirmé') || title.includes('🎉') || title.includes('✅')) {
    return { icon: 'checkmark-circle', color: theme.colors.success, fond: theme.colors.successLight };
  }
  if (t.includes('attention') || t.includes('expir') || t.includes('annul')) {
    return { icon: 'warning', color: theme.colors.warningDark, fond: theme.colors.warningLight };
  }
  return { icon: 'information-circle', color: theme.colors.primary, fond: theme.colors.primaryLight };
}

export const CustomAlertProvider = () => {
  const [current, setCurrent] = useState<AlertOptions | null>(null);
  const currentRef = useRef<AlertOptions | null>(null);
  const queue = useRef<AlertOptions[]>([]);
  const handled = useRef(false);
  const scaleValue = useRef(new Animated.Value(0.92)).current;
  const opacityValue = useRef(new Animated.Value(0)).current;

  const showNext = () => {
    const next = queue.current.shift() || null;
    handled.current = false;
    currentRef.current = next;
    setCurrent(next);
    if (next) {
      scaleValue.setValue(0.92);
      opacityValue.setValue(0);
      Animated.parallel([
        Animated.spring(scaleValue, { toValue: 1, useNativeDriver: true, tension: 70, friction: 8 }),
        Animated.timing(opacityValue, { toValue: 1, duration: 160, useNativeDriver: true }),
      ]).start();
    }
  };

  useEffect(() => {
    alertListener = (opts) => {
      queue.current.push(opts);
      // Rien d'affiché : on montre tout de suite ; sinon l'alerte attend son tour.
      if (!currentRef.current) showNext();
    };
    if (pendingBeforeMount.length) {
      queue.current.push(...pendingBeforeMount.splice(0));
      showNext();
    }
    return () => {
      alertListener = null;
    };
    // showNext ne dépend que de refs stables
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = (action?: () => void) => {
    if (handled.current) return;
    handled.current = true;
    Animated.parallel([
      Animated.timing(scaleValue, { toValue: 0.95, duration: 120, useNativeDriver: true }),
      Animated.timing(opacityValue, { toValue: 0, duration: 120, useNativeDriver: true }),
    ]).start(() => {
      currentRef.current = null;
      setCurrent(null);
      if (action) {
        try {
          action();
        } catch (e) {
          console.warn('[CustomAlert] Erreur dans le bouton :', e);
        }
      }
      // L'action a pu ouvrir une nouvelle alerte (déjà affichée) : sinon, la suivante en attente.
      if (!currentRef.current) showNext();
    });
  };

  if (!current) return null;

  const buttons: AlertButton[] = current.buttons && current.buttons.length > 0 ? current.buttons : [{ text: 'OK' }];
  const cancelButton = buttons.find((b) => b.style === 'cancel');
  const dismiss = () => {
    if (cancelButton) close(cancelButton.onPress);
    else if (buttons.length === 1) close(buttons[0].onPress);
    // Plusieurs choix sans « cancel » : l'utilisateur doit choisir.
  };
  const { icon, color, fond } = apparence(current.title);
  const vertical = buttons.length > 2;

  return (
    <Modal transparent visible animationType="none" onRequestClose={dismiss} statusBarTranslucent>
      <Pressable style={styles.overlay} onPress={dismiss} accessibilityRole="none">
        <Animated.View
          style={[styles.alertBox, { opacity: opacityValue, transform: [{ scale: scaleValue }] }]}
          onStartShouldSetResponder={() => true}
          accessibilityRole="alert"
        >
          <View style={[styles.iconContainer, { backgroundColor: fond }]}>
            <Ionicons name={icon} size={30} color={color} />
          </View>
          <Text style={styles.title}>{current.title}</Text>
          {current.message ? <Text style={styles.message}>{current.message}</Text> : null}

          <View style={[styles.buttonContainer, vertical && styles.buttonContainerVertical]}>
            {buttons.map((btn, index) => {
              const isCancel = btn.style === 'cancel';
              const isDestructive = btn.style === 'destructive';
              return (
                <Pressable
                  key={`${btn.text}-${index}`}
                  accessibilityRole="button"
                  onPress={() => close(btn.onPress)}
                  style={({ pressed }) => [
                    styles.button,
                    isCancel && styles.buttonCancel,
                    isDestructive && styles.buttonDestructive,
                    vertical && styles.buttonVertical,
                    pressed && styles.buttonPressed,
                  ]}
                >
                  <Text
                    style={[styles.buttonText, isCancel && styles.buttonTextCancel]}
                    numberOfLines={2}
                  >
                    {btn.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: COULEURS.voile,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  alertBox: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: theme.colors.white,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    shadowColor: COULEURS.encre,
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 12,
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: COULEURS.encre,
    textAlign: 'center',
    marginBottom: 8,
  },
  message: {
    fontSize: 15,
    color: theme.colors.textLight,
    textAlign: 'center',
    marginBottom: 22,
    lineHeight: 22,
  },
  buttonContainer: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },
  buttonContainerVertical: {
    flexDirection: 'column',
  },
  button: {
    flex: 1,
    minHeight: 48,
    backgroundColor: theme.colors.primary,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonVertical: {
    flex: 0,
    width: '100%',
  },
  buttonCancel: {
    backgroundColor: theme.colors.white,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
  },
  buttonDestructive: {
    backgroundColor: theme.colors.error,
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonText: {
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  buttonTextCancel: {
    color: COULEURS.encre,
  },
});
