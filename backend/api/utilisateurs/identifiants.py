"""
==============================================================
Fichier : identifiants.py

Description :
Contrôles communs aux changements d'identifiants d'un compte (email,
numéro de téléphone), depuis l'application comme depuis le dashboard :
- l'email est enregistré en minuscules et doit être libre, majuscules
  comprises (la connexion et « mot de passe oublié » le cherchent ainsi) ;
- le numéro est normalisé (+229…), doit être plausible et libre ;
- depuis l'application, changer un email ou un numéro déjà enregistré
  demande le mot de passe actuel (comme Google) : un téléphone resté
  déverrouillé ne suffit pas pour s'approprier le compte. Les
  administrateurs du dashboard n'y sont pas soumis.
==============================================================
"""
import re

from django.core.cache import cache
from rest_framework import serializers, status
from rest_framework.response import Response

EMAIL_PRIS = "Cette adresse email est déjà utilisée par un autre compte."
TELEPHONE_PRIS = "Ce numéro de téléphone est déjà associé à un autre compte."
TELEPHONE_INVALIDE = "Numéro de téléphone invalide. Vérifiez l'indicatif et le nombre de chiffres."
MOT_DE_PASSE_REQUIS = "Pour changer votre numéro ou votre adresse email, saisissez votre mot de passe actuel."
MOT_DE_PASSE_INCORRECT = "Mot de passe incorrect."
TROP_D_ESSAIS = "Trop d'essais de mot de passe. Réessayez dans 15 minutes."

ESSAIS_MAX = 5
DUREE_BLOCAGE = 15 * 60  # secondes


def _users():
    from ..models.utilisateur import User
    return User.objects


def normaliser_email(valeur):
    """'  Jean@Mail.com ' → 'jean@mail.com' ; vide → None (contrainte UNIQUE nullable)."""
    email = (valeur or '').strip().lower()
    return email or None


def valider_email(valeur, instance=None):
    """Email normalisé, ou ValidationError s'il appartient déjà à un autre compte."""
    email = normaliser_email(valeur)
    if email is None:
        return None
    autres = _users().filter(email__iexact=email)
    if instance is not None:
        autres = autres.exclude(pk=instance.pk)
    if autres.exists():
        raise serializers.ValidationError(EMAIL_PRIS)
    return email


def valider_telephone(valeur, instance=None):
    """Numéro normalisé (+229…), ou ValidationError s'il est invalide ou déjà pris.

    Un numéro inchangé est renvoyé tel quel : un ancien compte au format inhabituel
    peut toujours modifier le reste de son profil.
    """
    from .views.helpers import normalize_phone

    if not valeur:
        return valeur
    telephone = normalize_phone(valeur)
    if instance is not None and telephone == instance.phone:
        return telephone

    chiffres = re.sub(r'\D', '', telephone)
    plausible = telephone.startswith('+') and 8 <= len(chiffres) <= 15
    if plausible and chiffres.startswith('229'):
        # Bénin : 10 chiffres (01 XX XX XX XX) ou l'ancien format à 8 chiffres
        plausible = len(chiffres) - 3 in (8, 10)
    if not plausible:
        raise serializers.ValidationError(TELEPHONE_INVALIDE)

    autres = _users().filter(phone=telephone)
    if instance is not None:
        autres = autres.exclude(pk=instance.pk)
    if autres.exists():
        raise serializers.ValidationError(TELEPHONE_PRIS)
    return telephone


def identifiants_modifies(user, donnees):
    """Identifiants déjà enregistrés que la requête remplace : sous-ensemble de ['email', 'phone'].

    Ajouter un email à un compte qui n'en a pas n'en fait pas partie.
    """
    from .views.helpers import normalize_phone

    champs = []
    if 'email' in donnees and user.email:
        if normaliser_email(donnees.get('email')) != normaliser_email(user.email):
            champs.append('email')
    if 'phone' in donnees and user.phone:
        nouveau = donnees.get('phone')
        if nouveau and normalize_phone(nouveau) != user.phone:
            champs.append('phone')
    return champs


def refus_sans_mot_de_passe(user, donnees):
    """Réponse 400/429 si un email ou un numéro change sans le bon mot de passe actuel, sinon None.

    Le mot de passe est attendu dans `current_password`. Après 5 erreurs, les essais
    sont bloqués 15 minutes pour ce compte.
    """
    if not identifiants_modifies(user, donnees) or not user.has_usable_password():
        return None

    cle = f'zemy:essais-mdp-profil:{user.pk}'
    if (cache.get(cle) or 0) >= ESSAIS_MAX:
        return Response({'error': TROP_D_ESSAIS}, status=status.HTTP_429_TOO_MANY_REQUESTS)

    mot_de_passe = donnees.get('current_password') or ''
    if not mot_de_passe:
        return Response(
            {'error': MOT_DE_PASSE_REQUIS, 'current_password': [MOT_DE_PASSE_REQUIS]},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if not user.check_password(mot_de_passe):
        cache.set(cle, (cache.get(cle) or 0) + 1, DUREE_BLOCAGE)
        return Response(
            {'error': MOT_DE_PASSE_INCORRECT, 'current_password': [MOT_DE_PASSE_INCORRECT]},
            status=status.HTTP_400_BAD_REQUEST,
        )
    cache.delete(cle)
    return None
