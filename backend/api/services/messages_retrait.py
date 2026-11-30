"""
Zemy — Messages clairs pour un retrait (ou remboursement) Mobile Money échoué.

Le motif technique renvoyé par FeexPay (« IP_NOT_ALLOWED: Your IP address … »,
« 400: Validation failed »…) reste enregistré pour l'équipe (dashboard), mais
le conducteur ne voit qu'une phrase simple qui lui dit quoi faire.
"""
import re

INDISPONIBLE = (
    "Le service de retrait est momentanément indisponible. "
    "Réessayez dans quelques minutes : votre argent reste sur votre solde."
)
NUMERO = (
    "Le retrait n'a pas été accepté : vérifiez votre numéro Mobile Money "
    "(10 chiffres commençant par 01) et l'opérateur choisi, puis réessayez."
)
COMPTE_INTROUVABLE = (
    "Ce numéro n'a pas de compte Mobile Money actif chez l'opérateur choisi. "
    "Vérifiez le numéro et l'opérateur, puis réessayez."
)
MONTANT = "Le montant demandé n'est pas valide : le minimum est de 50 FCFA."
PAR_DEFAUT = (
    "Le retrait n'a pas pu être effectué. Votre argent reste sur votre solde : "
    "réessayez plus tard ou contactez le support Zemy."
)


def message_echec_retrait(code: str | None, raison: str | None) -> str:
    """Phrase claire pour l'utilisateur, à partir du code et du motif techniques."""
    code = str(code or '').upper()
    texte = f"{code} {raison or ''}".lower()

    if code == 'INVALID_AMOUNT' or 'amount' in texte or 'montant' in texte:
        return MONTANT
    if code == 'INVALID_PHONE' or re.search(r'phone|numéro|numero|msisdn', texte):
        return NUMERO
    if re.search(r'not found|introuvable|no account|inexistant|not registered|subscriber', texte):
        return COMPTE_INTROUVABLE
    if code in ('IP_NOT_ALLOWED', 'PAYOUT_NOT_CONFIGURED', 'TIMEOUT', 'NETWORK_ERROR', 'UNEXPECTED_ERROR', 'INTERNAL_ERROR') \
            or code in ('401', '403', '429') or code.startswith('5') \
            or re.search(r'ip address|not allowed|unauthori|forbidden|balance|solde|insufficient|timeout', texte):
        return INDISPONIBLE
    if code == '400' or 'validation' in texte:
        return NUMERO
    return PAR_DEFAUT
