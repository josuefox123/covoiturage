"""
========================================================

Fichier :
backends.py

Description :

Module de l'application Zemy.

Projet :
Zemy

========================================================
"""
import logging
from datetime import datetime, timezone as dt_timezone

from django.contrib.auth import get_user_model
from django.contrib.auth.backends import ModelBackend
from django.db.models import Q
from django.utils import timezone
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.exceptions import InvalidToken, AuthenticationFailed
from django.utils.translation import gettext_lazy as _

User = get_user_model()
logger = logging.getLogger(__name__)


def revoke_access_token(validated_token, user=None):
    """
    Révoque un jeton d'accès (déconnexion) jusqu'à son expiration naturelle.
    Purge au passage les révocations dont le jeton a de toute façon expiré.
    """
    from .models import RevokedAccessToken

    jti = validated_token.get(api_settings.JTI_CLAIM)
    exp = validated_token.get('exp')
    if not jti or not exp:
        return
    RevokedAccessToken.objects.get_or_create(
        jti=jti,
        defaults={'user': user, 'expires_at': datetime.fromtimestamp(exp, tz=dt_timezone.utc)},
    )
    RevokedAccessToken.objects.filter(expires_at__lt=timezone.now()).delete()


def is_access_token_revoked(validated_token):
    from .models import RevokedAccessToken

    jti = validated_token.get(api_settings.JTI_CLAIM)
    return bool(jti) and RevokedAccessToken.objects.filter(jti=jti).exists()


def get_user_from_access_token(raw_token):
    """
    Valide un jeton d'accès hors de DRF (WebSockets) avec les mêmes règles que l'API :
    signature, expiration, révocation, compte actif et non archivé.
    Retourne l'utilisateur, ou None si le jeton est refusé.
    """
    authenticator = SafeJWTAuthentication()
    try:
        validated_token = authenticator.get_validated_token(raw_token)
        return authenticator.get_user(validated_token)
    except (InvalidToken, AuthenticationFailed) as exc:
        logger.debug("Jeton WebSocket refusé : %s", exc)
        return None

class EmailOrPhoneModelBackend(ModelBackend):
    def authenticate(self, request, username=None, password=None, **kwargs):
        # 'username' will be whatever the user typed in the login field
        if username is None:
            username = kwargs.get(User.USERNAME_FIELD)
        
        user = None
        try:
            from .utilisateurs.views.helpers import get_phone_candidates
            candidates = get_phone_candidates(username)
            if candidates:
                user = User.objects.filter(Q(phone__in=candidates) | Q(email__iexact=username)).order_by('id').first()
            else:
                user = User.objects.filter(email__iexact=username).order_by('id').first()
            if not user:
                dummy = User()
                dummy.set_password(password or "dummy")
        except Exception:
            dummy = User()
            dummy.set_password(password or "dummy")
            
        if user:
            if user.check_password(password) and self.user_can_authenticate(user):
                return user
        else:
            # Vérification factice supplémentaire pour harmoniser le timing
            User().check_password(password or "dummy")
        return None

class SafeJWTAuthentication(JWTAuthentication):
    def get_validated_token(self, raw_token):
        validated_token = super().get_validated_token(raw_token)
        # SÉCURITÉ : un jeton d'accès révoqué à la déconnexion est refusé immédiatement
        # (sinon il resterait valable jusqu'à son expiration, 24 h).
        if is_access_token_revoked(validated_token):
            raise InvalidToken({
                'detail': "Cette session a été fermée. Veuillez vous reconnecter.",
                'code': 'token_revoked',
            })
        return validated_token

    def get_user(self, validated_token):
        try:
            user_id = validated_token[api_settings.USER_ID_CLAIM]
        except KeyError:
            raise InvalidToken(_("Token contained no recognizable user identification"))

        try:
            user = self.user_model.objects.get(**{api_settings.USER_ID_FIELD: user_id})
        except self.user_model.DoesNotExist:
            raise AuthenticationFailed(_("User not found"), code="user_not_found")

        if getattr(user, 'is_archived', False):
            raise AuthenticationFailed(
                "Votre compte a été archivé. Veuillez contacter le support Zemy.",
                code="user_archived"
            )

        if not user.is_active:
            raise AuthenticationFailed(_("User is inactive"), code="user_inactive")

        # SÉCURITÉ : jeton émis avant la fermeture des sessions du compte
        # (changement du mot de passe d'un administrateur, voir api/signals.py).
        # « iat » est en secondes entières : les jetons émis pendant la seconde même de la
        # fermeture sont aussi refusés (pas de course possible avec un renouvellement).
        cutoff = getattr(user, 'tokens_valid_after', None)
        if cutoff is not None:
            issued_at = validated_token.get('iat')
            if issued_at is None or int(issued_at) <= int(cutoff.timestamp()):
                raise AuthenticationFailed(
                    "Le mot de passe de ce compte a été modifié. Veuillez vous reconnecter.",
                    code="password_changed",
                )

        return user

