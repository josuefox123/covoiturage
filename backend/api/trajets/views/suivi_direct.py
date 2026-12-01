"""
Suivi en direct d'un trajet : qui est où.

GET  /api/rides/<id>/live/  → positions du conducteur et des passagers
POST /api/rides/<id>/live/  → envoie sa position, reçoit celles de tout le monde

Règles :
- réservé au conducteur et aux passagers dont la place est confirmée et payée
  (et à l'équipe Zemy) ;
- uniquement pendant le trajet : de 30 min avant le départ jusqu'à la fin
  (24 h au plus), trajet ni annulé ni terminé ;
- les passagers apparaissent par leur prénom ; aucun numéro de téléphone n'est
  renvoyé ; une position de plus de 30 min n'est plus montrée.
"""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response

from django.shortcuts import get_object_or_404

from ...models import Booking, PositionDirect, Ride

BENIN = ZoneInfo('Africa/Porto-Novo')
AVANT_DEPART = timedelta(minutes=30)
APRES_DEPART = timedelta(hours=24)
POSITION_TROP_ANCIENNE = timedelta(minutes=30)
STATUTS_PASSAGER = ('confirmed', 'started', 'active')
PAIEMENTS_OK = ('escrow', 'paid')


def _depart(ride):
    return timezone.make_aware(datetime.combine(ride.departure_date, ride.departure_time), BENIN)


def trajet_en_direct(ride, maintenant=None):
    """Le trajet est-il en cours (ou sur le point de commencer) ?"""
    if ride.status not in ('active', 'started'):
        return False
    maintenant = maintenant or timezone.now()
    depart = _depart(ride)
    return depart - AVANT_DEPART <= maintenant <= depart + APRES_DEPART


def _reservations_actives(ride):
    return (
        Booking.objects.filter(ride=ride, status__in=STATUTS_PASSAGER, payment_status__in=PAIEMENTS_OK)
        .select_related('passenger')
    )


def _initiales(nom):
    morceaux = [m for m in (nom or '').replace('-', ' ').split() if m]
    return ''.join(m[0] for m in morceaux[:2]).upper() or '?'


def _prenom(user):
    nom = (getattr(user, 'full_name', '') or '').strip()
    return nom.split()[0] if nom else 'Passager'


def _avatar(request, user):
    avatar = getattr(user, 'avatar', None)
    if avatar and getattr(avatar, 'name', ''):
        try:
            return request.build_absolute_uri(avatar.url)
        except Exception:
            return None
    return None


def _float(valeur, minimum, maximum):
    try:
        nombre = float(valeur)
    except (TypeError, ValueError):
        return None
    return nombre if minimum <= nombre <= maximum else None


def construire_participants(request, ride, reservations, maintenant, en_direct, moi_id=None, admin=False):
    """
    Conducteur + passagers payés, avec leur dernière position (si le trajet est en direct).
    Vue passager/conducteur : prénom des passagers, aucun numéro.
    Vue administrateur (admin=True) : nom complet et téléphone de chacun.
    """
    positions = {}
    if en_direct:
        positions = {
            p.user_id: p for p in PositionDirect.objects.filter(
                ride=ride, mis_a_jour__gte=maintenant - POSITION_TROP_ANCIENNE,
            )
        }

    def position_de(personne_id):
        p = positions.get(personne_id)
        if not p:
            return None
        return {
            'lat': p.latitude, 'lng': p.longitude, 'cap': p.cap, 'vitesse': p.vitesse,
            'precision': p.precision, 'mis_a_jour': p.mis_a_jour.isoformat(),
            'age_secondes': max(0, int((maintenant - p.mis_a_jour).total_seconds())),
        }

    def complement(personne):
        return {'nom_complet': (personne.full_name or '').strip(), 'telephone': personne.phone} if admin else {}

    conducteur = ride.driver
    nom_conducteur = (conducteur.full_name or '').strip() or 'Conducteur'
    participants = [{
        'id': str(conducteur.id),
        'role': 'conducteur',
        'moi': conducteur.id == moi_id,
        'nom': nom_conducteur,
        'initiales': _initiales(nom_conducteur),
        'avatar': _avatar(request, conducteur),
        'position': position_de(conducteur.id),
        **complement(conducteur),
    }]
    for b in reservations:
        passager = b.passenger
        participants.append({
            'id': str(passager.id),
            'role': 'passager',
            'moi': passager.id == moi_id,
            'nom': (passager.full_name or '').strip() or _prenom(passager) if admin else _prenom(passager),
            'initiales': _initiales(passager.full_name or _prenom(passager)),
            'avatar': _avatar(request, passager),
            'position': position_de(passager.id),
            'a_bord': b.status == 'started',
            'places': b.seats_booked,
            'point_montee': {
                'lat': b.departure_latitude, 'lng': b.departure_longitude,
                'adresse': b.departure_location or ride.departure_location,
            } if b.departure_latitude is not None and b.departure_longitude is not None else None,
            **complement(passager),
        })
    return participants


class SuiviDirectMixin:
    """Action « live » du RideViewSet."""

    @action(detail=True, methods=['get', 'post'], url_path='live')
    def live(self, request, pk=None):
        ride = get_object_or_404(Ride.objects.select_related('driver'), pk=pk)
        user = request.user
        reservations = list(_reservations_actives(ride))
        est_conducteur = ride.driver_id == user.id
        est_passager = any(b.passenger_id == user.id for b in reservations)
        if not (est_conducteur or est_passager or getattr(user, 'is_staff', False)):
            return Response({'error': "Vous ne faites pas partie de ce trajet."}, status=status.HTTP_403_FORBIDDEN)

        maintenant = timezone.now()
        en_direct = trajet_en_direct(ride, maintenant)

        if request.method == 'POST' and (est_conducteur or est_passager):
            if not en_direct:
                return Response(
                    {'error': "Le partage de position n'est possible que pendant le trajet.", 'en_direct': False},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            lat = _float(request.data.get('latitude'), -90, 90)
            lng = _float(request.data.get('longitude'), -180, 180)
            if lat is None or lng is None:
                return Response({'error': 'Position invalide.'}, status=status.HTTP_400_BAD_REQUEST)
            PositionDirect.objects.update_or_create(
                ride=ride, user=user,
                defaults={
                    'latitude': lat, 'longitude': lng,
                    'cap': _float(request.data.get('cap'), 0, 360),
                    'vitesse': _float(request.data.get('vitesse'), 0, 300),
                    'precision': _float(request.data.get('precision'), 0, 100000),
                },
            )
            if est_conducteur:
                # Compatibilité avec les anciennes versions de l'application
                ride.driver_latitude, ride.driver_longitude = lat, lng
                ride.save(update_fields=['driver_latitude', 'driver_longitude'])

        participants = construire_participants(request, ride, reservations, maintenant, en_direct, moi_id=user.id)

        return Response({
            'en_direct': en_direct,
            'statut_trajet': ride.status,
            'participants': participants,
            'maintenant': maintenant.isoformat(),
        })
