"""
==============================================================
Fichier : suivi_retraits.py

Description :
Le statut d'un retrait conducteur doit toujours refléter ce que FeexPay a
réellement fait. Jamais « en cours » ou « échoué » pour un argent déjà versé.

FeexPay répond souvent PENDING (l'opérateur n'a pas encore confirmé) et sa
documentation impose de redemander le statut final. Quand la réponse s'est
perdue (délai dépassé, coupure, réponse inattendue), on retrouve le virement
dans l'historique FeexPay grâce à son motif unique (« Retrait Zemy XXXXXXXX »).

Retraits à vérifier :
- « en cours » (avec ou sans référence FeexPay) ;
- « échoué » sans refus confirmé par FeexPay (échec douteux) : tant qu'il n'est
  pas vérifié, son montant reste bloqué dans le solde (pas de second retrait)
  et le conducteur le voit « en cours ».

Résultat de la vérification :
- FeexPay dit SUCCESSFUL  → « payé » (même s'il était marqué échoué) ;
- FeexPay dit FAILED      → « échoué » confirmé, le montant redevient disponible ;
- FeexPay dit PENDING     → « en cours » (le montant reste bloqué) ;
- aucune trace chez FeexPay après un délai → l'argent n'est jamais parti :
  « échoué » confirmé (NON_TRANSMIS).
==============================================================
"""
import logging
import re
import threading
import time
import unicodedata
from datetime import timedelta

from django.core.cache import cache
from django.db import connection, transaction
from django.db.models import Q
from django.utils import timezone

from ..fcm import create_and_send_notification
from ..models.paiement import DriverPayout
from .feexpay_payout_service import FeexPayPayoutService, normalize_phone_number

logger = logging.getLogger(__name__)

INTERVALLE_MIN_VERIFICATION = 20   # secondes entre deux vérifications d'un même retrait
SUIVI_PAUSE = 15                    # secondes entre deux vérifications après le virement
SUIVI_ESSAIS = 16                   # environ 4 minutes de suivi
FENETRE_ECHECS_DOUTEUX = 30         # jours : au-delà, l'historique FeexPay n'est plus consulté
DELAI_ABSENCE = timedelta(minutes=60)  # sans trace chez FeexPay après ce délai : jamais parti

# Codes d'échec sûrs : l'argent n'est pas parti (refus FeexPay, rejet admin, vérifié absent…)
CODES_ECHEC_CONFIRME = {
    'FEEXPAY_DECLINED', 'NON_TRANSMIS', 'ADMIN_REJECTED', 'INVALID_AMOUNT', 'INVALID_PHONE',
    'PAYOUT_NOT_CONFIGURED', 'IP_NOT_ALLOWED',
}

STATUTS_REUSSIS = {'SUCCESSFUL', 'SUCCESS', 'APPROVED', 'PAID', 'COMPLETED'}
STATUTS_ECHOUES = {'FAILED', 'DECLINED', 'REJECTED', 'ERROR', 'CANCELLED'}


# ------------------------------------------------------------------ #
#  Quels retraits sont douteux                                         #
# ------------------------------------------------------------------ #
def filtre_echecs_douteux():
    """Retraits automatiques « échoués » sans refus confirmé (récents)."""
    depuis = timezone.now() - timedelta(days=FENETRE_ECHECS_DOUTEUX)
    return (
        Q(status='failed', payment_mode='automatic', requested_at__gte=depuis)
        & ~Q(failure_code__in=CODES_ECHEC_CONFIRME)
        & ~Q(failure_code__regex=r'^4[0-9][0-9]$')  # refus HTTP 4xx de FeexPay : rien n'est parti
    )


def est_echec_douteux(payout) -> bool:
    if payout.status != 'failed' or payout.payment_mode != 'automatic':
        return False
    code = str(payout.failure_code or '')
    if code in CODES_ECHEC_CONFIRME or re.fullmatch(r'4\d\d', code):
        return False
    return payout.requested_at and payout.requested_at >= timezone.now() - timedelta(days=FENETRE_ECHECS_DOUTEUX)


def statut_pour_le_conducteur(payout) -> str:
    """Un échec douteux est montré « en cours » : il est en vérification."""
    return 'processing' if est_echec_douteux(payout) else payout.status


def retraits_a_verifier(qs):
    return qs.filter(Q(status='processing', payment_mode='automatic') | filtre_echecs_douteux())


# ------------------------------------------------------------------ #
#  Recherche dans l'historique FeexPay                                 #
# ------------------------------------------------------------------ #
def _texte(s) -> str:
    s = unicodedata.normalize('NFKD', str(s or '')).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]', '', s.lower())


def _date(op):
    from django.utils.dateparse import parse_datetime
    try:
        return parse_datetime(str(op.get('date') or ''))
    except Exception:
        return None


def trouver_dans_historique(payout):
    """
    Cherche le virement dans l'historique FeexPay.
    Renvoie (operation, consulte) : l'opération trouvée (ou None) et si FeexPay a répondu.
    """
    debut = (payout.requested_at or timezone.now()) - timedelta(days=1)
    fin = (payout.requested_at or timezone.now()) + timedelta(days=1)
    operations = FeexPayPayoutService.historique_virements(debut.date(), fin.date())
    if operations is None:
        return None, False

    payouts = [op for op in operations if 'PAYOUT' in str(op.get('type') or 'PAYOUT').upper()]

    # 1. Par le motif unique du retrait
    motif = _texte(FeexPayPayoutService.motif_retrait(payout))
    for op in payouts:
        if _texte(op.get('description')) == motif:
            return op, True

    # 2. Anciens motifs : même montant, même numéro, à quelques minutes près (un seul candidat)
    numero = normalize_phone_number(payout.phone_number or '')[-8:]
    candidats = []
    for op in payouts:
        try:
            meme_montant = int(float(op.get('amount') or 0)) == int(payout.amount)
        except (TypeError, ValueError):
            meme_montant = False
        meme_numero = numero and re.sub(r'\D', '', str(op.get('phone_number') or ''))[-8:] == numero
        d = _date(op)
        proche = d is not None and payout.requested_at and abs((d - payout.requested_at).total_seconds()) <= 15 * 60
        if meme_montant and meme_numero and proche:
            candidats.append(op)
    if len(candidats) == 1:
        return candidats[0], True
    return None, True


# ------------------------------------------------------------------ #
#  Vérification d'un retrait                                           #
# ------------------------------------------------------------------ #
def _resultat_feexpay(payout):
    """
    Demande à FeexPay ce qu'est devenu le retrait.
    Renvoie (statut, reference, motif) avec statut parmi SUCCESSFUL, FAILED, PENDING,
    ABSENT (aucune trace) ou None (FeexPay injoignable).
    """
    if payout.feexpay_reference and not str(payout.feexpay_reference).startswith('FXP-'):
        r = FeexPayPayoutService.check_payout_status(payout.feexpay_reference)
        if r.status == 'SUCCESSFUL':
            return 'SUCCESSFUL', payout.feexpay_reference, None
        if r.status == 'FAILED' and r.error_code == 'FEEXPAY_DECLINED':
            return 'FAILED', payout.feexpay_reference, r.error
        if r.status == 'PENDING':
            return 'PENDING', payout.feexpay_reference, None
        # Consultation impossible : on tente l'historique

    op, consulte = trouver_dans_historique(payout)
    if not consulte:
        return None, None, None
    if op is None:
        return 'ABSENT', None, None
    statut = str(op.get('status') or '').upper()
    reference = op.get('reference') or None
    if statut in STATUTS_REUSSIS:
        return 'SUCCESSFUL', reference, None
    if statut in STATUTS_ECHOUES:
        return 'FAILED', reference, op.get('reason') or 'Virement refusé par FeexPay'
    return 'PENDING', reference, None


def _notifier(payout, reussi: bool):
    montant = f"{payout.amount:,}".replace(',', ' ')
    if reussi:
        titre, message, type_ = (
            "Retrait effectué ✅",
            f"Votre retrait de {montant} FCFA a été effectué avec succès sur le {payout.phone_number}.",
            'payout_completed',
        )
    else:
        titre, message, type_ = (
            "Retrait échoué ❌",
            f"Votre retrait de {montant} FCFA n'a pas pu être effectué. Le montant reste disponible sur votre solde.",
            'payout_failed',
        )
    transaction.on_commit(lambda: create_and_send_notification(
        user=payout.driver, title=titre, message=message,
        data={'type': type_, 'payout_id': str(payout.id)},
    ))


def actualiser_retrait(payout_id):
    """Vérifie un retrait « en cours » ou « échoué douteux » auprès de FeexPay.
    Renvoie le statut en base après vérification (ou None si rien à vérifier)."""
    payout = DriverPayout.objects.filter(id=payout_id).first()
    if payout is None:
        return None
    if not ((payout.status == 'processing' and payout.payment_mode == 'automatic') or est_echec_douteux(payout)):
        return None

    statut, reference, motif = _resultat_feexpay(payout)
    if statut is None:
        return payout.status  # FeexPay injoignable : on réessaiera

    with transaction.atomic():
        payout = DriverPayout.objects.select_for_update().get(pk=payout.pk)
        douteux = est_echec_douteux(payout)
        if not (payout.status == 'processing' or douteux):
            return payout.status
        ancien = payout.status

        if statut == 'SUCCESSFUL':
            payout.status = 'paid'
            payout.paid_at = payout.paid_at or timezone.now()
            payout.failed_at = None
            payout.failure_code = None
            payout.failure_reason = None
            if reference:
                payout.feexpay_reference = reference
            if ancien == 'failed':
                payout.admin_note = ((payout.admin_note or '') + "\nMarqué échoué à tort : FeexPay confirme le virement.").strip()
            payout.save()
            _notifier(payout, reussi=True)
            logger.info(f"[PAYOUT] {payout.payout_reference} : {ancien} → paid (confirmé par FeexPay)")

        elif statut == 'FAILED':
            payout.status = 'failed'
            payout.failure_code = 'FEEXPAY_DECLINED'
            payout.failure_reason = motif
            payout.failed_at = payout.failed_at or timezone.now()
            if reference:
                payout.feexpay_reference = reference
            payout.save()
            if ancien == 'processing':
                _notifier(payout, reussi=False)
            logger.info(f"[PAYOUT] {payout.payout_reference} : échec confirmé par FeexPay ({motif})")

        elif statut == 'PENDING':
            # Encore en traitement chez l'opérateur : le montant reste bloqué
            if ancien == 'failed':
                payout.status = 'processing'
                payout.failed_at = None
            if reference and not payout.feexpay_reference:
                payout.feexpay_reference = reference
            payout.save()

        elif statut == 'ABSENT':
            reference_reelle = payout.feexpay_reference and not str(payout.feexpay_reference).startswith('FXP-')
            # Une référence FeexPay prouve que le virement a été accepté : jamais « absent »
            if not reference_reelle and timezone.now() - (payout.requested_at or timezone.now()) >= DELAI_ABSENCE:
                # Aucune trace chez FeexPay : l'argent n'est jamais parti
                payout.status = 'failed'
                payout.failure_code = 'NON_TRANSMIS'
                payout.failure_reason = (
                    (payout.failure_reason or '') + " — vérifié : aucun virement correspondant chez FeexPay."
                ).strip(' —')[:1000]
                payout.failed_at = payout.failed_at or timezone.now()
                payout.save()
                if ancien == 'processing':
                    _notifier(payout, reussi=False)
                logger.info(f"[PAYOUT] {payout.payout_reference} : aucune trace chez FeexPay, échec confirmé")

        return payout.status


def verifier_retraits_du_conducteur(driver, forcer=False):
    """Vérifie les retraits à vérifier d'un conducteur (au plus une fois / 20 s / retrait)."""
    ids = list(retraits_a_verifier(DriverPayout.objects.filter(driver=driver)).values_list('id', flat=True)[:10])
    for payout_id in ids:
        cle = f'retrait-verifie-{payout_id}'
        if forcer:
            cache.set(cle, 1, INTERVALLE_MIN_VERIFICATION)
        elif not cache.add(cle, 1, INTERVALLE_MIN_VERIFICATION):
            continue  # vérifié il y a moins de 20 s
        try:
            actualiser_retrait(payout_id)
        except Exception as e:
            logger.error(f"[PAYOUT] Vérification du retrait {payout_id} impossible : {e}")


def suivre_jusqu_au_resultat(payout_id, pause=SUIVI_PAUSE, essais=SUIVI_ESSAIS):
    """Après un virement sans résultat final, redemande le statut quelques minutes."""
    for _ in range(essais):
        if not DriverPayout.objects.filter(id=payout_id, status='processing').exists():
            return
        time.sleep(pause)
        try:
            if actualiser_retrait(payout_id) != 'processing':
                return
        except Exception as e:
            logger.error(f"[PAYOUT] Suivi du retrait {payout_id} : {e}")


def en_arriere_plan(fonction, *args, attendre=0):
    """Exécute une fonction dans un fil séparé (connexion à la base fermée à la fin) et
    l'attend au plus « attendre » secondes. Dans une transaction déjà ouverte (tests),
    l'exécute directement : un autre fil ne verrait pas les données."""
    if connection.in_atomic_block:
        fonction(*args)
        return

    termine = threading.Event()

    def travail():
        try:
            fonction(*args)
        except Exception as e:
            logger.error(f"[PAYOUT] Tâche de suivi en échec : {e}")
        finally:
            termine.set()
            connection.close()

    threading.Thread(target=travail, daemon=True, name='suivi-retraits').start()
    if attendre:
        termine.wait(attendre)
