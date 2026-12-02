"""
==============================================================
Fichier : lieux.py

Description :
Un lieu peut être enregistré avec la précision saisie par l'utilisateur,
séparée par « ||| » : « Calavi kpota|||Carrefour ». Ce séparateur technique ne
doit jamais apparaître dans un texte lu par quelqu'un (notification, message,
reçu, libellé de paiement) : on écrit « Calavi kpota · Carrefour ».
==============================================================
"""
import re

SEPARATEUR_PRECISION = '|||'


def lieu_lisible(valeur) -> str:
    """« Calavi kpota|||Carrefour » → « Calavi kpota · Carrefour »."""
    if valeur is None:
        return ''
    texte = str(valeur)
    if SEPARATEUR_PRECISION not in texte:
        return texte.strip()
    nom, _, precision = texte.partition(SEPARATEUR_PRECISION)
    nom, precision = nom.strip(), precision.replace(SEPARATEUR_PRECISION, ' ').strip()
    return f"{nom} · {precision}" if nom and precision else (nom or precision)


def nom_lieu(valeur) -> str:
    """Nom du lieu sans la précision."""
    return str(valeur or '').split(SEPARATEUR_PRECISION, 1)[0].strip()


def sans_separateur(texte):
    """Remplace tout « ||| » restant dans un texte libre."""
    if not isinstance(texte, str) or SEPARATEUR_PRECISION not in texte:
        return texte
    return re.sub(r'\s*\|\|\|\s*', ' · ', texte)
