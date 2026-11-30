"""
Zemy — Règles de suppression des données liées à de l'argent.

Une suppression en base efface aussi, en cascade, les réservations, colis,
demandes de remboursement et versements rattachés. Ces fonctions disent si une
suppression ferait disparaître un historique de paiement (à conserver pour la
comptabilité et les litiges) et renvoient alors la raison du refus, sinon None.

Utilisées par les suppressions unitaires de l'API et donc aussi par les
suppressions en groupe du dashboard (qui appellent les mêmes routes).
"""
from django.db.models import Q

STATUTS_PAIEMENT_A_CONSERVER = ('escrow', 'paid', 'refunded')


def raison_refus_reservation(booking):
    if booking.payment_status in STATUTS_PAIEMENT_A_CONSERVER:
        return "Cette réservation a été payée : elle est conservée pour la comptabilité. Annulez-la plutôt."
    if booking.status in ('confirmed', 'started', 'completed'):
        return "Cette réservation est confirmée ou réalisée : annulez-la plutôt que de la supprimer."
    if booking.refund_requests.exists():
        return "Cette réservation a une demande de remboursement : elle est conservée."
    return None


def raison_refus_colis(parcel):
    if parcel.payment_status in STATUTS_PAIEMENT_A_CONSERVER:
        return "Ce colis a été payé : il est conservé pour la comptabilité."
    if parcel.status in ('picked_up', 'in_transit', 'delivered'):
        return "Ce colis est en cours de livraison ou livré : il est conservé."
    return None


def raison_refus_trajet(ride):
    from ..models import Booking, DriverPayout, Parcel

    if Booking.objects.filter(ride=ride).filter(
        Q(payment_status__in=STATUTS_PAIEMENT_A_CONSERVER) | Q(status__in=['started', 'completed'])
    ).exists():
        return "Ce trajet a des réservations payées ou réalisées : il est conservé pour la comptabilité."
    if Parcel.objects.filter(ride=ride, payment_status__in=STATUTS_PAIEMENT_A_CONSERVER).exists():
        return "Ce trajet transporte des colis payés : il est conservé pour la comptabilité."
    if DriverPayout.objects.filter(ride=ride).exists():
        return "Des versements au conducteur sont liés à ce trajet : il est conservé pour la comptabilité."
    return None


def raison_refus_suppression_utilisateur(user, admin):
    from ..models import Booking, DriverPayout, Transaction

    if user.pk == getattr(admin, 'pk', None):
        return "Vous ne pouvez pas supprimer votre propre compte."
    if not user.is_archived:
        return "Archivez d'abord ce compte avant de le supprimer définitivement."
    if user.is_superuser and not getattr(admin, 'is_superuser', False):
        return "Seul un super-administrateur peut supprimer ce compte."
    a_des_paiements = (
        Transaction.objects.filter(user=user, status='completed').exists()
        or DriverPayout.objects.filter(driver=user).exists()
        or Booking.objects.filter(
            Q(passenger=user) | Q(ride__driver=user),
            payment_status__in=STATUTS_PAIEMENT_A_CONSERVER,
        ).exists()
    )
    if a_des_paiements:
        return "Ce compte a un historique de paiements : il reste archivé pour la comptabilité."
    return None
