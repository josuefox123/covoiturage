"""
Suivi en direct pour l'équipe Zemy (dashboard).

GET /api/admin/suivi-direct/                 → trajets en cours, positions et photos de chacun
GET /api/admin/users/<uuid>/position/        → position actuelle d'un utilisateur

Les positions n'existent que pendant les trajets en cours : elles sont partagées
par l'application du conducteur et des passagers, puis effacées à la fin du trajet.
Aucune position n'est collectée en dehors d'un trajet.
"""
from datetime import timedelta

from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from ..models import PositionDirect, Ride, User
from ..trajets.views.suivi_direct import (
    POSITION_TROP_ANCIENNE, _reservations_actives, construire_participants, trajet_en_direct,
)


def _resume_trajet(ride):
    return {
        'id': str(ride.id),
        'depart': ride.departure_location,
        'arrivee': ride.arrival_location,
        'date': ride.departure_date.isoformat() if ride.departure_date else None,
        'heure': ride.departure_time.strftime('%H:%M') if ride.departure_time else None,
        'statut': ride.status,
        'places_libres': ride.seats_available,
        'depart_coords': {'lat': ride.departure_latitude, 'lng': ride.departure_longitude}
        if ride.departure_latitude is not None and ride.departure_longitude is not None else None,
        'arrivee_coords': {'lat': ride.arrival_latitude, 'lng': ride.arrival_longitude}
        if ride.arrival_latitude is not None and ride.arrival_longitude is not None else None,
    }


@api_view(['GET'])
@permission_classes([permissions.IsAdminUser])
def suivi_direct_admin(request):
    """Tous les trajets en cours (ou sur le point de partir), avec la position de chacun."""
    maintenant = timezone.now()
    aujourd_hui = timezone.localdate()
    candidats = (
        Ride.objects.filter(status__in=('active', 'started'))
        .filter(Q(status='started') | Q(departure_date__gte=aujourd_hui - timedelta(days=1), departure_date__lte=aujourd_hui + timedelta(days=1)))
        .select_related('driver')
        .order_by('departure_date', 'departure_time')[:200]
    )
    trajets = []
    for ride in candidats:
        if not trajet_en_direct(ride, maintenant):
            continue
        participants = construire_participants(
            request, ride, list(_reservations_actives(ride)), maintenant, True, admin=True,
        )
        trajets.append({**_resume_trajet(ride), 'participants': participants})
    return Response({'trajets': trajets, 'maintenant': maintenant.isoformat()})


@api_view(['GET'])
@permission_classes([permissions.IsAdminUser])
def position_utilisateur_admin(request, pk):
    """Dernière position d'un utilisateur, s'il est dans un trajet en cours."""
    utilisateur = get_object_or_404(User, pk=pk)
    maintenant = timezone.now()
    position = (
        PositionDirect.objects.filter(user=utilisateur, mis_a_jour__gte=maintenant - POSITION_TROP_ANCIENNE)
        .select_related('ride')
        .order_by('-mis_a_jour')
        .first()
    )
    if not position or not trajet_en_direct(position.ride, maintenant):
        return Response({
            'position': None,
            'message': "Aucune position en ce moment : elle n'est partagée que pendant un trajet en cours.",
        })
    ride = position.ride
    return Response({
        'position': {
            'lat': position.latitude, 'lng': position.longitude, 'cap': position.cap,
            'vitesse': position.vitesse, 'precision': position.precision,
            'mis_a_jour': position.mis_a_jour.isoformat(),
            'age_secondes': max(0, int((maintenant - position.mis_a_jour).total_seconds())),
        },
        'role': 'conducteur' if ride.driver_id == utilisateur.id else 'passager',
        'trajet': _resume_trajet(ride),
    })
