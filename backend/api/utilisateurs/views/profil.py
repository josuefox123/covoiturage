from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone
from drf_spectacular.utils import extend_schema
import math
import secrets

from ...models.utilisateur import User, UserPreference
from ...models.parametres import AuditLog
from ...models.avis import UserRating
from ...models.reservation import Booking
from ...models.trajet import Ride
from ...serializers import UserSerializer, AdminUserSerializer, UserPreferenceSerializer
from ...fcm import create_and_send_notification

class UserViewSet(viewsets.ModelViewSet):
    """
    ViewSet permettant de gérer les utilisateurs (CRUD).
    """
    permission_classes = [permissions.IsAuthenticated]

    def get_permissions(self):
        # SÉCURITÉ : la création directe de comptes (POST /users/) est une action
        # d'administration (dashboard). Les utilisateurs passent par /auth/register/.
        if getattr(self, 'action', None) == 'create':
            return [permissions.IsAdminUser()]
        return super().get_permissions()

    def get_serializer_class(self):
        if self.request.user and getattr(self.request.user, 'is_staff', False):
            return AdminUserSerializer
        return UserSerializer

    def update(self, request, *args, **kwargs):
        # Depuis l'application, changer son email ou son numéro demande le mot de passe actuel
        # (current_password). Les administrateurs modifient les comptes sans cette étape.
        if not getattr(request.user, 'is_staff', False):
            from ..identifiants import refus_sans_mot_de_passe
            refus = refus_sans_mot_de_passe(self.get_object(), request.data)
            if refus is not None:
                return refus
        return super().update(request, *args, **kwargs)

    def perform_update(self, serializer):
        # Pour les utilisateurs non-administrateurs, on bloque la modification de champs de privilège ou de réputation
        if not getattr(self.request.user, 'is_staff', False):
            serializer.save(
                is_staff=serializer.instance.is_staff,
                is_superuser=serializer.instance.is_superuser,
                is_verified=serializer.instance.is_verified,
                is_active=serializer.instance.is_active,
                is_archived=serializer.instance.is_archived,
                rating=serializer.instance.rating,
                parcels_completed=serializer.instance.parcels_completed,
                parcel_rating=serializer.instance.parcel_rating,
            )
        else:
            serializer.save()

    def get_queryset(self):
        user = self.request.user
        if user.is_authenticated and getattr(user, 'is_staff', False):
            if self.action == 'list':
                qs = User.objects.filter(is_archived=False)
                query_params = getattr(self.request, 'query_params', None) or getattr(self.request, 'GET', {})
                is_staff_param = query_params.get('is_staff')
                if is_staff_param == 'true':
                    qs = qs.filter(is_staff=True)
                elif is_staff_param == 'false':
                    qs = qs.filter(is_staff=False)
                return qs.prefetch_related('legal_consents').order_by('-created_at')
            return User.objects.all().prefetch_related('legal_consents').order_by('-created_at')
        if user.is_authenticated:
            return User.objects.filter(id=user.id, is_archived=False)
        return User.objects.none()

    @action(detail=False, methods=['post'], url_path='check_phone', permission_classes=[permissions.AllowAny])
    def check_phone(self, request):
        raw_phone = request.data.get('phone', '')
        from .helpers import normalize_phone
        norm = normalize_phone(raw_phone)
        qs = User.objects.filter(phone=norm)
        if request.user and request.user.is_authenticated:
            qs = qs.exclude(id=request.user.id)
        return Response({'exists': qs.exists(), 'phone': norm})

    @action(detail=False, methods=['post'], url_path='check_email', permission_classes=[permissions.AllowAny])
    def check_email(self, request):
        email = request.data.get('email', '').strip().lower()
        qs = User.objects.filter(email__iexact=email)
        if request.user and request.user.is_authenticated:
            qs = qs.exclude(id=request.user.id)
        return Response({'exists': qs.exists(), 'email': email})

    @action(detail=False, methods=['post'], url_path='create-admin', permission_classes=[permissions.IsAdminUser])
    def create_admin(self, request):
        full_name = request.data.get('full_name')
        email = request.data.get('email')
        phone = request.data.get('phone')

        if not email or not full_name:
            return Response({"error": "Nom et email sont requis."}, status=status.HTTP_400_BAD_REQUEST)
        
        if User.objects.filter(email=email).exists():
            return Response({"error": "Un utilisateur avec cet email existe déjà."}, status=status.HTTP_400_BAD_REQUEST)
        
        if phone and User.objects.filter(phone=phone).exists():
            return Response({"error": "Un utilisateur avec ce téléphone existe déjà."}, status=status.HTTP_400_BAD_REQUEST)

        password = secrets.token_hex(6)
        
        with transaction.atomic():
            user = User.objects.create(
                email=email,
                full_name=full_name,
                phone=phone,
                is_staff=True,
                is_active=True,
                is_verified=True
            )
            user.set_password(password)
            user.save()
            
            from django.core.mail import EmailMultiAlternatives
            from django.conf import settings
            subject = "Création de votre compte Administrateur Zemy"
            html_message = f"""
            <!DOCTYPE html>
            <html>
            <head><meta charset="utf-8"></head>
            <body style="font-family: Arial, sans-serif; background-color: #F8FAFC; color: #0F172A; padding: 40px;">
                <div style="max-width: 580px; margin: 0 auto; background: #FFFFFF; padding: 40px; border-radius: 20px; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
                    <h2 style="color: #2563EB;">Bienvenue sur Zemy !</h2>
                    <p>Bonjour {full_name},</p>
                    <p>Un compte administrateur a été créé pour vous sur le tableau de bord Zemy.</p>
                    <p>Voici vos identifiants de connexion :</p>
                    <p><strong>Email :</strong> {email}</p>
                    <p><strong>Mot de passe :</strong> {password}</p>
                    <p>Nous vous conseillons de vous connecter et de modifier ce mot de passe depuis votre profil dès que possible.</p>
                    <p>Cordialement,<br>L'équipe Zemy</p>
                </div>
            </body>
            </html>
            """
            
            msg = EmailMultiAlternatives(
                subject=subject,
                body=f"Bonjour {full_name},\nVotre mot de passe est : {password}",
                from_email=settings.DEFAULT_FROM_EMAIL,
                to=[email]
            )
            msg.attach_alternative(html_message, "text/html")
            msg.send(fail_silently=True)

        return Response({"status": "Administrateur créé avec succès.", "email": email})

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAdminUser])
    def archive(self, request, pk=None):
        user = self.get_object()
        reason = request.data.get('reason', '')
        if user.pk == request.user.pk:
            return Response({"error": "Vous ne pouvez pas archiver votre propre compte."}, status=status.HTTP_400_BAD_REQUEST)
        if user.is_superuser and not request.user.is_superuser:
            return Response({"error": "Seul un super-administrateur peut archiver ce compte."}, status=status.HTTP_403_FORBIDDEN)
        
        with transaction.atomic():
            user.is_archived = True
            user.is_active = False
            user.archived_at = timezone.now()
            user.archived_by = request.user
            user.archive_reason = reason
            user.save(update_fields=['is_archived', 'is_active', 'archived_at', 'archived_by', 'archive_reason'])
            
            from django.contrib.sessions.models import Session
            for s in Session.objects.filter(expire_date__gte=timezone.now()):
                data = s.get_decoded()
                if data.get('_auth_user_id') == str(user.id):
                    s.delete()
                    
            AuditLog.objects.create(
                admin_user=request.user,
                target_user=user,
                action="archive",
                reason=reason
            )
            
        return Response({"status": "Utilisateur archivé avec succès."})

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAdminUser])
    def restore(self, request, pk=None):
        user = self.get_object()
        
        with transaction.atomic():
            user.is_archived = False
            user.is_active = True
            user.archived_at = None
            user.archived_by = None
            user.archive_reason = ''
            user.save(update_fields=['is_archived', 'is_active', 'archived_at', 'archived_by', 'archive_reason'])
            
            AuditLog.objects.create(
                admin_user=request.user,
                target_user=user,
                action="restore",
                reason="Restauration du compte utilisateur"
            )
            
        return Response({"status": "Utilisateur restauré avec succès."})

    @action(detail=True, methods=['delete'], url_path='permanent-delete', permission_classes=[permissions.IsAdminUser])
    def permanent_delete(self, request, pk=None):
        user = self.get_object()
        from ...services.suppression import raison_refus_suppression_utilisateur
        raison = raison_refus_suppression_utilisateur(user, request.user)
        if raison:
            return Response({"error": raison}, status=status.HTTP_400_BAD_REQUEST)
        full_name = getattr(user, 'full_name', 'Anonyme') or 'Anonyme'
        phone = getattr(user, 'phone', 'N/A')
        email = getattr(user, 'email', 'N/A')
        user_details = f"{full_name} (Tél: {phone}, Email: {email})"
        
        with transaction.atomic():
            AuditLog.objects.create(
                admin_user=request.user,
                target_user=None,
                action="permanent_delete",
                reason=f"Suppression définitive de l'utilisateur : {user_details}"
            )
            user.delete()
            
        return Response({"status": "Utilisateur supprimé définitivement avec succès."})

    @action(detail=False, methods=['get'], permission_classes=[permissions.IsAdminUser])
    def archived(self, request):
        queryset = User.objects.filter(is_archived=True).order_by('-archived_at')
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)
            
        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=['post'], url_path='rate')
    def rate_user(self, request, pk=None):
        """
        Noter un conducteur ou un passager avec qui on a effectué un trajet.
        Corps : {"rating": 1..5, "ride": "<id du trajet>" (facultatif)}.
        SÉCURITÉ : impossible de se noter soi-même, de noter un inconnu, ou de noter
        plusieurs fois la même personne pour le même trajet.
        """
        # get_object() ne voit que son propre compte pour un non-admin : on cherche la cible directement.
        try:
            user_to_rate = User.objects.filter(pk=pk, is_archived=False, is_active=True).first()
        except (ValueError, DjangoValidationError):
            user_to_rate = None
        if user_to_rate is None:
            return Response({"error": "Utilisateur introuvable."}, status=status.HTTP_404_NOT_FOUND)
        if user_to_rate.pk == request.user.pk:
            return Response({"error": "Vous ne pouvez pas vous noter vous-même."}, status=status.HTTP_400_BAD_REQUEST)

        rating = request.data.get('rating')
        if rating is None:
            return Response({"error": "Note requise."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            rating = float(rating)
            if not math.isfinite(rating) or rating < 1 or rating > 5:
                raise ValueError()
        except (TypeError, ValueError):
            return Response({"error": "Note invalide (doit être entre 1 et 5)."}, status=status.HTTP_400_BAD_REQUEST)

        # Trajets réellement effectués ensemble (conducteur ↔ passager)
        travelled = Q(status='completed') | Q(ride__status='completed', status__in=['confirmed', 'started'])
        shared_ride_ids = set(
            Booking.objects.filter(travelled)
            .filter(
                Q(ride__driver=request.user, passenger=user_to_rate)
                | Q(ride__driver=user_to_rate, passenger=request.user)
            )
            .values_list('ride_id', flat=True)
        )
        if not shared_ride_ids:
            return Response(
                {"error": "Vous ne pouvez noter que les personnes avec qui vous avez effectué un trajet."},
                status=status.HTTP_403_FORBIDDEN,
            )

        already_rated = set(
            UserRating.objects.filter(rater=request.user, rated=user_to_rate, ride_id__in=shared_ride_ids)
            .values_list('ride_id', flat=True)
        )
        ride_id = request.data.get('ride')
        if ride_id:
            ride_id = str(ride_id)
            shared_ride_ids = {str(r) for r in shared_ride_ids}
            already_rated = {str(r) for r in already_rated}
            if ride_id not in shared_ride_ids:
                return Response(
                    {"error": "Ce trajet n'a pas été effectué avec cet utilisateur."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if ride_id in already_rated:
                return Response({"error": "Vous avez déjà noté cet utilisateur pour ce trajet."}, status=status.HTTP_400_BAD_REQUEST)
        else:
            remaining = Ride.objects.filter(id__in=shared_ride_ids - already_rated).order_by('-departure_date').values_list('id', flat=True)
            ride_id = next(iter(remaining), None)
            if ride_id is None:
                return Response({"error": "Vous avez déjà noté cet utilisateur pour vos trajets communs."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            with transaction.atomic():
                UserRating.objects.create(rater=request.user, rated=user_to_rate, ride_id=ride_id, score=rating)
                user_to_rate = User.objects.select_for_update().get(pk=user_to_rate.pk)
                if user_to_rate.rating == 0.0:
                    user_to_rate.rating = rating
                else:
                    user_to_rate.rating = (user_to_rate.rating + rating) / 2.0
                user_to_rate.save(update_fields=['rating'])
        except IntegrityError:
            return Response({"error": "Vous avez déjà noté cet utilisateur pour ce trajet."}, status=status.HTTP_400_BAD_REQUEST)

        create_and_send_notification(
            user=user_to_rate,
            title="Avis reçu",
            message=f"Vous avez reçu une nouvelle note de {rating}/5 de la part d'un utilisateur.",
            data={'type': 'rating_received', 'screen': 'profile'}
        )
        
        return Response({"status": "Note enregistrée avec succès.", "new_rating": user_to_rate.rating})

class UserPreferenceViewSet(viewsets.ModelViewSet):
    """
    ViewSet gérant les préférences de trajet (musique, discussion, etc.).
    """
    queryset = UserPreference.objects.all()
    serializer_class = UserPreferenceSerializer
    # BUG-011 FIX : permission_classes explicite pour éviter l'héritage des defaults DRF.
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return UserPreference.objects.filter(user=self.request.user)

    def create(self, request, *args, **kwargs):
        # BUG-008 FIX : IDOR — Ne jamais accepter le user_id du frontend.
        # On force l'utilisateur connecté comme propriétaire de la préférence.
        # Avant ce fix, n'importe qui pouvait envoyer user_id=<UUID_autre> et
        # modifier les préférences d'un autre utilisateur.
        pref, created = UserPreference.objects.update_or_create(
            user=request.user,  # ← Forcé depuis le token JWT, pas depuis le body
            defaults={
                'music': request.data.get('music', True),
                'smoking': request.data.get('smoking', False),
                'chatty': request.data.get('chatty', True),
                'air_conditioner': request.data.get('air_conditioner', True),
                'pets_allowed': request.data.get('pets_allowed', False),
                'luggage_allowed': request.data.get('luggage_allowed', True),
                'stops_allowed': request.data.get('stops_allowed', True),
            }
        )
        serializer = self.get_serializer(pref)
        return Response(serializer.data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


@extend_schema(request=dict, responses={200: dict}, tags=['Notifications'])
@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def save_fcm_token(request):
    """
    Enregistre le token FCM de l'appareil de l'utilisateur connecté.
    """
    token = request.data.get('fcm_token', '').strip()
    if not token:
        return Response({'error': 'fcm_token requis.'}, status=status.HTTP_400_BAD_REQUEST)
    request.user.fcm_token = token
    request.user.save(update_fields=['fcm_token'])
    return Response({'status': 'FCM token enregistré avec succès.'})

@extend_schema(request=dict, responses={200: dict, 400: dict}, tags=['Authentification'])
@api_view(['PUT'])
@permission_classes([permissions.IsAuthenticated])
def update_profile(request):
    """
    Permet à l'utilisateur connecté de modifier ses informations.
    """
    from rest_framework import serializers as drf_serializers
    from ..identifiants import refus_sans_mot_de_passe, valider_email, valider_telephone

    user = request.user
    full_name = request.data.get('full_name')
    email = request.data.get('email')
    phone = request.data.get('phone')

    if not user.is_staff:
        refus = refus_sans_mot_de_passe(user, request.data)
        if refus is not None:
            return refus

    try:
        if email:
            email = valider_email(email, user)
        if phone:
            phone = valider_telephone(phone, user)
    except drf_serializers.ValidationError as exc:
        return Response({'error': exc.detail[0]}, status=status.HTTP_400_BAD_REQUEST)

    if full_name:
        user.full_name = full_name
    if email:
        user.email = email
    if phone:
        user.phone = phone
        
    user.save()
    
    if user.is_staff:
        data = AdminUserSerializer(user, context={'request': request}).data
    else:
        data = UserSerializer(user, context={'request': request}).data
        
    return Response({"status": "Profil mis à jour", "user": data})
