"""
========================================================

Fichier :
urls.py

Description :

Module de l'application Zemy.

Projet :
Zemy

========================================================
"""
"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.0/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import path, include, re_path
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView

from api.private_media import serve_private_media, serve_public_media

urlpatterns = [
    path('admin/', admin.site.urls),
    # Pièces justificatives : URL signées et temporaires uniquement (voir api/private_media.py)
    path('api/private-media/<str:token>/', serve_private_media, name='private-media'),
    path('api/', include('api.urls')),
    # Documentation réservée aux administrateurs (SPECTACULAR_SETTINGS['SERVE_PERMISSIONS'])
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
    path('api/redoc/', SpectacularRedocView.as_view(url_name='schema'), name='redoc'),
    # Fichiers publics (avatars, logos...). Les dossiers de pièces justificatives sont refusés.
    re_path(r'^media/(?P<path>.*)$', serve_public_media),
]