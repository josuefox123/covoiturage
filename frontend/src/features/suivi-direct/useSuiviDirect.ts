/**
 * ==============================================================
 * Fichier : useSuiviDirect.ts
 *
 * Description :
 * Suivi en direct d'un trajet : toutes les 3 secondes, l'application
 * envoie sa position (si le partage est activé) et reçoit celles du
 * conducteur et des passagers — un seul appel : POST /rides/<id>/live/.
 *
 * Projet : Zemy
 * ==============================================================
 */
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { getMediaUrl } from '../../utils/media';

export interface PositionParticipant {
  lat: number;
  lng: number;
  cap?: number | null;
  vitesse?: number | null;
  precision?: number | null;
  mis_a_jour: string;
  age_secondes: number;
}

export interface Participant {
  id: string;
  role: 'conducteur' | 'passager';
  moi: boolean;
  nom: string;
  initiales: string;
  avatar?: string | null;
  position: PositionParticipant | null;
  a_bord?: boolean;
  places?: number;
  point_montee?: { lat: number; lng: number; adresse?: string | null } | null;
  /** Couleur attribuée sur la carte et dans le panneau. */
  couleur: string;
}

export interface MaPosition {
  lat: number;
  lon: number;
  cap?: number | null;
  vitesse?: number | null;
  precision?: number | null;
}

const INTERVALLE = 3000;
const COULEUR_CONDUCTEUR = '#10B981';
const COULEUR_MOI = '#2563EB';
const COULEURS_PASSAGERS = ['#7C3AED', '#E11D48', '#F59E0B', '#0EA5E9', '#DB2777', '#14B8A6', '#9333EA'];

function colorer(liste: Omit<Participant, 'couleur'>[]): Participant[] {
  let i = 0;
  return liste.map((p) => ({
    ...p,
    avatar: getMediaUrl(p.avatar) || null,
    couleur: p.moi ? COULEUR_MOI : p.role === 'conducteur' ? COULEUR_CONDUCTEUR : COULEURS_PASSAGERS[i++ % COULEURS_PASSAGERS.length],
  }));
}

export function useSuiviDirect({ rideId, actif, maPosition, partager }: {
  rideId?: string | null;
  actif: boolean;
  maPosition: MaPosition | null;
  partager: boolean;
}) {
  const { authFetch } = useAuth();
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [derniereMaj, setDerniereMaj] = useState<number | null>(null);
  const [enLigne, setEnLigne] = useState(true);
  const [enDirect, setEnDirect] = useState(true);
  const positionRef = useRef(maPosition);
  positionRef.current = maPosition;

  useEffect(() => {
    if (!rideId || !actif) {
      setParticipants([]);
      return;
    }
    let arret = false;
    let minuterie: ReturnType<typeof setTimeout> | null = null;
    // Après un refus « hors trajet », on se contente de lire pendant une minute
    let lectureSeuleJusqua = 0;

    const tour = async () => {
      const p = positionRef.current;
      const envoyer = partager && !!p && Date.now() > lectureSeuleJusqua;
      try {
        const res = await authFetch(
          `/rides/${rideId}/live/`,
          envoyer && p
            ? {
                method: 'POST',
                body: JSON.stringify({
                  latitude: Number(p.lat.toFixed(6)),
                  longitude: Number(p.lon.toFixed(6)),
                  cap: p.cap != null && p.cap >= 0 ? Math.round(p.cap) : null,
                  vitesse: p.vitesse != null && p.vitesse >= 0 ? Math.round(p.vitesse) : null,
                  precision: p.precision != null ? Math.round(p.precision) : null,
                }),
              }
            : undefined,
        );
        if (arret) return;
        if (Array.isArray(res?.participants)) {
          setParticipants(colorer(res.participants));
          setDerniereMaj(Date.now());
          setEnDirect(res.en_direct !== false);
        }
        setEnLigne(true);
      } catch (e: any) {
        if (arret) return;
        if (e?.status === 403) return; // plus participant : on arrête
        if (e?.status === 400) lectureSeuleJusqua = Date.now() + 60000;
        else setEnLigne(false);
      }
      if (!arret) minuterie = setTimeout(tour, INTERVALLE);
    };

    tour();
    return () => {
      arret = true;
      if (minuterie) clearTimeout(minuterie);
    };
  }, [rideId, actif, partager, authFetch]);

  return { participants, derniereMaj, enLigne, enDirect };
}

/** Distance en mètres entre deux points. */
export function distanceMetres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export function distanceLisible(metres: number): string {
  if (metres < 995) return `${Math.max(10, Math.round(metres / 10) * 10)} m`;
  return `${(metres / 1000).toFixed(metres < 10000 ? 1 : 0).replace('.', ',')} km`;
}

export function fraicheur(ageSecondes: number): string {
  if (ageSecondes < 15) return "à l'instant";
  if (ageSecondes < 60) return `il y a ${ageSecondes} s`;
  const minutes = Math.round(ageSecondes / 60);
  return `il y a ${minutes} min`;
}
