"""
Déplace les pièces justificatives (permis, assurances, pièces d'identité) encore présentes
dans MEDIA_ROOT (servi publiquement sous /media/) vers PRIVATE_MEDIA_ROOT.

La migration 0065 le fait automatiquement au déploiement. Cette commande sert à relancer
l'opération si elle n'a pas pu se faire (droits insuffisants) ; elle est idempotente :

    python manage.py move_private_documents
"""
from django.conf import settings
from django.core.management.base import BaseCommand

from api.private_media import move_private_documents


class Command(BaseCommand):
    help = "Déplace les pièces justificatives de MEDIA_ROOT vers PRIVATE_MEDIA_ROOT (sans écrasement)."

    def handle(self, *args, **options):
        result = move_private_documents(to_private=True)
        if result['skipped']:
            self.stderr.write(self.style.ERROR(result['skipped']))
            return
        self.stdout.write(self.style.SUCCESS(
            f"{result['moved']} fichier(s) déplacé(s) vers {settings.PRIVATE_MEDIA_ROOT} "
            f"(conflits : {result['conflicts']})."
        ))
        if result['conflicts']:
            self.stdout.write(self.style.WARNING(
                "Des fichiers du même nom existaient déjà : ils sont restés dans MEDIA_ROOT "
                "(non servis publiquement). Voir les avertissements ci-dessus."
            ))
