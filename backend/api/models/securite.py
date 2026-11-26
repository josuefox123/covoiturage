"""
Zemy — Modeles Sécurité : RevokedAccessToken
"""
from django.db import models

from .utilisateur import User


class RevokedAccessToken(models.Model):
    """
    Jeton d'accès JWT révoqué avant son expiration (déconnexion).

    SimpleJWT ne sait révoquer que les refresh tokens : sans cette table, un jeton
    d'accès restait utilisable jusqu'à 24 h après la déconnexion. On conserve son
    identifiant (jti) jusqu'à sa date d'expiration naturelle, puis la ligne est purgée.
    """
    jti = models.CharField(max_length=64, unique=True)
    user = models.ForeignKey(
        User, on_delete=models.CASCADE, null=True, blank=True, related_name='revoked_access_tokens'
    )
    expires_at = models.DateTimeField(db_index=True)
    revoked_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Jeton d'accès révoqué"
        verbose_name_plural = "Jetons d'accès révoqués"

    def __str__(self):
        return f"{self.jti} (expire le {self.expires_at:%Y-%m-%d %H:%M})"
