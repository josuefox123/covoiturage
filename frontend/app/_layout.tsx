/**
 * ==============================================================
 * Fichier :
 * _layout.tsx
 *
 * Description :
 * Composant ou logique de l'application Zemy.
 *
 * Projet :
 * Zemy
 * ==============================================================
 */
import React, { useState } from 'react';
import { LogBox } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { POLICES_ZEMY, PolicesPretesContext } from '../src/theme/typographie/polices';

LogBox.ignoreAllLogs(true);
if (typeof console !== 'undefined') {
  const origWarn = console.warn;
  console.warn = (...args: any[]) => {
    if (
      typeof args[0] === 'string' &&
      (args[0].includes('[Reanimated]') || args[0].includes('expo-notifications'))
    ) {
      return;
    }
    origWarn(...args);
  };
}
import { Stack, usePathname } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import AnimatedSplash from '../src/components/AnimatedSplash';
import { AuthProvider } from '../src/context/AuthContext';
import { BadgeProvider } from '../src/context/BadgeContext';
import { RappelsProvider } from '../src/features/rappels/RappelsContext';
import { ConsentementProvider } from '../src/features/legal/ConsentementContext';
import EcranConsentement from '../src/features/legal/EcranConsentement';
import { theme } from '../src/styles/theme';
import LiveRideModal from '../src/components/LiveRideModal';
import BookingRequestModal from '../src/components/BookingRequestModal';
import { CustomAlertProvider } from '../src/utils/CustomAlert';
import { useNotifications } from '../src/hooks/useNotifications';
import { useAppUpdates } from '../src/hooks/useAppUpdates';
import UpdateModal from '../src/components/UpdateModal';

/**
 * Composant interne qui gère les mises à jour Over-The-Air (EAS Update).
 */
function UpdatesInitializer() {
  const updateState = useAppUpdates();
  const pathname = usePathname();
  // Jamais d'invitation à redémarrer pendant un paiement : elle attendra l'écran suivant.
  const duringPayment = /^\/payment/.test(pathname || '');
  return (
    <UpdateModal
      isAvailable={updateState.isAvailable && !duringPayment}
      isDownloading={updateState.isDownloading}
      progress={updateState.progress}
      statusText={updateState.statusText}
      error={updateState.error}
      onStartUpdate={updateState.startUpdate}
      onDismiss={updateState.dismissUpdate}
      onRetry={updateState.retryUpdate}
    />
  );
}

/**
 * Composant interne qui initialise les notifications push.
 * Doit être un enfant de <AuthProvider> pour accéder au token JWT.
 */
function NotificationInitializer() {
  // Le hook gère tout : permission, token FCM, envoi au backend, deep links
  useNotifications();
  return null;
}

/**
 * Composant RootLayout.
 *
 * Responsabilités :
 * - Affichage et gestion de l'état lié à RootLayout.
 */
export default function RootLayout() {
  const [splashDone, setSplashDone] = useState(false);
  const [queryClient] = useState(() => new QueryClient());
  // Police Figtree : chargée pendant l'écran de démarrage ; en cas d'échec,
  // l'application garde simplement la police du téléphone.
  const [policesChargees, erreurPolices] = useFonts(POLICES_ZEMY);

  return (
    <PolicesPretesContext.Provider value={policesChargees && !erreurPolices}>
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <AuthProvider>
            <BadgeProvider>
            <RappelsProvider>
            <ConsentementProvider>
        <StatusBar style="dark" />

        {/* Initialisation silencieuse des notifications push */}
        <NotificationInitializer />

        {/* Show the animated splash until animation completes */}
        {!splashDone && <AnimatedSplash onFinish={() => setSplashDone(true)} />}

        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.colors.background },
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
          <Stack.Screen name="(tabs)" options={{ animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="ride/[id]" options={{ presentation: 'modal', headerShown: false, animation: 'slide_from_bottom' }} />
          <Stack.Screen name="chat/[id]" options={{ presentation: 'card', headerShown: false }} />
          <Stack.Screen name="support_chat" options={{ presentation: 'modal', headerShown: false, animation: 'slide_from_bottom' }} />
          <Stack.Screen name="weather" options={{ presentation: 'card', headerShown: false, animation: 'slide_from_right' }} />
          <Stack.Screen name="payment" options={{ presentation: 'modal', headerShown: false, animation: 'slide_from_bottom' }} />
          <Stack.Screen name="profile" options={{ headerShown: false, animation: 'slide_from_right' }} />
        </Stack>
        <LiveRideModal />
        <BookingRequestModal />
        {/* Acceptation des CGU et de la politique de confidentialité (une fois par version) */}
        <EcranConsentement />
        <CustomAlertProvider />
        {/* Vérification et alerte de mise à jour instantanée EAS Update (au premier plan) */}
        <UpdatesInitializer />
            </ConsentementProvider>
            </RappelsProvider>
            </BadgeProvider>
          </AuthProvider>
        </SafeAreaProvider>
    </GestureHandlerRootView>
    </QueryClientProvider>
    </PolicesPretesContext.Provider>
  );
}