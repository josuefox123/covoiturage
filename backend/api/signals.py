"""
========================================================

Fichier :
signals.py

Description :
Sécurité des comptes administrateurs : quand le mot de passe d'un admin
change (dashboard, page Utilisateurs, admin Django, « manage.py changepassword »),
toutes ses sessions JWT sont fermées immédiatement. Un éventuel intrus qui
utilisait l'ancien mot de passe perd donc l'accès, même avec un jeton encore valide.

Limité aux administrateurs : dans l'app mobile, changer son mot de passe ne
déconnecte pas l'appareil en cours.

Projet :
Zemy

========================================================
"""
from django.conf import settings
from django.db.models.signals import post_save
from django.dispatch import receiver
from django.utils import timezone


def close_all_sessions(user):
    """
    Ferme toutes les sessions JWT de l'utilisateur :
    - les jetons d'accès émis avant maintenant sont refusés (SafeJWTAuthentication) ;
    - ses refresh tokens sont mis en liste noire (plus de renouvellement possible).
    Retourne le nombre de refresh tokens révoqués.
    """
    from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

    # Arrondi à la seconde, comme la date d'émission (iat) des jetons : tout jeton émis
    # jusqu'à cette seconde incluse est refusé (voir SafeJWTAuthentication.get_user).
    cutoff = timezone.now().replace(microsecond=0)
    type(user).objects.filter(pk=user.pk).update(tokens_valid_after=cutoff)
    user.tokens_valid_after = cutoff

    outstanding = list(
        OutstandingToken.objects.filter(user=user, expires_at__gt=timezone.now(), blacklistedtoken__isnull=True)
    )
    BlacklistedToken.objects.bulk_create(
        [BlacklistedToken(token=token) for token in outstanding], ignore_conflicts=True
    )
    return len(outstanding)


@receiver(post_save, sender=settings.AUTH_USER_MODEL, dispatch_uid='zemy_close_admin_sessions_on_password_change')
def close_admin_sessions_on_password_change(sender, instance, created, raw=False, **kwargs):
    # Django ne renseigne instance._password que lors d'un vrai changement (set_password),
    # pas lors de la mise à niveau automatique du chiffrement à la connexion.
    if created or raw or getattr(instance, '_password', None) is None:
        return
    if not getattr(instance, 'is_staff', False):
        return
    close_all_sessions(instance)
