/**
 * ==============================================================
 * Fichier : planificateurRappels.ts
 *
 * Description :
 * Programme sur le téléphone les notifications de rappel (paiement à faire,
 * offre à accepter, départ imminent). Elles arrivent même application fermée
 * ou sans réseau.
 *
 * À chaque synchronisation, les anciens rappels Zemy sont annulés puis seuls
 * ceux encore utiles sont reprogrammés : un rappel réglé (place payée, demande
 * acceptée) disparaît dès la synchronisation suivante.
 *
 * Utilise expo-notifications, déjà présent dans l'application : compatible
 * avec une mise à jour OTA (aucun nouveau module natif).
 *
 * Projet : Zemy
 * ==============================================================
 */
import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import type { Rappel } from './calculRappels';

const PREFIXE = 'zemy-rappel-';
const CANAL = 'rappels';
/** Plafond de notifications programmées (iOS en accepte 64 au total). */
const MAXIMUM = 30;

let Notifications: any = null;
const isExpoGo =
  (Constants as any).appOwnership === 'expo' ||
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
if (Platform.OS !== 'web' && !isExpoGo) {
  try {
    Notifications = require('expo-notifications');
  } catch {
    Notifications = null;
  }
}

let canalPret = false;

async function preparerCanal() {
  if (canalPret || Platform.OS !== 'android' || !Notifications?.setNotificationChannelAsync) return;
  await Notifications.setNotificationChannelAsync(CANAL, {
    name: 'Rappels Zemy',
    description: 'Paiements à faire, offres à accepter et départs imminents',
    importance: Notifications.AndroidImportance?.MAX ?? 7,
    vibrationPattern: [0, 400, 200, 400],
    lightColor: '#FFC20E',
    sound: 'default',
    enableVibrate: true,
  });
  canalPret = true;
}

/** Annule tous les rappels Zemy programmés (déconnexion, ou avant reprogrammation). */
export async function annulerRappels(): Promise<void> {
  if (!Notifications?.getAllScheduledNotificationsAsync) return;
  try {
    const programmees = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      (programmees || [])
        .filter((n: any) => typeof n?.identifier === 'string' && n.identifier.startsWith(PREFIXE))
        .map((n: any) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
  } catch (e) {
    console.log('[Rappels] Annulation impossible :', e);
  }
}

/** Remplace les rappels programmés par ceux des rappels fournis. */
export async function synchroniserRappels(rappels: Rappel[]): Promise<void> {
  if (!Notifications?.scheduleNotificationAsync) return;
  try {
    await preparerCanal();
    await annulerRappels();
    const maintenant = Date.now();
    const aProgrammer = rappels
      .flatMap((r) => r.notifications.map((n, i) => ({ r, n, id: `${PREFIXE}${r.cle}-${i}` })))
      .filter(({ n }) => n.quand > maintenant + 30 * 1000)
      .sort((a, b) => a.n.quand - b.n.quand)
      .slice(0, MAXIMUM);

    for (const { r, n, id } of aProgrammer) {
      await Notifications.scheduleNotificationAsync({
        identifier: id,
        content: {
          title: n.titre,
          body: n.corps,
          data: { type: 'rappel', ...r.donnees },
          sound: 'default',
          priority: 'max',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes?.DATE ?? 'date',
          date: new Date(n.quand),
          channelId: CANAL,
        },
      });
    }
  } catch (e) {
    // Permission refusée ou module indisponible : le bandeau dans l'application reste affiché.
    console.log('[Rappels] Programmation impossible :', e);
  }
}

/** Notification immédiate (passager qui paie ou annule), hors rappels programmés. */
export async function notifierMaintenant(titre: string, corps: string, donnees: Record<string, string>): Promise<void> {
  if (!Notifications?.scheduleNotificationAsync) return;
  try {
    await preparerCanal();
    await Notifications.scheduleNotificationAsync({
      content: {
        title: titre,
        body: corps,
        data: donnees,
        sound: 'default',
        ...(Platform.OS === 'android' ? { channelId: CANAL } : {}),
      },
      trigger: null,
    });
  } catch (e) {
    console.log('[Rappels] Notification immédiate impossible :', e);
  }
}
