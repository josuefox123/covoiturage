"""
========================================================

Fichier :
private_media.py

Description :
Stockage privé des pièces justificatives (permis, assurance, pièces
d'identité et selfies de vérification).

Ces fichiers ne vivent PAS dans MEDIA_ROOT (servi publiquement sous /media/) :
ils sont rangés dans PRIVATE_MEDIA_ROOT et ne sont lisibles que par une URL
signée et temporaire (/api/private-media/<jeton>/). Une telle URL n'est
produite que dans les réponses destinées à une personne autorisée
(propriétaire du document ou administrateur), voir VehicleSerializer.

Projet :
Zemy

========================================================
"""
import logging
import mimetypes
import os
import posixpath
from typing import Any

from django.conf import settings
from django.core import signing
from django.core.exceptions import SuspiciousFileOperation
from django.core.files.storage import FileSystemStorage
from django.http import FileResponse, Http404, HttpResponse
from django.urls import reverse
from django.utils.deconstruct import deconstructible
from django.views.decorators.http import require_safe
from django.views.static import serve as static_serve

logger = logging.getLogger(__name__)

# Sous-dossiers (relatifs à la racine de stockage) qui contiennent des pièces justificatives.
PRIVATE_MEDIA_PREFIXES = ('licenses/', 'insurances/', 'verifications/')

_SIGNING_SALT = 'zemy.private-media'


def _url_max_age():
    return int(getattr(settings, 'PRIVATE_MEDIA_URL_MAX_AGE', 3600))


def _is_private_name(name):
    normalized = posixpath.normpath(str(name).replace('\\', '/')).lstrip('/').lower()
    return any(
        normalized == prefix.rstrip('/') or normalized.startswith(prefix)
        for prefix in PRIVATE_MEDIA_PREFIXES
    )


# Ancien emplacement (MEDIA_ROOT) : utilisé seulement pour les fichiers pas encore déplacés.
_legacy_public_storage = FileSystemStorage()


@deconstructible(path='api.private_media.PrivateMediaStorage')
class PrivateMediaStorage(FileSystemStorage):
    """
    Stockage disque situé hors de MEDIA_ROOT (settings.PRIVATE_MEDIA_ROOT).
    url() ne renvoie jamais de chemin /media/ : uniquement une URL signée
    qui expire après PRIVATE_MEDIA_URL_MAX_AGE secondes.
    """

    @property
    def base_location(self):
        return settings.PRIVATE_MEDIA_ROOT

    @property
    def location(self):
        return os.path.abspath(self.base_location)

    def save(self, name, content, max_length=None):
        try:
            return super().save(name, content, max_length=max_length)
        except PermissionError:
            # Serveur dont le dossier privé n'est pas accessible en écriture : l'envoi ne doit
            # jamais échouer. Le fichier va à l'ancien emplacement, que Django refuse de servir
            # publiquement (serve_public_media) et que l'URL signée sait lire.
            logger.error(
                "Stockage privé %s non accessible en écriture : document enregistré dans MEDIA_ROOT. "
                "Donner les droits d'écriture puis lancer « manage.py move_private_documents ».",
                self.location,
            )
            if hasattr(content, 'seek'):
                content.seek(0)
            return _legacy_public_storage.save(name, content, max_length=max_length)

    def is_name_available(self, name, max_length=None):
        # On ne réutilise jamais un nom encore présent à l'ancien emplacement public :
        # sinon l'URL signée d'un ancien document pourrait servir un autre fichier.
        if not super().is_name_available(name, max_length=max_length):
            return False
        return not _legacy_public_storage.exists(name)

    def url(self, name):
        token = signing.dumps(str(name), salt=_SIGNING_SALT, compress=True)
        return reverse('private-media', kwargs={'token': token})


private_media_storage = PrivateMediaStorage()


def private_storage():
    """Callable passé à `storage=` des champs fichiers sensibles (référencé par les migrations)."""
    return private_media_storage


@require_safe
def serve_private_media(request, token):
    """
    Sert une pièce justificative à partir d'une URL signée.
    Le jeton est l'autorisation : il n'est émis que pour le propriétaire ou un administrateur,
    et il expire (les balises <img> ne peuvent pas envoyer d'en-tête Authorization).
    """
    try:
        name = signing.loads(token, salt=_SIGNING_SALT, max_age=_url_max_age())
    except signing.SignatureExpired:
        return HttpResponse(
            "Ce lien a expiré. Rechargez la page pour en obtenir un nouveau.",
            status=410,
            content_type='text/plain; charset=utf-8',
        )
    except signing.BadSignature:
        raise Http404

    if not isinstance(name, str) or not _is_private_name(name):
        raise Http404

    try:
        storage = private_media_storage
        if not storage.exists(name):
            # Fichier pas encore déplacé vers le stockage privé (déploiement en cours).
            storage = _legacy_public_storage
            if not storage.exists(name):
                raise Http404
        handle = storage.open(name, 'rb')
    except (OSError, SuspiciousFileOperation):
        raise Http404

    content_type, _ = mimetypes.guess_type(name)
    response = FileResponse(
        handle,
        content_type=content_type or 'application/octet-stream',
        filename=posixpath.basename(name),
    )
    # Pas de copie dans le cache disque du navigateur ou d'un proxy (pièces d'identité).
    response['Cache-Control'] = 'private, no-store'
    response['X-Content-Type-Options'] = 'nosniff'
    response['Referrer-Policy'] = 'no-referrer'
    response['Content-Security-Policy'] = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox"
    return response


def serve_public_media(request, path):
    """
    Sert /media/ comme django.views.static.serve, sauf les dossiers de pièces justificatives :
    même s'il en reste à l'ancien emplacement, ils ne sont jamais servis publiquement.
    """
    if _is_private_name(path):
        raise Http404
    return static_serve(request, path, document_root=settings.MEDIA_ROOT)


def _count_files(path):
    if os.path.isdir(path) and not os.path.islink(path):
        return sum(len(files) for _root, _dirs, files in os.walk(path))
    return 1


def _merge_move(src, dst):
    """
    Déplace src (fichier ou dossier) vers dst sans jamais rien écraser.
    os.rename conserve propriétaire et droits (même système de fichiers).
    Retourne (fichiers déplacés, conflits).
    """
    if not os.path.lexists(dst):
        count = _count_files(src)
        os.rename(src, dst)
        return count, 0
    if os.path.isdir(src) and os.path.isdir(dst):
        moved = conflicts = 0
        for entry in os.listdir(src):
            m, c = _merge_move(os.path.join(src, entry), os.path.join(dst, entry))
            moved += m
            conflicts += c
        try:
            os.rmdir(src)
        except OSError:
            pass
        return moved, conflicts
    logger.warning("Pièce justificative non déplacée (un fichier du même nom existe déjà) : %s", dst)
    return 0, 1


def _prepare_root(root, model_dir):
    """
    Crée la racine de destination avec le propriétaire et les droits du dossier modèle
    (MEDIA_ROOT), pour que le serveur d'application puisse y écrire les nouveaux envois.
    Retourne False si c'est impossible : la commande devra être relancée par le bon utilisateur.
    """
    if os.path.isdir(root):
        return os.access(root, os.W_OK | os.X_OK)
    try:
        os.makedirs(root)
    except OSError:
        return False  # jamais d'erreur bloquante pendant « migrate » au déploiement
    ref = os.stat(model_dir)
    chown = getattr(os, 'chown', None)  # absent sous Windows
    try:
        os.chmod(root, ref.st_mode & 0o7777)
        current = os.stat(root)
        if chown and (current.st_uid, current.st_gid) != (ref.st_uid, ref.st_gid):
            chown(root, ref.st_uid, ref.st_gid)
    except OSError:
        try:
            os.rmdir(root)
        except OSError:
            pass
        return False
    return True


def move_private_documents(to_private=True):
    """
    Déplace les pièces justificatives entre MEDIA_ROOT (public) et PRIVATE_MEDIA_ROOT.
    Idempotent et sans écrasement. Les chemins enregistrés en base ne changent pas :
    seule la racine de stockage change.
    Retourne un dict {'moved': int, 'conflicts': int, 'skipped': str | None}.
    """
    media_root = os.path.abspath(settings.MEDIA_ROOT)
    private_root = os.path.abspath(settings.PRIVATE_MEDIA_ROOT)
    src_root, dst_root = (media_root, private_root) if to_private else (private_root, media_root)
    result: dict[str, Any] = {'moved': 0, 'conflicts': 0, 'skipped': None}

    sources = [
        os.path.join(src_root, prefix.rstrip('/'))
        for prefix in PRIVATE_MEDIA_PREFIXES
        if os.path.isdir(os.path.join(src_root, prefix.rstrip('/')))
    ]
    if not sources:
        return result

    if not to_private:
        os.makedirs(dst_root, exist_ok=True)
    elif not _prepare_root(dst_root, src_root):
        result['skipped'] = (
            f"Impossible de préparer {dst_root} avec le même propriétaire que {src_root}. "
            "Relancez « python manage.py move_private_documents » avec l'utilisateur "
            "du serveur d'application."
        )
        logger.warning(result['skipped'])
        return result

    for src in sources:
        dst = os.path.join(dst_root, os.path.basename(src))
        try:
            moved, conflicts = _merge_move(src, dst)
        except OSError as exc:
            logger.warning("Déplacement impossible de %s vers %s : %s", src, dst, exc)
            result['conflicts'] += 1
            continue
        result['moved'] += moved
        result['conflicts'] += conflicts
    return result
