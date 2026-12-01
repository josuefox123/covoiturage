"""
Ordre des étapes d'un trajet : dans l'ordre où on les rencontre sur la route.

Les étapes envoyées par l'application peuvent arriver dans le désordre (ordre de
saisie). Demandées telles quelles à Google, elles produisent un itinéraire en
zigzag (Cotonou → Dassa → Bohicon → Parakou), et la recherche de trajets
(qui exige que la ville de départ du passager précède sa ville d'arrivée) se
trompe. On les range donc d'abord le long de l'itinéraire de base, sans étape.
"""
import logging
import math
from typing import Any, Dict, List, Optional, Tuple

from ...calculs.calcul_distance import haversine_km

logger = logging.getLogger(__name__)


def _coords(etape: Dict[str, Any]) -> Optional[Tuple[float, float]]:
    lat = etape.get('latitude', etape.get('lat'))
    lon = etape.get('longitude', etape.get('lon', etape.get('lng')))
    try:
        return (float(lat), float(lon)) if lat is not None and lon is not None else None
    except (TypeError, ValueError):
        return None


def _avancement_sur_trace(point: Tuple[float, float], trace: List[Tuple[float, float]]) -> float:
    """Km parcourus depuis le départ jusqu'au point du tracé le plus proche."""
    meilleur, km, cumul = math.inf, 0.0, 0.0
    for i, pt in enumerate(trace):
        if i > 0:
            cumul += haversine_km(trace[i - 1][0], trace[i - 1][1], pt[0], pt[1])
        d = haversine_km(point[0], point[1], pt[0], pt[1])
        if d < meilleur:
            meilleur, km = d, cumul
    return km


def _projection(point: Tuple[float, float], depart: Tuple[float, float], arrivee: Tuple[float, float]) -> float:
    """Avancement le long de la ligne droite départ → arrivée (secours sans tracé)."""
    cos_lat = math.cos(math.radians((depart[0] + arrivee[0]) / 2))
    ax, ay = (arrivee[1] - depart[1]) * cos_lat, arrivee[0] - depart[0]
    px, py = (point[1] - depart[1]) * cos_lat, point[0] - depart[0]
    longueur = ax * ax + ay * ay
    return (px * ax + py * ay) / longueur if longueur else 0.0


def ordonner_etapes(
    etapes: Optional[List[Dict[str, Any]]],
    depart: Tuple[float, float],
    arrivee: Tuple[float, float],
    trace: Optional[List[Tuple[float, float]]] = None,
) -> List[Dict[str, Any]]:
    """
    Range les étapes dans l'ordre de la route. `trace` : itinéraire de base (sans
    étape) ; s'il n'est pas fourni, on le demande à Google, et à défaut on se
    contente de la ligne droite départ → arrivée. Les étapes sans coordonnées
    gardent leur place relative, en fin de liste.
    """
    etapes = list(etapes or [])
    if len(etapes) < 2:
        return etapes

    if trace is None:
        try:
            from ...cartographie.routes import RoutesOrchestrator
            trace, _legs, resolu = RoutesOrchestrator.get_route(
                origin_lat=depart[0], origin_lon=depart[1], dest_lat=arrivee[0], dest_lon=arrivee[1], stopovers=[],
            )
            if not resolu:
                trace = None
        except Exception as e:  # pas de réseau, quota… : on se rabat sur la ligne droite
            logger.warning(f"[ETAPES] Itinéraire de base indisponible : {e}")
            trace = None

    def cle(item):
        index, etape = item
        point = _coords(etape)
        if point is None:
            return (1, 0.0, index)
        avancement = _avancement_sur_trace(point, trace) if trace and len(trace) > 1 else _projection(point, depart, arrivee)
        return (0, avancement, index)

    return [e for _, e in sorted(enumerate(etapes), key=cle)]
