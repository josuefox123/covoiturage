"""
Zemy — Modèle juridique : LegalConsent

Preuve de l'acceptation des documents légaux (conditions générales d'utilisation,
politique de confidentialité) par un utilisateur, depuis l'application mobile.

Une ligne par document et par version acceptée : quand un texte change de version,
l'utilisateur l'accepte à nouveau et une nouvelle ligne s'ajoute. Les lignes ne sont
jamais modifiées (date, adresse IP et appareil au moment du clic sur « J'accepte »).
"""
import uuid

from django.db import models

from .utilisateur import User

# Version en vigueur de chaque document (date d'entrée en vigueur, AAAA-MM-JJ).
# Doit rester égale à VERSIONS_EN_VIGUEUR de l'application (frontend/src/features/legal/documents.ts) :
# le dashboard s'en sert pour savoir qui a signé la version actuelle.
VERSIONS_EN_VIGUEUR = {
    'cgu': '2026-12-03',
    'confidentialite': '2026-12-03',
}


class LegalConsent(models.Model):
    DOCUMENT_CHOICES = [
        ('cgu', "Conditions générales d'utilisation"),
        ('confidentialite', 'Politique de confidentialité'),
    ]
    SOURCE_CHOICES = [
        ('inscription', "À l'inscription"),
        ('connexion', 'À la connexion (compte déjà créé)'),
        ('mise_a_jour', 'Nouvelle version des documents'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='legal_consents')
    document = models.CharField(max_length=30, choices=DOCUMENT_CHOICES)
    # Version du texte, sous forme de date d'entrée en vigueur (AAAA-MM-JJ)
    version = models.CharField(max_length=20)
    accepted_at = models.DateTimeField(auto_now_add=True, db_index=True)
    source = models.CharField(max_length=20, choices=SOURCE_CHOICES, default='mise_a_jour')

    # Contexte technique de l'acceptation (preuve)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    forwarded_for = models.CharField(max_length=255, blank=True, default='')
    user_agent = models.CharField(max_length=255, blank=True, default='')
    platform = models.CharField(max_length=20, blank=True, default='')
    app_version = models.CharField(max_length=40, blank=True, default='')

    class Meta:
        verbose_name = 'Acceptation de document légal'
        verbose_name_plural = 'Acceptations de documents légaux'
        ordering = ['-accepted_at']
        constraints = [
            models.UniqueConstraint(fields=['user', 'document', 'version'], name='unique_consent_par_version'),
        ]

    def __str__(self):
        return f"{self.user_id} — {self.document} {self.version} ({self.accepted_at:%Y-%m-%d %H:%M})"
