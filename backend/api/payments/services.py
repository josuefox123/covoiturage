import logging
import uuid
import urllib.parse
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from django.conf import settings
from ..models import Booking, Payment, Ride
from ..fcm import create_and_send_notification
from .feexpay import FeexPayClient
from api.textes.lieux import lieu_lisible

logger = logging.getLogger(__name__)

def is_valid_uuid(val):
    if not val:
        return False
    try:
        uuid.UUID(str(val).strip())
        return True
    except (ValueError, AttributeError, TypeError):
        return False

class PaymentService:
    @staticmethod
    def initiate_payment(booking_id, user):
        """
        Initialise une transaction de paiement pour une réservation.
        Idempotence : si une transaction de paiement PENDING existe déjà pour cette réservation,
        on retourne celle-ci au lieu d'en recréer une nouvelle.
        """
        try:
            booking = Booking.objects.get(id=booking_id)
        except Booking.DoesNotExist:
            raise ValidationError({"error": "Réservation introuvable."})

        # Vérifier que la réservation appartient bien à l'utilisateur connecté
        if booking.passenger != user:
            raise ValidationError({"error": "Cette réservation ne vous appartient pas."})

        # Vérifier le statut de la réservation
        if booking.status not in ['pending_payment', 'pending']:
            raise ValidationError({"error": f"Cette réservation ne peut pas être payée. Statut actuel: {booking.status}"})

        # Vérifier que le trajet n'est pas terminé ou annulé
        if booking.ride and booking.ride.status in ['completed', 'cancelled']:
            raise ValidationError({"error": "Ce trajet est terminé ou annulé. Le paiement n'est plus possible."})

        with transaction.atomic():
            # Rechercher si une transaction PENDING existe déjà pour cette réservation
            existing_payment = Payment.objects.filter(booking=booking, status='PENDING').first()
            
            if existing_payment:
                # Si le montant a changé entre-temps (ex: passage au cashless), on met à jour le montant du paiement
                current_amount = max(100, int(booking.amount_paid_online))
                if existing_payment.amount != current_amount:
                    existing_payment.amount = current_amount
                    existing_payment.save()
                
                transaction_reference = existing_payment.transaction_id
            else:
                # Sinon, on crée une nouvelle référence de transaction unique
                transaction_reference = f"ref_{booking.id.hex[:10]}_{uuid.uuid4().hex[:6]}"
                existing_payment = Payment.objects.create(
                    transaction_id=transaction_reference,
                    amount=max(100, int(booking.amount_paid_online)),
                    user=user,
                    booking=booking,
                    status='PENDING',
                    provider='feexpay'
                )

            amount_to_pay = existing_payment.amount
            description = f"Paiement Zemy - Trajet {lieu_lisible(booking.ride.departure_location)} -> {lieu_lisible(booking.ride.arrival_location)}"

            # Signer le payload pour sécuriser le checkout de paiement contre la modification des paramètres
            from django.core.signing import Signer
            signer = Signer()
            token_payload = f"{booking.id}:{transaction_reference}:{amount_to_pay}"
            signature = signer.sign(token_payload)

            import time
            query_params = (
                f"?amount={amount_to_pay}"
                f"&custom_id={booking.id}"
                f"&transaction_id={transaction_reference}"
                f"&fullname={urllib.parse.quote(getattr(user, 'full_name', '') or 'Client Zemy')}"
                f"&email={urllib.parse.quote(getattr(user, 'email', '') or 'client@zemy.bj')}"
                f"&phone={urllib.parse.quote(getattr(user, 'phone', '') or '')}"
                f"&description={urllib.parse.quote(description)}"
                f"&sig={urllib.parse.quote(signature)}"
                f"&_t={int(time.time())}"
            )
            
            return existing_payment, query_params

    @staticmethod
    def verify_payment(transaction_reference):
        """
        Vérifie et valide une transaction auprès de FeexPay.
        Appelé après le retour de la WebView de paiement.
        BUG11 FIX : select_for_update() évite la race condition si deux webhooks arrivent en parallèle.
        """
        # Lock d'abord pour éviter la double validation concurrente
        from django.db.models import Q
        try:
            with transaction.atomic():
                lookup_q = Q(transaction_id=transaction_reference)
                if is_valid_uuid(transaction_reference):
                    lookup_q |= Q(booking_id=transaction_reference)
                payment = Payment.objects.select_for_update().filter(lookup_q).first()

                if not payment and len(str(transaction_reference)) >= 8:
                    clean_ref = str(transaction_reference).replace('-', '')
                    partial_q = Q(transaction_id__icontains=clean_ref)
                    if is_valid_uuid(clean_ref):
                        partial_q |= Q(booking__id=clean_ref)
                    payment = Payment.objects.select_for_update().filter(partial_q).first()
                if not payment:
                    raise ValidationError({"error": "Transaction introuvable."})
        except Exception as e:
            if isinstance(e, ValidationError):
                raise e
            raise ValidationError({"error": "Transaction introuvable."})

        booking = payment.booking
        if not booking:
            raise ValidationError({"error": "Aucune réservation associée à cette transaction."})

        # Éviter de valider deux fois
        if payment.status == 'SUCCESS':
            return payment, "Paiement déjà validé."

        # Interroger FeexPay
        tx_data = FeexPayClient.get_transaction_details(transaction_reference)
        if not tx_data:
            raise ValidationError({"error": "Impossible de récupérer les détails de la transaction auprès de FeexPay."})

        tx_status = tx_data.get('status', '').upper()

        if tx_status in ['SUCCESSFUL', 'SUCCESS', 'APPROVED']:
            with transaction.atomic():
                # Re-verrouiller le trajet pour éviter le surbooking lors de la validation concurrente
                from api.bookings.services import BookingService
                # Vérifier et décrémenter les places sur les segments concernés (sécurité)
                if booking.status != 'confirmed':
                    allocated = BookingService.allocate_seats(booking)
                    if not allocated:
                        raise ValidationError({"error": "Le trajet est complet entre-temps. Paiement annulé."})

                # Mettre à jour le paiement
                payment.status = 'SUCCESS'
                payment.last_verification_at = timezone.now()
                payment.save()

                # Mettre à jour la réservation
                booking.status = 'confirmed'
                booking.payment_status = 'escrow' # Zemy retient les fonds
                booking.transaction_id = transaction_reference
                booking.save()

                from api.websocket.handlers import push_booking_update
                push_booking_update(booking)

                # Créer le ticket
                ticket_number = f"T-{booking.id.hex[:8].upper()}"
                amount_due = int(booking.amount_due_to_driver)

                # BUG1 FIX : on_commit garantit que les notifications partent seulement après commit DB
                _booking = booking
                _ticket = ticket_number
                _amount_due = amount_due
                transaction.on_commit(lambda: create_and_send_notification(
                    user=_booking.passenger,
                    title="Réservation confirmée",
                    message=f"Ticket {_ticket} généré. Votre paiement de {_booking.total_amount} FCFA est validé.",
                    data={'type': 'payment_confirmed', 'booking_id': str(_booking.id), 'screen': 'trips'}
                ))
                if booking.ride.driver:
                    _driver = booking.ride.driver
                    transaction.on_commit(lambda: create_and_send_notification(
                        user=_driver,
                        title="Nouvelle Réservation Payée",
                        message=f"{_booking.passenger.full_name or _booking.passenger.phone} vient de payer sa réservation. Votre gain de {_amount_due} FCFA est sécurisé.",
                        data={'type': 'passenger_paid_driver', 'booking_id': str(_booking.id), 'screen': 'rides'}
                    ))
                
                return payment, "Paiement validé avec succès."
        
        elif tx_status in ['FAILED', 'DECLINED', 'REJECTED']:
            payment.status = 'FAILED'
            payment.last_verification_at = timezone.now()
            payment.save()

            booking.status = 'payment_failed'
            booking.save()
            from api.websocket.handlers import push_booking_update
            push_booking_update(booking)
            return payment, "Paiement refusé."
            
        elif tx_status in ['CANCELLED', 'CANCELED']:
            payment.status = 'CANCELLED'
            payment.last_verification_at = timezone.now()
            payment.save()

            booking.status = 'cancelled'
            booking.save()
            from api.websocket.handlers import push_booking_update
            push_booking_update(booking)
            return payment, "Paiement annulé."
            
        else:
            # En attente ou autre statut
            return payment, f"Transaction en attente (FeexPay: {tx_status})"
