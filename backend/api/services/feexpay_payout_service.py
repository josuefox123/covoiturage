"""
feexpay_payout_service.py

Service de reversement Mobile Money via l'API officielle FeexPay V2.
Gère à la fois :
  1. Les reversements de gains aux conducteurs (Driver Payout)
  2. Les remboursements de passagers (Passenger Refund / Disbursement)

MODES DE FONCTIONNEMENT :
  - automatic : Si FEEXPAY_PAYOUT_ENABLED=True et credentials configurés,
                l'opération est exécutée automatiquement via l'API FeexPay.
  - manual    : Fallback sécurisé — l'administrateur valide et traite manuellement.

SPÉCIFICATIONS FEEXPAY V2 :
  - Base URL : https://api-v2.feexpay.me
  - Endpoint Payout : POST /api/payouts/public/transfer/global
  - Endpoint Status : GET /api/payouts/status/public/{reference}
  - Headers : Authorization: Bearer <FEEXPAY_API_TOKEN>
  - Body :
    {
      "shop": "<merchant_id>",
      "amount": <montant_entier_xof>,
      "phoneNumber": "<phone_normalisé_229...>",
      "network": "MTN" | "MOOV" | "CELTIIS",
      "motif": "<motif_operation>"
    }

Projet : Zemy
"""
import re
import unicodedata
import uuid
import logging
import requests
from typing import Optional
from django.conf import settings
from django.utils import timezone

logger = logging.getLogger(__name__)


def normalize_phone_number(phone: str) -> str:
    """
    Numéro au format attendu par FeexPay pour le Bénin : 229 + 10 chiffres
    commençant par 01 (ex. 2290166000000, documentation FeexPay V2).
    - 0166000000 (10 chiffres)       → 2290166000000
    - 66000000 (ancien format, 8)    → 2290166000000
    - 22966000000 (229 + 8 chiffres) → 2290166000000
    - +229 01 66 00 00 00            → 2290166000000
    Les autres formats sont renvoyés tels quels (chiffres seulement).
    """
    if not phone:
        return ""
    digits = re.sub(r'\D', '', str(phone))
    if len(digits) == 10 and digits.startswith('01'):
        return f"229{digits}"
    if len(digits) == 8:
        return f"22901{digits}"
    if len(digits) == 11 and digits.startswith('229'):
        return f"22901{digits[3:]}"
    return digits


def normalize_network(operator: str) -> str:
    """Normalise le réseau Mobile Money pour FeexPay (MTN, MOOV, CELTIIS)."""
    op = (operator or '').strip().lower()
    mapping = {
        'mtn': 'MTN',
        'moov': 'MOOV',
        'celtiis': 'CELTIIS',
    }
    return mapping.get(op, 'MTN')


def clean_motif(motif: str) -> str:
    """
    Motif accepté par FeexPay : « sans caractères spéciaux ». On garde les
    lettres sans accent, les chiffres et les espaces (« ZMY-PAYOUT-AB12 »
    devient « ZMYPAYOUTAB12 »), 100 caractères au plus.
    """
    texte = unicodedata.normalize('NFKD', str(motif or '')).encode('ascii', 'ignore').decode('ascii')
    texte = re.sub(r'[^A-Za-z0-9 ]+', '', texte)
    texte = re.sub(r'\s+', ' ', texte).strip()
    return (texte or 'Zemy')[:100]


def detail_erreur_feexpay(raw: dict, status_code: int) -> str:
    """
    Motif de refus de FeexPay, détail compris : « Validation failed » seul ne dit pas
    quel champ pose problème. On ajoute la liste des erreurs renvoyée par FeexPay
    (champ « errors », « details » ou « message » sous forme de liste). Ce texte est
    réservé à l'équipe (alerte Slack, dashboard) ; le conducteur voit une phrase claire.
    """
    if not isinstance(raw, dict):
        return f"HTTP {status_code}"
    message = raw.get('message') or raw.get('error') or f"HTTP {status_code}"
    if isinstance(message, (list, tuple)):
        message = ' ; '.join(str(m) for m in message)
    details = raw.get('errors') or raw.get('details') or raw.get('data')
    if details and details != message:
        if isinstance(details, dict):
            details = ' ; '.join(f"{k}: {v}" for k, v in details.items())
        elif isinstance(details, (list, tuple)):
            details = ' ; '.join(str(d) for d in details)
        message = f"{message} — {details}"
    if str(message).strip() == 'Validation failed':
        # Pas de détail : on joint la réponse brute (sans données sensibles) pour diagnostiquer
        message = f"{message} — réponse FeexPay : {str(raw)[:300]}"
    return str(message)[:500]


class FeexPayPayoutResult:
    """Résultat structuré d'un appel Payout / Refund FeexPay."""
    def __init__(
        self,
        success: bool,
        reference: Optional[str] = None,
        status: str = 'PENDING',
        error: Optional[str] = None,
        error_code: Optional[str] = None,
        raw_response: Optional[dict] = None
    ):
        self.success = success
        self.reference = reference
        self.status = status  # 'SUCCESSFUL', 'PENDING', 'FAILED', 'PROCESSING'
        self.error = error
        self.error_code = error_code
        self.raw_response = raw_response or {}

    def to_dict(self) -> dict:
        return {
            'success': self.success,
            'reference': self.reference,
            'status': self.status,
            'error': self.error,
            'error_code': self.error_code,
        }


class FeexPayPayoutService:
    """
    Service de gestion des reversements (payouts et refunds) via l'API officielle FeexPay V2.
    """

    DEFAULT_PAYOUT_URL = "https://api-v2.feexpay.me/api/payouts/public/transfer/global"
    # Celtiis Bénin n'est pas accepté par l'adresse « global » (MTN et MOOV seulement)
    CELTIIS_PATH = "celtiis_bj"
    CELTIIS_NETWORK = "CELTIIS BJ"
    MIN_AMOUNT = 50
    DEFAULT_STATUS_URL = "https://api-v2.feexpay.me/api/payouts/status/public/"

    @classmethod
    def is_automatic_enabled(cls) -> bool:
        """
        Vérifie si le mode automatique FeexPay Payout est actif et configuré.
        """
        enabled = getattr(settings, 'FEEXPAY_PAYOUT_ENABLED', False)
        token = getattr(settings, 'FEEXPAY_API_TOKEN', '')
        shop = getattr(settings, 'FEEXPAY_MERCHANT_ID', '')
        return bool(enabled) and bool(token) and bool(shop)

    @classmethod
    def _get_headers(cls) -> dict:
        token = getattr(settings, 'FEEXPAY_API_TOKEN', '')
        return {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        }

    @classmethod
    def send_disbursement(
        cls,
        amount: int,
        phone_number: str,
        operator: str,
        reference: str,
        motif: str
    ) -> FeexPayPayoutResult:
        """
        Envoie une requête de virement Mobile Money à FeexPay V2.
        Utilisé pour les reversements conducteurs et remboursements passagers.
        """
        if not cls.is_automatic_enabled():
            return FeexPayPayoutResult(
                success=False,
                status='FAILED',
                error="Virement automatique désactivé ou non configuré — passer par le mode manuel.",
                error_code="PAYOUT_NOT_CONFIGURED"
            )

        if not amount or int(amount) < cls.MIN_AMOUNT:
            return FeexPayPayoutResult(
                success=False,
                status='FAILED',
                error=f"Le montant minimum d'un virement est de {cls.MIN_AMOUNT} FCFA.",
                error_code="INVALID_AMOUNT"
            )

        clean_phone = normalize_phone_number(phone_number)
        if not clean_phone or len(clean_phone) < 8:
            return FeexPayPayoutResult(
                success=False,
                status='FAILED',
                error=f"Numéro de téléphone Mobile Money invalide: {phone_number}",
                error_code="INVALID_PHONE"
            )

        network = normalize_network(operator)
        shop = getattr(settings, 'FEEXPAY_MERCHANT_ID', '')
        payout_url = getattr(settings, 'FEEXPAY_PAYOUT_URL', cls.DEFAULT_PAYOUT_URL) or cls.DEFAULT_PAYOUT_URL
        if network == 'CELTIIS':
            # Adresse dédiée : …/api/payouts/public/celtiis_bj, réseau « CELTIIS BJ »
            payout_url = payout_url.rstrip('/').rsplit('/payouts/public/', 1)[0] + f"/payouts/public/{cls.CELTIIS_PATH}"
            network = cls.CELTIIS_NETWORK

        payload = {
            "shop": str(shop),
            "amount": int(amount),
            "phoneNumber": clean_phone,
            "network": network,
            "motif": clean_motif(motif),
        }

        # Masquer les données sensibles dans les logs
        masked_phone = f"{clean_phone[:4]}****{clean_phone[-2:]}" if len(clean_phone) >= 6 else clean_phone
        logger.info(
            f"[FEEXPAY-PAYOUT] Envoi virement {reference} — Montant: {amount} XOF — "
            f"Réseau: {network} — Bénéficiaire: {masked_phone}"
        )

        try:
            response = requests.post(
                payout_url,
                json=payload,
                headers=cls._get_headers(),
                timeout=30
            )

            raw = {}
            try:
                raw = response.json()
            except Exception:
                raw = {"raw_text": response.text}

            logger.info(
                f"[FEEXPAY-PAYOUT] Réponse FeexPay pour {reference}: "
                f"HTTP {response.status_code} — {raw}"
            )

            if response.status_code in [200, 201]:
                feexpay_ref = (
                    raw.get('reference') or
                    raw.get('id') or
                    raw.get('transaction_id') or
                    f"FXP-{uuid.uuid4().hex[:10].upper()}"
                )
                raw_status = str(raw.get('status', 'PENDING')).upper()

                # Statut immédiat retourné par FeexPay
                if raw_status in ['SUCCESSFUL', 'SUCCESS', 'APPROVED', 'PAID', 'COMPLETED']:
                    p_status = 'SUCCESSFUL'
                elif raw_status in ['FAILED', 'DECLINED', 'REJECTED', 'ERROR']:
                    p_status = 'FAILED'
                else:
                    p_status = 'PENDING'

                return FeexPayPayoutResult(
                    success=True,
                    reference=str(feexpay_ref),
                    status=p_status,
                    raw_response=raw
                )
            else:
                error_msg = detail_erreur_feexpay(raw, response.status_code)
                error_code = str(raw.get('code') or response.status_code)
                return FeexPayPayoutResult(
                    success=False,
                    status='FAILED',
                    error=error_msg,
                    error_code=error_code,
                    raw_response=raw
                )

        except requests.Timeout:
            logger.error(f"[FEEXPAY-PAYOUT] Timeout lors du virement pour {reference}")
            # En cas de timeout, l'opération peut être passée côté FeexPay :
            # Ne PAS marquer comme FAILED immédiatement, marquer PROCESSING pour vérification statut.
            return FeexPayPayoutResult(
                success=False,
                status='PROCESSING',
                error="Timeout lors de la connexion à FeexPay. L'état doit être vérifié ultérieurement.",
                error_code="TIMEOUT"
            )
        except requests.RequestException as e:
            logger.error(f"[FEEXPAY-PAYOUT] Erreur réseau FeexPay pour {reference}: {e}")
            return FeexPayPayoutResult(
                success=False,
                status='FAILED',
                error=f"Erreur de communication avec FeexPay: {str(e)}",
                error_code="NETWORK_ERROR"
            )
        except Exception as e:
            logger.error(f"[FEEXPAY-PAYOUT] Exception inattendue pour {reference}: {e}")
            return FeexPayPayoutResult(
                success=False,
                status='FAILED',
                error=str(e),
                error_code="UNEXPECTED_ERROR"
            )

    @classmethod
    def create_payout(cls, payout) -> FeexPayPayoutResult:
        """
        Initie un payout conducteur via FeexPay Payout API.
        Idempotent : vérifie si une référence FeexPay est déjà enregistrée.
        """
        if payout.feexpay_reference:
            logger.warning(
                f"[PAYOUT] {payout.payout_reference} a déjà une ref FeexPay "
                f"({payout.feexpay_reference}) — appel ignoré (idempotence)."
            )
            return FeexPayPayoutResult(
                success=True,
                reference=payout.feexpay_reference,
                status='SUCCESSFUL',
                error_code="ALREADY_PROCESSED"
            )

        ref = payout.payout_reference or f"ZMY-PAYOUT-{payout.id}"
        # Motif court, comme l'exemple de la documentation FeexPay (« Paiement client »)
        motif = f"Retrait Zemy {re.sub(r'[^A-Za-z0-9]', '', ref)[-8:]}"

        return cls.send_disbursement(
            amount=payout.amount,
            phone_number=payout.phone_number,
            operator=payout.operator,
            reference=ref,
            motif=motif
        )

    @classmethod
    def create_refund(cls, refund) -> FeexPayPayoutResult:
        """
        Initie un remboursement passager via FeexPay Payout (disbursement) API.
        Idempotent : vérifie si une référence FeexPay est déjà enregistrée.
        """
        if refund.feexpay_reference:
            logger.warning(
                f"[REFUND] {refund.refund_reference} a déjà une ref FeexPay "
                f"({refund.feexpay_reference}) — appel ignoré (idempotence)."
            )
            return FeexPayPayoutResult(
                success=True,
                reference=refund.feexpay_reference,
                status='SUCCESSFUL',
                error_code="ALREADY_PROCESSED"
            )

        ref = refund.refund_reference or f"ZMY-REFUND-{refund.id}"
        motif = f"Remboursement Zemy {re.sub(r'[^A-Za-z0-9]', '', ref)[-8:]}"

        # Utiliser le numéro renseigné sur la demande ou celui du compte passager
        phone = refund.phone_number or getattr(refund.passenger, 'phone', '')
        operator = refund.operator or 'mtn'

        return cls.send_disbursement(
            amount=refund.amount,
            phone_number=phone,
            operator=operator,
            reference=ref,
            motif=motif
        )

    @classmethod
    def check_payout_status(cls, feexpay_reference: str) -> FeexPayPayoutResult:
        """
        Vérifie le statut d'une opération Payout / Refund auprès de FeexPay.
        Endpoint officiel : GET /api/payouts/status/public/{reference}
        """
        if not cls.is_automatic_enabled():
            return FeexPayPayoutResult(
                success=False,
                status='FAILED',
                error_code="PAYOUT_NOT_CONFIGURED"
            )

        base_status_url = getattr(settings, 'FEEXPAY_PAYOUT_STATUS_URL', cls.DEFAULT_STATUS_URL) or cls.DEFAULT_STATUS_URL
        if not base_status_url.endswith('/'):
            base_status_url += '/'
        check_url = f"{base_status_url}{feexpay_reference}"

        try:
            response = requests.get(
                check_url,
                headers=cls._get_headers(),
                timeout=15
            )
            raw = response.json() if response.status_code == 200 else {}
            tx_status = str(raw.get('status', '')).upper()

            if tx_status in ['SUCCESSFUL', 'SUCCESS', 'APPROVED', 'PAID', 'COMPLETED']:
                return FeexPayPayoutResult(
                    success=True,
                    reference=feexpay_reference,
                    status='SUCCESSFUL',
                    raw_response=raw
                )
            elif tx_status in ['FAILED', 'DECLINED', 'REJECTED', 'ERROR']:
                error_msg = raw.get('reason') or raw.get('message') or "Virement refusé par FeexPay"
                return FeexPayPayoutResult(
                    success=False,
                    reference=feexpay_reference,
                    status='FAILED',
                    error=error_msg,
                    error_code='FEEXPAY_DECLINED',
                    raw_response=raw
                )
            else:
                return FeexPayPayoutResult(
                    success=False,
                    reference=feexpay_reference,
                    status='PENDING',
                    error_code='PENDING',
                    raw_response=raw
                )
        except Exception as e:
            logger.error(f"[FEEXPAY-PAYOUT] check_status exception pour {feexpay_reference}: {e}")
            return FeexPayPayoutResult(
                success=False,
                reference=feexpay_reference,
                status='PROCESSING',
                error=str(e),
                error_code="CHECK_ERROR"
            )
