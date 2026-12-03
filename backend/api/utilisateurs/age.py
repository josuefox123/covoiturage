"""
==============================================================
Fichier : age.py

Description :
Contrôle de la date de naissance d'un utilisateur. Les CGU (article 3)
réservent Zemy aux personnes de 18 ans ou plus.
==============================================================
"""
from datetime import date

from django.utils import timezone
from rest_framework import serializers

AGE_MINIMUM = 18
AGE_MAXIMUM = 110


def age_au(naissance: date, jour: date) -> int:
    """Âge en années révolues au jour donné."""
    return jour.year - naissance.year - ((jour.month, jour.day) < (naissance.month, naissance.day))


def valider_date_naissance(naissance: date) -> date:
    """Renvoie la date si elle est plausible et que la personne a 18 ans ou plus, sinon ValidationError."""
    aujourd_hui = timezone.localdate()
    if naissance > aujourd_hui:
        raise serializers.ValidationError("La date de naissance ne peut pas être dans le futur.")
    age = age_au(naissance, aujourd_hui)
    if age > AGE_MAXIMUM:
        raise serializers.ValidationError("Vérifiez l'année de naissance.")
    if age < AGE_MINIMUM:
        raise serializers.ValidationError(
            f"Zemy est réservé aux personnes de {AGE_MINIMUM} ans ou plus."
        )
    return naissance
