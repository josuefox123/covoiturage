/**
 * ==============================================================
 * Fichier : position.ts
 *
 * Description :
 * Partage de position dans la messagerie (comme WhatsApp) :
 * position actuelle + adresse lisible, aperçu de carte, ouverture
 * dans l'application de cartes du téléphone.
 *
 * Projet : Zemy
 * ==============================================================
 */
import { Linking, Platform } from 'react-native';
import * as Location from 'expo-location';

/** Même clé Google que les autres cartes de l'application. */
const CLE_CARTES = 'AIzaSyDeQDN8_mfUVNcb37Tg1FsiMaBoCuYOgrc';

export interface PositionPartagee {
  lat: number;
  lng: number;
  /** Précision en mètres, si le téléphone la donne. */
  precision?: number | null;
  /** Adresse lisible (« Rue 12.345, Cotonou »), si on a pu la trouver. */
  adresse?: string | null;
}

export class ErreurPosition extends Error {
  constructor(public raison: 'permission' | 'indisponible', message: string) {
    super(message);
  }
}

/** Image d'aperçu de carte centrée sur la position, avec un repère. */
export function urlCarteStatique(lat: number, lng: number, largeur = 280, hauteur = 150): string {
  const point = `${lat.toFixed(6)},${lng.toFixed(6)}`;
  return (
    'https://maps.googleapis.com/maps/api/staticmap'
    + `?center=${point}&zoom=16&size=${largeur}x${hauteur}&scale=2`
    + `&markers=color:0x2563EB%7C${point}&key=${CLE_CARTES}`
  );
}

/** Ouvre la position dans Google Maps / Plans (ou le navigateur à défaut). */
export function ouvrirDansCartes(lat: number, lng: number, libelle?: string | null) {
  const web = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  const nom = encodeURIComponent(libelle || 'Position partagée');
  const natif = Platform.select({
    ios: `maps:0,0?q=${nom}@${lat},${lng}`,
    android: `geo:0,0?q=${lat},${lng}(${nom})`,
    default: web,
  }) as string;
  Linking.openURL(natif).catch(() => Linking.openURL(web).catch(() => {}));
}

/** Transforme le résultat du géocodage inverse en une adresse courte. */
function adresseLisible(r?: Location.LocationGeocodedAddress | null): string | null {
  if (!r) return null;
  const rue = [r.streetNumber, r.street].filter(Boolean).join(' ') || r.name || '';
  const quartier = r.district || r.subregion || '';
  const ville = r.city || r.region || '';
  const morceaux = [rue, quartier, ville].map((m) => (m || '').trim()).filter(Boolean);
  // Supprime les doublons (« Cotonou, Cotonou »)
  const uniques = morceaux.filter((m, i) => morceaux.findIndex((x) => x.toLowerCase() === m.toLowerCase()) === i);
  return uniques.length ? uniques.join(', ') : null;
}

/**
 * Position actuelle du téléphone, avec l'adresse si possible.
 * Lève ErreurPosition('permission') si l'utilisateur refuse l'accès.
 */
export async function obtenirPositionActuelle(): Promise<PositionPartagee> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    throw new ErreurPosition('permission', 'Autorisez Zemy à utiliser votre position pour la partager.');
  }

  let coords: Location.LocationObjectCoords | null = null;
  try {
    const actuelle = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 15000)),
    ]);
    coords = actuelle?.coords ?? null;
  } catch {
    coords = null;
  }
  if (!coords) {
    const derniere = await Location.getLastKnownPositionAsync().catch(() => null);
    coords = derniere?.coords ?? null;
  }
  if (!coords) {
    throw new ErreurPosition('indisponible', 'Position introuvable. Activez la localisation (GPS) puis réessayez.');
  }

  let adresse: string | null = null;
  try {
    const resultats = await Location.reverseGeocodeAsync({ latitude: coords.latitude, longitude: coords.longitude });
    adresse = adresseLisible(resultats?.[0]);
  } catch {
    adresse = null; // pas d'adresse : on partage quand même les coordonnées
  }

  return { lat: coords.latitude, lng: coords.longitude, precision: coords.accuracy ?? null, adresse };
}
