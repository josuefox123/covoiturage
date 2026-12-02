"""
========================================================

Fichier :
fcm.py

Description :

Module de l'application Zemy.

Projet :
Zemy

========================================================
"""
"""
Utilitaire Firebase Cloud Messaging (FCM).
Utilise firebase_admin (déjà initialisé dans views.py).
"""
import os
import logging
import threading
import requests
from django.conf import settings
import firebase_admin
from firebase_admin import credentials, messaging
# Import direct pour éviter TypeError lors du catch (messaging.UnregisteredError
# est un attribut dynamique et n'hérite pas de BaseException quand mocké)
from firebase_admin.messaging import UnregisteredError as FCMUnregisteredError

logger = logging.getLogger(__name__)


def _ensure_firebase_initialized():
    """Garantit l'initialisation de Firebase Admin à partir de la clé de compte de service."""
    try:
        if not firebase_admin._apps:
            cred_path = os.path.join(settings.BASE_DIR, 'firebase-adminsdk.json')
            if os.path.exists(cred_path):
                cred = credentials.Certificate(cred_path)
                firebase_admin.initialize_app(cred)
                logger.info("Firebase Admin initialisé avec succès dans fcm.py")
    except Exception as e:
        logger.error(f"Erreur initialisation Firebase Admin: {e}")


def send_fcm_notification(token: str, title: str, body: str, data: dict | None = None) -> bool:
    """
    Envoie une notification Push (Expo Push API ou FCM direct) à un seul device.

    Args:
        token: FCM device token ou Expo Push Token (ExponentPushToken[...])
        title: Titre de la notification
        body: Corps de la notification
        data: Données supplémentaires (dict string→string)

    Returns:
        True si succès, False sinon
    """
    if not token:
        return False

    str_data = {str(k): str(v) for k, v in (data or {}).items()}

    # Si le token est un token Expo Push (ex: ExponentPushToken[...])
    if token.startswith('ExponentPushToken') or token.startswith('ExpoPushToken'):
        try:
            payload = {
                'to': token,
                'title': title,
                'body': body,
                'data': str_data,
                'sound': 'default',
                'badge': 1,
                'priority': 'high',
                'channelId': 'default',
                '_displayInForeground': True,
            }
            res = requests.post(
                'https://exp.host/--/api/v2/push/send',
                json=payload,
                headers={
                    'Accept': 'application/json',
                    'Accept-Encoding': 'gzip, deflate',
                    'Content-Type': 'application/json',
                },
                timeout=5
            )
            if res.status_code == 200:
                logger.info(f"Expo Push envoyé avec succès: {res.text}")
                return True
            else:
                logger.error(f"Erreur Expo Push HTTP {res.status_code}: {res.text}")
                return False
        except Exception as e:
            logger.error(f"Exception lors de l'envoi Expo Push: {e}")
            return False

    # Sinon, utiliser Firebase Cloud Messaging (FCM) direct pour les tokens natifs
    try:
        _ensure_firebase_initialized()
        message = messaging.Message(
            notification=messaging.Notification(
                title=title,
                body=body,
            ),
            data=str_data,
            token=token,
            android=messaging.AndroidConfig(
                priority='high',
                notification=messaging.AndroidNotification(
                    sound='default',
                    channel_id='default',
                    priority='max',
                    visibility='public',
                ),
            ),
            apns=messaging.APNSConfig(
                payload=messaging.APNSPayload(
                    aps=messaging.Aps(
                        sound='default',
                        badge=1,
                    ),
                ),
            ),
        )
        response = messaging.send(message)
        logger.info(f"FCM envoyé avec succès: {response}")
        return True
    except FCMUnregisteredError:
        logger.warning(f"FCM token invalide/expiré: {token[:20]}...")
        return False
    except Exception as e:
        logger.error(f"Erreur FCM: {e}")
        return False


def send_fcm_to_user(user, title: str, body: str, data: dict | None = None) -> bool:
    """
    Envoie une notification FCM / Expo Push à un utilisateur spécifique.

    Args:
        user: Instance User Django
        title: Titre de la notification
        body: Corps de la notification
        data: Données supplémentaires
    """
    token = getattr(user, 'fcm_token', None)
    if not token:
        logger.debug(f"Pas de token de notification pour l'utilisateur {user.id}")
        return False
    return send_fcm_notification(token, title, body, data)


def send_fcm_to_all_users(title: str, body: str, data: dict | None = None, exclude_ids: list | None = None):
    """
    Envoie une notification Push à tous les utilisateurs actifs qui ont un token.

    Args:
        title: Titre de la notification
        body: Corps de la notification
        data: Données supplémentaires
        exclude_ids: Liste d'IDs d'utilisateurs à exclure
    """
    from .models import User

    queryset = User.objects.filter(
        is_active=True,
        fcm_token__isnull=False,
    ).exclude(fcm_token='')

    if exclude_ids:
        queryset = queryset.exclude(id__in=exclude_ids)

    tokens = list(queryset.values_list('fcm_token', flat=True))
    if not tokens:
        logger.info("Aucun token de notification disponible pour le broadcast.")
        return

    str_data = {str(k): str(v) for k, v in (data or {}).items()}
    expo_tokens = [t for t in tokens if t.startswith('ExponentPushToken') or t.startswith('ExpoPushToken')]
    native_tokens = [t for t in tokens if not (t.startswith('ExponentPushToken') or t.startswith('ExpoPushToken'))]

    # Traitement des tokens Expo Push (pour Expo Go et Dev Builds)
    if expo_tokens:
        try:
            payloads = [
                {
                    'to': t,
                    'title': title,
                    'body': body,
                    'data': str_data,
                    'sound': 'default',
                    'badge': 1,
                    'priority': 'high',
                    'channelId': 'default',
                    '_displayInForeground': True,
                }
                for t in expo_tokens
            ]
            for i in range(0, len(payloads), 100):
                batch = payloads[i:i + 100]
                requests.post(
                    'https://exp.host/--/api/v2/push/send',
                    json=batch,
                    headers={
                        'Accept': 'application/json',
                        'Content-Type': 'application/json',
                    },
                    timeout=10
                )
            logger.info(f"Broadcast Expo Push envoyé à {len(expo_tokens)} utilisateurs.")
        except Exception as e:
            logger.error(f"Erreur broadcast Expo Push: {e}")

    # Traitement des tokens Native FCM
    if native_tokens:
        BATCH_SIZE = 500
        for i in range(0, len(native_tokens), BATCH_SIZE):
            batch = native_tokens[i:i + BATCH_SIZE]
            try:
                multicast_message = messaging.MulticastMessage(
                    notification=messaging.Notification(title=title, body=body),
                    data=str_data,
                    tokens=batch,
                    android=messaging.AndroidConfig(
                        priority='high',
                        notification=messaging.AndroidNotification(sound='default'),
                    ),
                    apns=messaging.APNSConfig(
                        payload=messaging.APNSPayload(
                            aps=messaging.Aps(sound='default', badge=1),
                        ),
                    ),
                )
                response = messaging.send_each_for_multicast(multicast_message)
                logger.info(
                    f"FCM broadcast lot {i // BATCH_SIZE + 1}: "
                    f"{response.success_count} succès, {response.failure_count} échecs"
                )
            except Exception as e:
                logger.error(f"Erreur FCM broadcast lot {i}: {e}")


def strip_emojis(text: str) -> str:
    """
    Supprime tous les emojis, stickers et caractères graphiques spéciaux (catégories Unicode 'So', 'Cn', 'Cs')
    pour garantir des emails propres sans caractères non supportés ou visuels inadaptés.
    """
    if not text:
        return ""
    import unicodedata
    import re
    cleaned = "".join(c for c in text if unicodedata.category(c) not in ('So', 'Cn', 'Cs'))
    return re.sub(r'\s+', ' ', cleaned).strip()


def create_and_send_notification(user, title: str, message: str, data: dict | None = None):
    """
    Enregistre une notification en base de données (source de vérité).
    Une fois la transaction DB validée (commit), elle est diffusée via WebSocket, FCM et Email.
    """
    notif_id = None
    notif_obj = None
    # Jamais de séparateur technique « ||| » (lieu|||précision) dans un texte lu
    from .textes.lieux import sans_separateur
    title = sans_separateur(title)
    message = sans_separateur(message)
    try:
        from .models import Notification
        notif_type = None
        if data and isinstance(data, dict):
            notif_type = data.get('type') or data.get('screen')

        notif_obj = Notification.objects.create(
            user=user,
            title=title,
            message=message,
            is_read=False,
            type=notif_type,
            data=data
        )
        notif_id = notif_obj.id
    except Exception as e:
        logger.error(f"Erreur création Notification en BD: {e}")
        return None

    def _dispatch_after_commit():
        # Diffuser en temps réel via WebSocket au groupe user_<user_id> (Async daemon thread)
        def _send_ws_async():
            try:
                from channels.layers import get_channel_layer
                from asgiref.sync import async_to_sync
                channel_layer = get_channel_layer()
                if channel_layer:
                    async_to_sync(channel_layer.group_send)(
                        f"user_{user.id}",
                        {
                            "type": "send_realtime_notification",
                            "notification": {
                                "id": notif_id,
                                "title": title,
                                "message": message,
                                "data": data or {'screen': 'notifications'}
                            }
                        }
                    )
            except Exception as e:
                logger.debug(f"WS notification send error: {e}")

        threading.Thread(target=_send_ws_async, daemon=True).start()

        # 1. Envoi du Push Notification FCM (Async)
        def _send_push_async():
            try:
                send_fcm_to_user(
                    user=user,
                    title=title,
                    body=message,
                    data=data or {'screen': 'notifications'}
                )
            except Exception as e:
                logger.error(f"Erreur envoi notification FCM async: {e}")

        threading.Thread(target=_send_push_async, daemon=True).start()

        # 2. Envoi de l'Email personnalisé sans emojis/stickers (Async)
        if getattr(user, 'email', None):
            def _send_email_async():
                envoyer_email_notification(user, title, message)

            threading.Thread(target=_send_email_async, daemon=True).start()

    from django.db import transaction
    transaction.on_commit(_dispatch_after_commit)
    return notif_obj


# ------------------------------------------------------------------ #
#  Emails de notification                                              #
# ------------------------------------------------------------------ #
# Quand le serveur d'envoi refuse l'identifiant ou coupe la connexion, tous les emails
# suivants échoueraient de la même façon : on suspend les envois 30 minutes et on ne
# signale le problème qu'une fois (sans adresse de destinataire dans l'alerte), au lieu
# d'une alerte Slack par email.
SUSPENSION_EMAILS = 30 * 60
CLE_EMAILS_SUSPENDUS = 'emails-notification-suspendus'


def _panne_serveur_email(erreur) -> str | None:
    """Motif si l'erreur vient du serveur d'envoi lui-même (et non d'une adresse)."""
    import smtplib
    texte = str(erreur).lower()
    if isinstance(erreur, smtplib.SMTPAuthenticationError) or '535' in texte or 'authentication failed' in texte:
        return "le serveur d'envoi refuse l'identifiant ou le mot de passe (EMAIL_HOST_USER / EMAIL_HOST_PASSWORD à vérifier sur le serveur)"
    coupure = isinstance(erreur, (smtplib.SMTPServerDisconnected, smtplib.SMTPConnectError, ConnectionError, TimeoutError))
    if coupure or 'connection unexpectedly closed' in texte or 'timed out' in texte:
        return "le serveur d'envoi coupe la connexion ou ne répond pas (EMAIL_HOST / EMAIL_PORT / identifiants à vérifier)"
    return None


def envoyer_email_notification(user, title, message):
    """Email de notification (sans emojis). Suspendu 30 min après une panne du serveur d'envoi."""
    import re
    from django.core.cache import cache
    from django.core.mail import send_mail

    if cache.get(CLE_EMAILS_SUSPENDUS):
        return  # panne déjà signalée : on n'insiste pas

    try:
        # Validation basique du format email avant tentative d'envoi
        if not re.match(r'^[^@\s]+@[^@\s]+\.[^@\s]+$', user.email or ''):
            logger.warning("Adresse email invalide (format), envoi ignoré.")
            return

        clean_title = strip_emojis(title) or "Notification Zemy"
        clean_message = strip_emojis(message)
        email_body = (
            f"Bonjour {user.full_name or 'Utilisateur'},\n\n"
            f"{clean_message}\n\n"
            f"Cordialement,\n"
            f"L'équipe Zemy"
        )
        send_mail(
            subject=clean_title,
            message=email_body,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=False,  # On veut capturer les vraies erreurs
        )
        logger.info("Email de notification envoyé.")
    except Exception as e:
        motif = _panne_serveur_email(e)
        if motif:
            if cache.add(CLE_EMAILS_SUSPENDUS, motif, SUSPENSION_EMAILS):
                logger.error(f"Emails de notification suspendus 30 min : {motif}. Détail : {e}")
            return
        error_str = str(e)
        # Erreur permanente : boîte inexistante (550) — pas une erreur critique
        if '550' in error_str or 'does not exist' in error_str.lower():
            logger.warning(f"Envoi email impossible — adresse inexistante ou rejetée. Détail : {e}")
        else:
            logger.error(f"Erreur envoi email de notification : {e}")
