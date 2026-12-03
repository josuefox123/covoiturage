"""
Zemy — Acceptation des documents légaux (CGU, politique de confidentialité).

GET  /api/legal/consents/        → versions déjà acceptées par l'utilisateur connecté
POST /api/legal/consents/        → enregistre l'acceptation (bouton « J'accepte » de l'app)
GET  /api/admin/consentements/   → dashboard : qui a signé la version en vigueur, avec la date
POST /api/auth/date-naissance/   → date de naissance d'un compte créé avant qu'elle soit demandée

Corps du POST /legal/consents/ :
    {
      "documents": [{"document": "cgu", "version": "2026-12-03"}, ...],
      "source": "inscription" | "connexion" | "mise_a_jour",
      "platform": "android", "app_version": "1.0.1"
    }

Le texte des documents vit dans l'application (mis à jour par OTA) ; le serveur
conserve la preuve : utilisateur, document, version, date, adresse IP, appareil.
Renvoyer deux fois la même acceptation ne crée pas de doublon.
"""
import re

from django.db import IntegrityError, transaction
from django.db.models import Exists, F, Max, OuterRef, Q
from rest_framework import permissions, serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from ..models import LegalConsent, User
from ..models.juridique import VERSIONS_EN_VIGUEUR
from ..pagination import ZemyPagination
from ..utilisateurs.age import age_au, valider_date_naissance

DOCUMENTS = {code for code, _ in LegalConsent.DOCUMENT_CHOICES}
SOURCES = {code for code, _ in LegalConsent.SOURCE_CHOICES}
VERSION_RE = re.compile(r'^\d{4}-\d{2}-\d{2}$')
IP_RE = re.compile(r'^[0-9a-fA-F:.]{3,45}$')


class DocumentsInvalides(ValueError):
    """Liste de documents acceptés mal formée : le message est destiné à l'utilisateur."""


def _client_ip(request):
    """Adresse vue par Nginx (X-Real-IP) ou adresse directe ; jamais une valeur libre du client."""
    for candidate in (request.META.get('HTTP_X_REAL_IP', ''), request.META.get('REMOTE_ADDR', '')):
        candidate = (candidate or '').strip()
        if candidate and IP_RE.match(candidate):
            return candidate
    return None


def _serialize(consent):
    return {
        'document': consent.document,
        'version': consent.version,
        'accepted_at': consent.accepted_at,
        'source': consent.source,
    }


def lire_documents(documents):
    """Contrôle la liste envoyée par l'application ; renvoie [(document, version), ...]."""
    if not isinstance(documents, list) or not documents or len(documents) > 10:
        raise DocumentsInvalides('Indiquez les documents acceptés.')
    cleaned = []
    for item in documents:
        if not isinstance(item, dict):
            raise DocumentsInvalides('Format de document invalide.')
        document = str(item.get('document', ''))
        version = str(item.get('version', ''))
        if document not in DOCUMENTS:
            raise DocumentsInvalides(f'Document inconnu : {document[:30]}.')
        if not VERSION_RE.match(version):
            raise DocumentsInvalides('Version invalide (format AAAA-MM-JJ attendu).')
        cleaned.append((document, version))
    return cleaned


def enregistrer_consentements(user, documents, request, source='mise_a_jour', platform='', app_version=''):
    """
    Enregistre la preuve d'acceptation de `documents` ([(document, version), ...]) par `user`.
    Sans doublon : une acceptation déjà enregistrée est renvoyée telle quelle.
    """
    if source not in SOURCES:
        source = 'mise_a_jour'
    context = {
        'source': source,
        'ip_address': _client_ip(request),
        'forwarded_for': request.META.get('HTTP_X_FORWARDED_FOR', '')[:255],
        'user_agent': request.META.get('HTTP_USER_AGENT', '')[:255],
        'platform': str(platform or '')[:20],
        'app_version': str(app_version or '')[:40],
    }
    recorded = []
    for document, version in documents:
        try:
            with transaction.atomic():
                consent, _ = LegalConsent.objects.get_or_create(
                    user=user, document=document, version=version, defaults=context,
                )
        except IntegrityError:
            # Deux envois simultanés : l'autre a déjà enregistré l'acceptation.
            consent = LegalConsent.objects.get(user=user, document=document, version=version)
        recorded.append(consent)
    return recorded


@api_view(['GET', 'POST'])
@permission_classes([permissions.IsAuthenticated])
def legal_consents(request):
    user = request.user

    if request.method == 'GET':
        consents = LegalConsent.objects.filter(user=user).order_by('-accepted_at')
        return Response({
            'consents': [_serialize(c) for c in consents],
            'versions_en_vigueur': VERSIONS_EN_VIGUEUR,
        })

    try:
        cleaned = lire_documents(request.data.get('documents'))
    except DocumentsInvalides as e:
        return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

    recorded = enregistrer_consentements(
        user, cleaned, request,
        source=str(request.data.get('source', 'mise_a_jour')),
        platform=request.data.get('platform', ''),
        app_version=request.data.get('app_version', ''),
    )
    return Response({'consents': [_serialize(c) for c in recorded]}, status=status.HTTP_201_CREATED)


# ---------------------------------------------------------------------------
# Date de naissance d'un compte existant
# ---------------------------------------------------------------------------

class _DateNaissanceSerializer(serializers.Serializer):
    date_of_birth = serializers.DateField(
        input_formats=['%Y-%m-%d'],
        error_messages={'invalid': 'Date invalide (format AAAA-MM-JJ attendu).',
                        'required': 'Indiquez votre date de naissance.',
                        'null': 'Indiquez votre date de naissance.'},
    )

    def validate_date_of_birth(self, value):
        return valider_date_naissance(value)


@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def definir_date_naissance(request):
    """
    Enregistre la date de naissance de l'utilisateur connecté, une seule fois.
    Une date déjà enregistrée ne se change que par le support (dashboard).
    """
    user = request.user
    serializer = _DateNaissanceSerializer(data=request.data)
    if not serializer.is_valid():
        erreurs = serializer.errors.get('date_of_birth') or ['Date de naissance invalide.']
        return Response({'error': str(erreurs[0]), 'date_of_birth': erreurs}, status=status.HTTP_400_BAD_REQUEST)

    naissance = serializer.validated_data['date_of_birth']
    if user.date_of_birth and user.date_of_birth != naissance:
        return Response(
            {'error': 'Votre date de naissance est déjà enregistrée. Pour la corriger, contactez le support.'},
            status=status.HTTP_409_CONFLICT,
        )
    if not user.date_of_birth:
        user.date_of_birth = naissance
        user.save(update_fields=['date_of_birth'])
    return Response({'date_of_birth': user.date_of_birth.isoformat()})


# ---------------------------------------------------------------------------
# Dashboard : suivi des signatures
# ---------------------------------------------------------------------------

def _preuve(consent):
    if consent is None:
        return None
    return {
        'version': consent.version,
        'a_jour': consent.version == VERSIONS_EN_VIGUEUR.get(consent.document),
        'accepted_at': consent.accepted_at,
        'source': consent.source,
        'source_label': consent.get_source_display(),
        'platform': consent.platform,
        'app_version': consent.app_version,
        'ip_address': consent.ip_address,
        'user_agent': consent.user_agent,
    }


def _ligne_admin(user, aujourd_hui):
    dernieres = {}
    for consent in sorted(user.legal_consents.all(), key=lambda c: c.accepted_at, reverse=True):
        dernieres.setdefault(consent.document, consent)
    documents = {doc: _preuve(dernieres.get(doc)) for doc in VERSIONS_EN_VIGUEUR}
    if all(p and p['a_jour'] for p in documents.values()):
        statut = 'signe'
    elif dernieres:
        statut = 'ancienne_version'
    else:
        statut = 'non_signe'
    return {
        'id': str(user.id),
        'full_name': user.full_name,
        'phone': user.phone,
        'email': user.email,
        'avatar': user.avatar.url if user.avatar else None,
        'created_at': user.created_at,
        'date_of_birth': user.date_of_birth,
        'age': age_au(user.date_of_birth, aujourd_hui) if user.date_of_birth else None,
        'statut': statut,
        'documents': documents,
        'historique': [
            {'document': c.document, **(_preuve(c) or {})}
            for c in sorted(user.legal_consents.all(), key=lambda c: c.accepted_at, reverse=True)
        ],
    }


@api_view(['GET'])
@permission_classes([permissions.IsAdminUser])
def admin_consentements(request):
    """
    Liste des utilisateurs (hors administrateurs et comptes archivés) avec, pour chaque
    document, la dernière acceptation (date, version, appareil, IP).

    Filtres : ?statut=signe|a_signer, ?naissance=manquante, ?search=nom/téléphone/e-mail,
    pagination ?page= & ?page_size=.
    """
    from django.utils import timezone

    base = User.objects.filter(is_staff=False, is_archived=False)
    signe_cgu = Exists(LegalConsent.objects.filter(
        user=OuterRef('pk'), document='cgu', version=VERSIONS_EN_VIGUEUR['cgu']))
    signe_conf = Exists(LegalConsent.objects.filter(
        user=OuterRef('pk'), document='confidentialite', version=VERSIONS_EN_VIGUEUR['confidentialite']))
    base = base.annotate(signe_cgu=signe_cgu, signe_conf=signe_conf)
    condition_signe = Q(signe_cgu=True, signe_conf=True)

    stats = {
        'total': base.count(),
        'signes': base.filter(condition_signe).count(),
        'sans_date_naissance': base.filter(date_of_birth__isnull=True).count(),
    }
    stats['a_signer'] = stats['total'] - stats['signes']

    qs = base
    statut = request.query_params.get('statut')
    if statut == 'signe':
        qs = qs.filter(condition_signe)
    elif statut == 'a_signer':
        qs = qs.exclude(condition_signe)
    if request.query_params.get('naissance') == 'manquante':
        qs = qs.filter(date_of_birth__isnull=True)
    recherche = (request.query_params.get('search') or '').strip()
    if recherche:
        qs = qs.filter(
            Q(full_name__icontains=recherche) | Q(phone__icontains=recherche) | Q(email__icontains=recherche)
        )

    qs = (
        qs.annotate(derniere_signature=Max('legal_consents__accepted_at'))
        .prefetch_related('legal_consents')
        .order_by(F('derniere_signature').desc(nulls_last=True), '-created_at')
    )

    paginator = ZemyPagination()
    page = paginator.paginate_queryset(qs, request) or []
    aujourd_hui = timezone.localdate()
    reponse = paginator.get_paginated_response([_ligne_admin(u, aujourd_hui) for u in page])
    reponse.data['stats'] = stats
    reponse.data['versions_en_vigueur'] = VERSIONS_EN_VIGUEUR
    return reponse
