import type { VehiculeCarte } from '../carte/vehiculeCarte';

export interface SearchLocationResult {
  id: string;
  name: string;
  display_name: string;
  latitude: number;
  longitude: number;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    suburb?: string;
    neighbourhood?: string;
    road?: string;
    country?: string;
  };
  source: 'nominatim' | 'local';
}

export interface LocationData {
  latitude: number;
  longitude: number;
  name: string;
  address?: string;
  city?: string;
  country?: string;
  distanceText?: string;
  distKm?: number;
  note?: string;
}

export type ModeChoixLieu = 'depart' | 'arrivee' | 'etape';

export interface LocationPickerProps {
  onLocationSelected: (location: LocationData) => void;
  onCancel: () => void;
  initialLocation?: LocationData;
  title?: string;
  /** Ce que l'on choisit : départ, arrivée ou étape (couleurs, épingle, textes) */
  mode?: ModeChoixLieu;
  /** Départ déjà choisi (mode arrivée) : montré sur la carte, route tracée jusqu'à l'arrivée */
  depart?: LocationData | null;
  /** Arrivée déjà choisie (mode départ) : montrée sur la carte, route tracée depuis le départ */
  arrivee?: LocationData | null;
  /** Véhicule du conducteur, dessiné au point de départ */
  vehicule?: VehiculeCarte | null;
}

