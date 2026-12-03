"""
==============================================================
Fichier : programmation.py

Description :
Programmer une tâche Celery sans faire attendre la requête HTTP.

Quand la file de tâches (Redis) est injoignable, apply_async attend environ
6 secondes avant d'échouer (mesuré : 6,1 s). Une réservation mettait donc
6 secondes à se créer. Désormais :
- l'envoi se fait dans un fil séparé : la réponse part tout de suite ;
- si l'envoi échoue, les envois suivants sont suspendus 10 minutes (aucune
  attente inutile) et une seule alerte explique quoi vérifier.
==============================================================
"""
import logging
import threading

from django.core.cache import cache

logger = logging.getLogger(__name__)

CLE_FILE_INJOIGNABLE = 'celery-file-injoignable'
PAUSE_SI_INJOIGNABLE = 10 * 60          # secondes sans nouvel essai
CLE_ALERTE_FILE = 'celery-file-injoignable-alerte'
INTERVALLE_ALERTE = 6 * 60 * 60         # une alerte toutes les 6 h au plus


def _envoyer(tache, args, kwargs, options):
    try:
        tache.apply_async(args=args, kwargs=kwargs, retry=False, **options)
    except Exception as e:
        cache.set(CLE_FILE_INJOIGNABLE, 1, PAUSE_SI_INJOIGNABLE)
        if cache.add(CLE_ALERTE_FILE, 1, INTERVALLE_ALERTE):
            logger.error(
                f"[Celery] File de tâches injoignable ({type(e).__name__}) : les tâches différées "
                f"(ex. expiration d'une demande sans réponse du conducteur) ne sont pas programmées. "
                f"Vérifier REDIS_URL, Redis et le worker Celery sur le serveur."
            )


def programmer_tache(tache, args=(), kwargs=None, en_arriere_plan=True, **options):
    """
    Programme `tache` (une tâche Celery) avec `options` (ex. countdown=1800).
    Renvoie False si la tâche n'a pas pu être confiée (pas de Celery, file injoignable).
    """
    if not hasattr(tache, 'apply_async'):
        return False
    if cache.get(CLE_FILE_INJOIGNABLE):
        return False  # file injoignable il y a peu : on n'attend pas 6 s pour rien

    if not en_arriere_plan:
        _envoyer(tache, tuple(args), kwargs or {}, options)
        return True
    threading.Thread(
        target=_envoyer, args=(tache, tuple(args), kwargs or {}, options),
        daemon=True, name='programmation-tache',
    ).start()
    return True
