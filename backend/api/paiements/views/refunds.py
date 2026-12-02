"""
refunds.py — Gestion des demandes et exécution des remboursements Zemy via FeexPay
"""
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db.models import Q
from django.utils import timezone

from ...models.paiement import RefundRequest
from ...models.reservation import Booking
from ...serializers import RefundRequestSerializer
from ...fcm import create_and_send_notification
from api.services.refund_service import RefundService
from api.services.feexpay_payout_service import FeexPayPayoutService


class RefundRequestViewSet(viewsets.ModelViewSet):
    """
    ViewSet pour la gestion et l'exécution automatisée des remboursements passagers.
    """
    queryset = RefundRequest.objects.all().order_by('-created_at')
    serializer_class = RefundRequestSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_permissions(self):
        # SÉCURITÉ : un passager ou un conducteur ne doit jamais pouvoir modifier ou
        # supprimer une demande (montant, numéro Mobile Money...) avant que l'admin
        # ne l'approuve depuis le dashboard. Seule la création reste ouverte.
        if self.action in ('update', 'partial_update', 'destroy'):
            return [permissions.IsAdminUser()]
        return super().get_permissions()

    def get_queryset(self):
        user = self.request.user
        if getattr(user, 'is_staff', False):
            return self.queryset
        return self.queryset.filter(Q(passenger=user) | Q(driver=user))

    def perform_create(self, serializer):
        """
        Création directe (POST /refund-requests/) utilisée par l'app mobile.
        Le passager, le conducteur et le statut sont déduits de la réservation,
        jamais du corps de la requête, et le montant est plafonné au solde remboursable.
        """
        from rest_framework.exceptions import ValidationError

        booking = serializer.validated_data['booking']
        amount = serializer.validated_data.get('amount')
        is_staff = getattr(self.request.user, 'is_staff', False)

        is_valid, error_msg, _ = RefundService.validate_refund_eligibility(
            booking=booking,
            amount=amount or 0,
            requested_by=self.request.user,
        )
        if not is_valid:
            raise ValidationError({'error': error_msg})

        if RefundRequest.objects.filter(booking=booking, status__in=['pending', 'processing']).exists():
            raise ValidationError({'error': "Une demande de remboursement est déjà en cours pour cette réservation."})

        driver = booking.ride.driver if booking.ride_id else None
        if not driver:
            raise ValidationError({'error': "Conducteur introuvable pour ce trajet."})

        extra = {}
        if not is_staff:
            extra['admin_note'] = None
        if not serializer.validated_data.get('phone_number'):
            extra['phone_number'] = booking.passenger.phone

        serializer.save(
            passenger=booking.passenger,
            driver=driver,
            status='pending',
            refund_reference=RefundRequest.generate_reference(),
            **extra,
        )

    @action(detail=False, methods=['post'], url_path='initiate')
    def initiate(self, request):
        """
        Initie un remboursement autorisé pour une réservation.
        Exécute le virement automatique sans avis admin si le mode automatique est activé.
        """
        booking_id = request.data.get('booking_id')
        amount = request.data.get('amount')
        reason = request.data.get('reason', 'Demande de remboursement passager')
        phone_number = request.data.get('phone_number')
        operator = request.data.get('operator', 'mtn')

        if not booking_id:
            return Response({"error": "booking_id requis."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            booking = Booking.objects.get(id=booking_id)
        except Booking.DoesNotExist:
            return Response({"error": "Réservation introuvable."}, status=status.HTTP_404_NOT_FOUND)

        if not amount:
            amount = booking.amount_paid_online

        try:
            amount_int = int(amount)
        except (ValueError, TypeError):
            return Response({"error": "Montant invalide."}, status=status.HTTP_400_BAD_REQUEST)

        # Validation de sécurité financière
        is_valid, error_msg, _ = RefundService.validate_refund_eligibility(
            booking=booking,
            amount=amount_int,
            requested_by=request.user
        )
        if not is_valid:
            return Response({"error": error_msg}, status=status.HTTP_400_BAD_REQUEST)

        success, refund, msg = RefundService.create_and_process_refund(
            booking=booking,
            amount=amount_int,
            reason=reason,
            phone_number=phone_number,
            operator=operator,
            auto_disburse=True
        )

        if not success or not refund:
            return Response({"error": msg}, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            "success": True,
            "refund_id": str(refund.id),
            "refund_reference": refund.refund_reference,
            "amount": refund.amount,
            "status": refund.status,
            "payment_mode": refund.payment_mode,
            "feexpay_reference": refund.feexpay_reference,
            "message": msg,
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        """
        Action administrateur pour approuver ou relancer un remboursement.
        Déclenche immédiatement le virement FeexPay.
        """
        if not getattr(request.user, 'is_staff', False):
            return Response({"error": "Non autorisé."}, status=status.HTTP_403_FORBIDDEN)

        refund = self.get_object()
        if refund.status in ['refunded', 'approved']:
            return Response({"error": "Ce remboursement a déjà été effectué."}, status=status.HTTP_400_BAD_REQUEST)

        # SÉCURITÉ : revérifier le montant juste avant le virement. Les demandes
        # en attente ne sont pas déduites du solde : sans ce contrôle, plusieurs
        # demandes pour une même réservation pourraient toutes être payées.
        if refund.status in ['pending', 'failed']:
            max_refundable = RefundService.get_refundable_balance(refund.booking)
            if refund.amount <= 0 or refund.amount > max_refundable:
                return Response({
                    "error": (
                        f"Montant de la demande ({refund.amount} FCFA) supérieur au solde "
                        f"remboursable de la réservation ({max_refundable} FCFA)."
                    )
                }, status=status.HTTP_400_BAD_REQUEST)

        success, refund, msg = RefundService.execute_automatic_refund(refund)

        if not success:
            return Response({
                "status": "failed",
                "message": msg,
                "failure_reason": refund.failure_reason,
            }, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            "status": refund.status,
            "message": msg,
            "refund_reference": refund.refund_reference,
            "feexpay_reference": refund.feexpay_reference,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'], url_path='check-status')
    def check_status(self, request, pk=None):
        """
        Consulte le statut d'une opération de remboursement auprès de FeexPay.
        """
        refund = self.get_object()
        if not refund.feexpay_reference:
            return Response({
                "status": refund.status,
                "message": "Aucune référence FeexPay associée à ce remboursement."
            })

        result = FeexPayPayoutService.check_payout_status(refund.feexpay_reference)

        if result.status == 'SUCCESSFUL' and refund.status != 'refunded':
            refund.status = 'refunded'
            refund.refunded_at = timezone.now()
            refund.save()
            refund.booking.payment_status = 'refunded'
            refund.booking.save()
        elif result.status == 'FAILED' and refund.status != 'failed':
            refund.status = 'failed'
            refund.failure_reason = result.error
            refund.failed_at = timezone.now()
            refund.save()

        return Response({
            "refund_id": str(refund.id),
            "refund_reference": refund.refund_reference,
            "feexpay_reference": refund.feexpay_reference,
            "status": refund.status,
            "feexpay_status": result.status,
            "raw_response": result.raw_response
        })

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        if not getattr(request.user, 'is_staff', False):
            return Response({"error": "Non autorisé."}, status=status.HTTP_403_FORBIDDEN)

        refund = self.get_object()
        if refund.status != 'pending':
            return Response({"error": "La demande n'est plus en attente."}, status=status.HTTP_400_BAD_REQUEST)

        # Motif facultatif, expliqué au passager et gardé dans la demande
        motif = str(request.data.get('motif') or request.data.get('reason') or '').strip()[:500]
        refund.status = 'rejected'
        if motif:
            refund.admin_note = motif
        refund.booking.payment_status = 'paid'
        refund.booking.save()
        refund.save()

        message = f"Votre demande de remboursement de {refund.amount} FCFA a été refusée par l'administration."
        if motif:
            message += f" Motif : {motif}"
        create_and_send_notification(
            user=refund.passenger,
            title="Remboursement refusé ❌",
            message=message,
            data={'type': 'refund_rejected', 'refund_id': str(refund.id)}
        )
        return Response({"status": "Remboursement refusé."})
