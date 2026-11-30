"""
Zemy — Pagination par défaut de l'API.

20 éléments par page, comme avant. Le client peut demander une autre taille avec
?page_size= : jusqu'à 100 pour l'application, jusqu'à 500 pour un administrateur
(le dashboard charge ainsi des tableaux complets en peu de requêtes, pour les
filtres, la sélection et les exports).
"""
from rest_framework.pagination import PageNumberPagination


class ZemyPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 100
    max_page_size_staff = 500

    def get_page_size(self, request):
        raw = request.query_params.get(self.page_size_query_param)
        if not raw:
            return self.page_size
        try:
            size = int(raw)
        except (TypeError, ValueError):
            return self.page_size
        if size <= 0:
            return self.page_size
        user = getattr(request, 'user', None)
        limit = self.max_page_size_staff if getattr(user, 'is_staff', False) else self.max_page_size
        return min(size, limit)
