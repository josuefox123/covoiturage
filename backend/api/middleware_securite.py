"""
Zemy — Pages d'erreur sans détails techniques en production.

Quand DEBUG est actif, Django répond aux erreurs 404 / 500 avec sa page de
diagnostic : liste de toutes les routes de l'API, trace de l'erreur, variables
locales, requêtes SQL… Si le serveur de production tourne par erreur avec
DJANGO_DEBUG=True, ces informations sont visibles par n'importe qui.

Ce middleware remplace ces pages par une réponse JSON courte pour toute
requête arrivée par le reverse proxy (en-tête X-Forwarded-For ou X-Real-IP,
c'est-à-dire la production derrière Nginx). En local (runserver sans proxy),
les pages de diagnostic restent disponibles pour le développement.
Sans effet quand DEBUG est désactivé (Django n'affiche alors aucun détail).
"""
from django.conf import settings
from django.http import JsonResponse

MESSAGES = {
    404: 'Ressource introuvable.',
    500: 'Erreur interne du serveur.',
}


class MasquerPagesDebugMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if not settings.DEBUG:
            return response
        derriere_proxy = 'HTTP_X_FORWARDED_FOR' in request.META or 'HTTP_X_REAL_IP' in request.META
        if not derriere_proxy:
            return response
        type_contenu = response.get('Content-Type', '')
        if response.status_code >= 400 and type_contenu.startswith('text/html') and response.status_code in (400, 403, 404, 405, 500):
            code = response.status_code
            return JsonResponse({'detail': MESSAGES.get(code, 'Requête refusée.')}, status=code)
        return response
