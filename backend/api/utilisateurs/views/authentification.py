from rest_framework import permissions, status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.views.decorators.csrf import csrf_exempt
from django.utils import timezone
from django.db import transaction
from django.conf import settings
from datetime import timedelta
import hmac
import logging
import secrets
from drf_spectacular.utils import extend_schema, OpenApiParameter
from ...throttles import LoginThrottle, OTPThrottle, ResetPasswordThrottle

logger = logging.getLogger(__name__)

from ...models.utilisateur import User, PasswordResetOTP
from ...backends import revoke_access_token
from ...serializers import UserSerializer, RegisterSerializer
from .helpers import send_zemy_reset_email, get_phone_candidates, normalize_phone


import firebase_admin
from firebase_admin import auth as firebase_auth


def donnees_du_compte(user):
    """
    Profil renvoyé à l'utilisateur lui-même (connexion, inscription, auth/me).
    Ajoute ce qui ne doit pas apparaître dans les profils vus par les autres
    utilisateurs (UserSerializer est aussi imbriqué dans les réservations, messages…).
    """
    data = UserSerializer(user).data
    data['is_staff'] = getattr(user, 'is_staff', False)
    data['is_superuser'] = getattr(user, 'is_superuser', False)
    data['doit_changer_mot_de_passe'] = bool(getattr(user, 'doit_changer_mot_de_passe', False))
    naissance = getattr(user, 'date_of_birth', None)
    data['date_of_birth'] = naissance.isoformat() if naissance else None
    return data

@api_view(['POST'])
@permission_classes([permissions.AllowAny])
@throttle_classes([OTPThrottle])
@csrf_exempt
def verify_code(request):
    """
    Vérifie le code OTP saisi par l'utilisateur.
    """
    firebase_token = request.data.get('firebase_token')
    full_name = request.data.get('full_name', '') # For registration
    phone = request.data.get('phone', '') # Sent by frontend in dev mode
    
    if not firebase_token:
        return Response({'error': 'Jeton Firebase requis.'}, status=status.HTTP_400_BAD_REQUEST)
    
    try:
        # SEV-014: Le bypass de jeton de développement '123456' est réservé STRICTEMENT au mode DEBUG.
        if firebase_token == '123456' and settings.DEBUG:
            if not phone:
                return Response({'error': 'Numéro de téléphone requis pour le mode dev.'}, status=status.HTTP_400_BAD_REQUEST)
        else:
            if firebase_token == '123456':
                # Bypass refusé silencieusement ou explicitement en production
                return Response({'error': 'Vérification de sécurité requise.'}, status=status.HTTP_400_BAD_REQUEST)
                
            if not firebase_admin._apps:
                return Response({'error': 'Firebase Admin non configuré sur le serveur.'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
                
            decoded_token = firebase_auth.verify_id_token(firebase_token)
            phone = decoded_token.get('phone_number')
            
            if not phone:
                return Response({'error': 'Le jeton ne contient pas de numéro de téléphone vérifié.'}, status=status.HTTP_400_BAD_REQUEST)
        
        user, created = User.objects.get_or_create(phone=phone)
        if getattr(user, 'is_archived', False):
            return Response({
                "detail": "Votre compte a été archivé. Veuillez contacter le support Zemy."
            }, status=status.HTTP_403_FORBIDDEN)
            
        if created and full_name:
            user.full_name = full_name
            user.save()
            
        refresh = RefreshToken.for_user(user)
        
        return Response({
            'refresh': str(refresh),
            'access': str(refresh.access_token),
            'user': donnees_du_compte(user),
            'is_new_user': created
        })
    except Exception as e:
        return Response({'error': 'Code invalide ou expiré.'}, status=status.HTTP_400_BAD_REQUEST)

@extend_schema(
    parameters=[
        OpenApiParameter('email', str, description='Email à vérifier', required=False),
        OpenApiParameter('phone', str, description='Numéro de téléphone à vérifier', required=False),
    ],
    responses={200: dict},
    tags=['Authentification']
)
@api_view(['POST'])
@permission_classes([permissions.AllowAny])
@csrf_exempt
def register_user(request):
    """
    Enregistre un nouvel utilisateur.

    `consentements` (facultatif) : documents légaux acceptés sur l'écran « Confidentialité
    et conditions » juste avant la création du compte, [{document, version}, ...]. La preuve
    est enregistrée avec le compte, dans la même transaction (source « inscription »).
    """
    from ...views.legal import DocumentsInvalides, enregistrer_consentements, lire_documents

    serializer = RegisterSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    documents = []
    if request.data.get('consentements'):
        try:
            documents = lire_documents(request.data.get('consentements'))
        except DocumentsInvalides as e:
            return Response({'consentements': [str(e)]}, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        user = serializer.save()
        if documents:
            enregistrer_consentements(
                user, documents, request, source='inscription',
                platform=request.data.get('platform', ''),
                app_version=request.data.get('app_version', ''),
            )
    refresh = RefreshToken.for_user(user)
    return Response({
        'refresh': str(refresh),
        'access': str(refresh.access_token),
        'user': donnees_du_compte(user)
    }, status=status.HTTP_201_CREATED)

@extend_schema(request=dict, responses={200: dict, 400: dict}, tags=['Authentification'])
@api_view(['POST'])
@permission_classes([permissions.AllowAny])
@throttle_classes([LoginThrottle])
@csrf_exempt
def login_user(request):
    """
    Connecte un utilisateur existant.
    """
    identifier = request.data.get('identifier')
    password = request.data.get('password')

    if not identifier or not password:
        return Response({'error': 'Veuillez fournir un identifiant et un mot de passe.'}, status=status.HTTP_400_BAD_REQUEST)

    ident = identifier.strip()
    candidates = get_phone_candidates(ident)
    user = None
    if candidates:
        user = User.objects.filter(phone__in=candidates).first()
    if not user:
        user = User.objects.filter(email__iexact=ident).first()

    if user and getattr(user, 'is_archived', False):
        return Response({
            "detail": "Votre compte a été archivé. Veuillez contacter le support Zemy."
        }, status=status.HTTP_403_FORBIDDEN)

    if user and user.check_password(password):
        refresh = RefreshToken.for_user(user)
        user_data = donnees_du_compte(user)
        return Response({
            'refresh': str(refresh),
            'access': str(refresh.access_token),
            'user': user_data
        })
    return Response({'error': 'Identifiants invalides.'}, status=status.HTTP_401_UNAUTHORIZED)

@extend_schema(request=dict, responses={200: dict, 400: dict, 500: dict}, tags=['Authentification'])
@api_view(['POST'])
@permission_classes([permissions.AllowAny])
@throttle_classes([ResetPasswordThrottle])
@csrf_exempt
def send_reset_code(request):
    """
    Génère et envoie un code OTP à l'adresse e-mail spécifiée pour réinitialiser le mot de passe.
    """
    email = request.data.get('email') or request.data.get('email_or_phone')
    if not email:
        return Response({'error': "L'adresse email est requise."}, status=status.HTTP_400_BAD_REQUEST)
    
    email = email.strip()
    user = User.objects.filter(email__iexact=email).first()
    
    # SEV-015: Obfuscation pour masquer l'existence du compte (protection contre l'énumération)
    if not user:
        # On retourne un message de succès factice sans envoyer de mail pour ne pas donner d'indice à un attaquant
        return Response({'message': "Code de réinitialisation envoyé avec succès par email si le compte existe."}, status=status.HTTP_200_OK)
    
    PasswordResetOTP.objects.filter(email__iexact=email).delete()
    
    # Code imprévisible : module secrets (random n'est pas fait pour la sécurité)
    code = f"{secrets.randbelow(900000) + 100000}"
    PasswordResetOTP.objects.create(email=email.lower(), code=code)
    
    try:
        user_name = getattr(user, 'full_name', '') or getattr(user, 'first_name', '') or "Utilisateur Zemy"
        send_zemy_reset_email(user_name, email, code)
        return Response({'message': "Code de réinitialisation envoyé avec succès par email si le compte existe."}, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({'error': "Une erreur est survenue lors de l'envoi de l'e-mail. Veuillez vérifier votre configuration."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

@extend_schema(request=dict, responses={200: dict, 400: dict}, tags=['Authentification'])
@api_view(['POST'])
@permission_classes([permissions.AllowAny])
@throttle_classes([OTPThrottle])
@csrf_exempt
def verify_reset_code(request):
    """
    Vérifie si le code OTP fourni pour un e-mail est correct, non expiré et n'a pas dépassé les tentatives.
    """
    email = request.data.get('email') or request.data.get('email_or_phone')
    code = request.data.get('code')
    
    if not email or not code:
        return Response({'error': "L'adresse email et le code OTP sont requis."}, status=status.HTTP_400_BAD_REQUEST)
    
    email = email.strip()
    otp = PasswordResetOTP.objects.filter(email__iexact=email).first()
    if not otp:
        # Message neutre : ne révèle pas si un compte existe pour cette adresse
        return Response({'error': "Code de validation incorrect ou expiré. Demandez un nouveau code."}, status=status.HTTP_400_BAD_REQUEST)
    
    # « Déjà vérifié » seulement si c'est bien le bon code qui est redonné
    if otp.is_verified and hmac.compare_digest(str(otp.code), str(code).strip()):
        return Response({'message': "Code déjà vérifié avec succès."}, status=status.HTTP_200_OK)
        
    if otp.attempts >= 5:
        return Response({'error': "Nombre maximum de tentatives de validation dépassé. Veuillez demander un nouveau code."}, status=status.HTTP_400_BAD_REQUEST)
        
    if timezone.now() - otp.created_at > timedelta(minutes=10):
        return Response({'error': "Le code de validation a expiré. Veuillez en demander un nouveau."}, status=status.HTTP_400_BAD_REQUEST)
        
    if not hmac.compare_digest(str(otp.code), str(code).strip()):
        otp.attempts += 1
        otp.save()
        remaining = 5 - otp.attempts
        if remaining <= 0:
            return Response({'error': "Nombre maximum de tentatives dépassé. Veuillez demander un nouveau code."}, status=status.HTTP_400_BAD_REQUEST)
        return Response({'error': f"Code de validation incorrect. Il vous reste {remaining} tentatives."}, status=status.HTTP_400_BAD_REQUEST)
        
    otp.is_verified = True
    otp.save()
    return Response({'message': "Code vérifié avec succès."}, status=status.HTTP_200_OK)

@extend_schema(request=dict, responses={200: dict, 400: dict, 404: dict}, tags=['Authentification'])
@api_view(['POST'])
@permission_classes([permissions.AllowAny])
@throttle_classes([OTPThrottle])
@csrf_exempt
def reset_password(request):
    """
    Modifie le mot de passe après vérification réussie du code OTP.
    """
    email = request.data.get('email') or request.data.get('email_or_phone')
    code = request.data.get('code')
    password = request.data.get('password')
    
    if not email or not code or not password:
        return Response({'error': "Tous les champs sont requis."}, status=status.HTTP_400_BAD_REQUEST)
        
    email = email.strip()
    otp = PasswordResetOTP.objects.filter(email__iexact=email).first()
    if not otp or not otp.is_verified:
        return Response({'error': "Veuillez d'abord vérifier le code de validation OTP."}, status=status.HTTP_400_BAD_REQUEST)

    # SÉCURITÉ : le code doit être redonné et correspondre. Sans ce contrôle, n'importe qui
    # connaissant l'e-mail pouvait changer le mot de passe pendant les 10 minutes qui
    # suivaient la vérification faite par le vrai propriétaire du compte.
    if not hmac.compare_digest(str(otp.code), str(code).strip()):
        return Response({'error': "Code de validation incorrect."}, status=status.HTTP_400_BAD_REQUEST)

    if timezone.now() - otp.created_at > timedelta(minutes=10):
        return Response({'error': "Le code de validation a expiré. Veuillez recommencer la procédure."}, status=status.HTTP_400_BAD_REQUEST)

    user = User.objects.filter(email__iexact=email).first()
    if not user:
        return Response({'error': "Utilisateur introuvable."}, status=status.HTTP_404_NOT_FOUND)

    # Mêmes règles de mot de passe qu'au changement de mot de passe
    try:
        validate_password(password, user=user)
    except DjangoValidationError as exc:
        return Response({'error': ' '.join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)

    user.set_password(password)
    user.doit_changer_mot_de_passe = False
    user.save()
    otp.delete()
    # Mot de passe oublié : toutes les sessions ouvertes sont fermées (un éventuel intrus est déconnecté)
    from ...signals import close_all_sessions
    close_all_sessions(user)

    return Response({'message': "Votre mot de passe a été modifié avec succès."}, status=status.HTTP_200_OK)

@extend_schema(request=dict, responses={200: dict, 400: dict}, tags=['Authentification'])
@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def change_password(request):
    """
    Modifie le mot de passe de l'utilisateur connecté (profil de l'application ou du dashboard).

    L'identité est confirmée soit par l'ancien mot de passe (`old_password`), soit, si
    l'utilisateur ne s'en souvient plus, par le code reçu sur son email et déjà vérifié
    via /auth/verify-reset-code/ (`code`). Contrairement à /auth/reset-password/ (mot de
    passe oublié, hors connexion), la session en cours d'un utilisateur de l'application
    reste ouverte.
    """
    user = request.user
    old_password = request.data.get('old_password')
    code = str(request.data.get('code') or '').strip()
    new_password = request.data.get('new_password')

    if not new_password or not (old_password or code):
        return Response({"error": "Veuillez fournir l'ancien et le nouveau mot de passe."}, status=status.HTTP_400_BAD_REQUEST)

    otp = None
    if old_password:
        if not user.check_password(old_password):
            return Response({"error": "L'ancien mot de passe est incorrect."}, status=status.HTTP_400_BAD_REQUEST)
    else:
        email = (user.email or '').strip()
        otp = PasswordResetOTP.objects.filter(email__iexact=email).first() if email else None
        if (
            not otp or not otp.is_verified
            or not hmac.compare_digest(str(otp.code), code)
            or timezone.now() - otp.created_at > timedelta(minutes=10)
        ):
            return Response(
                {"error": "Code de validation incorrect ou expiré. Demandez un nouveau code."},
                status=status.HTTP_400_BAD_REQUEST,
            )

    if user.has_usable_password() and user.check_password(new_password):
        return Response({"error": "Le nouveau mot de passe doit être différent de l'ancien."}, status=status.HTTP_400_BAD_REQUEST)
    # SÉCURITÉ : règles AUTH_PASSWORD_VALIDATORS (8 caractères minimum, pas de mot de passe courant...)
    try:
        validate_password(new_password, user=user)
    except DjangoValidationError as exc:
        return Response({"error": " ".join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)

    user.set_password(new_password)
    user.doit_changer_mot_de_passe = False
    user.save()
    if otp is not None:
        otp.delete()

    # Pour un administrateur, toutes les sessions (y compris celle-ci) sont fermées par
    # api/signals.py : le client doit demander une nouvelle connexion.
    return Response({
        "status": "Mot de passe modifié avec succès.",
        "reconnect_required": bool(user.is_staff),
    })


@extend_schema(request=dict, responses={200: dict}, tags=['Authentification'])
@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def logout_user(request):
    """
    Déconnexion explicite : révoque le jeton d'accès utilisé pour cet appel et le refresh
    token fourni (blacklist), puis nettoie le token FCM.
    """
    refresh_token = request.data.get('refresh')
    if refresh_token:
        try:
            token = RefreshToken(refresh_token)
            token.blacklist()
        except Exception as e:
            logger.warning(f"Impossible de blacklister le refresh token lors du logout: {e}")

    # SÉCURITÉ : sans cela, le jeton d'accès restait valable jusqu'à 24 h après la déconnexion.
    if request.auth is not None:
        try:
            revoke_access_token(request.auth, user=request.user)
        except Exception as e:
            logger.warning(f"Impossible de révoquer le jeton d'accès lors du logout: {e}")

    try:
        user = request.user
        if hasattr(user, 'fcm_token') and user.fcm_token:
            user.fcm_token = None
            user.save(update_fields=['fcm_token'])
    except Exception as e:
        logger.warning(f"Erreur nettoyage fcm_token logout: {e}")

    return Response({"message": "Déconnexion réussie."}, status=status.HTTP_200_OK)


@extend_schema(responses={200: UserSerializer}, tags=['Authentification'])
@api_view(['GET'])
@permission_classes([permissions.IsAuthenticated])
def get_current_user(request):
    """
    Retourne le profil de l'utilisateur actuellement authentifié (validation de session / auth/me).
    """
    return Response(donnees_du_compte(request.user), status=status.HTTP_200_OK)

