"""
==============================================================
Fichier : accompagnants.py

Description :
Personnes qui voyagent avec le passager qui réserve (2 places ou plus) :
nom et prénom, et s'il s'agit d'un enfant. Cela rassure le conducteur et
lui dit qui monte dans son véhicule. Aucune pièce d'identité n'est demandée.

Format enregistré : [{"nom": "Awa Dossou", "enfant": false}, ...]
- au plus (places réservées - 1) personnes : la première place est celle du
  passager qui réserve ;
- la liste peut être vide (anciennes versions de l'app, qui ne l'envoient pas).
==============================================================
"""
import json

from rest_framework.exceptions import ValidationError

LONGUEUR_MIN_NOM = 2
LONGUEUR_MAX_NOM = 80


def normaliser_accompagnants(valeur, places: int) -> list:
    """Valide et nettoie la liste envoyée par l'app. Lève ValidationError si elle est incorrecte."""
    if valeur in (None, '', [], {}):
        return []
    if isinstance(valeur, str):
        try:
            valeur = json.loads(valeur)
        except (TypeError, ValueError):
            raise ValidationError({"accompagnants": "Liste des accompagnants illisible."})
    if not isinstance(valeur, list):
        raise ValidationError({"accompagnants": "Liste des accompagnants illisible."})

    maximum = max(0, int(places) - 1)
    if len(valeur) > maximum:
        raise ValidationError({
            "accompagnants": (
                f"Vous avez indiqué {len(valeur)} accompagnant(s) pour {places} place(s) : "
                f"au plus {maximum}, la première place étant la vôtre."
            )
        })

    resultat = []
    for numero, personne in enumerate(valeur, start=2):
        if isinstance(personne, dict):
            nom = personne.get('nom') or personne.get('name') or ''
            enfant = personne.get('enfant') is True or str(personne.get('enfant')).lower() == 'true'
        elif isinstance(personne, str):
            nom, enfant = personne, False
        else:
            raise ValidationError({"accompagnants": f"Passager {numero} : informations illisibles."})

        nom = ' '.join(str(nom).split())
        if len(nom) < LONGUEUR_MIN_NOM:
            raise ValidationError({"accompagnants": f"Passager {numero} : indiquez son nom et prénom."})
        if len(nom) > LONGUEUR_MAX_NOM:
            raise ValidationError({"accompagnants": f"Passager {numero} : nom trop long ({LONGUEUR_MAX_NOM} caractères au plus)."})
        resultat.append({'nom': nom, 'enfant': bool(enfant)})
    return resultat


def texte_accompagnants(liste) -> str:
    """« Awa Dossou, Koffi Dossou (enfant) » pour un texte lisible."""
    return ', '.join(
        f"{p.get('nom', '')}{' (enfant)' if p.get('enfant') else ''}"
        for p in (liste or []) if isinstance(p, dict) and p.get('nom')
    )
