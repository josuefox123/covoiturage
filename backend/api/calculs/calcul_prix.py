def arrondir_prix_50(price: float) -> int:
    """Arrondit un prix au multiple de 50 XOF le plus proche."""
    return int(round(price / 50.0) * 50)

def arrondir_prix_100(price: float) -> int:
    """Arrondit un prix au multiple de 100 XOF le plus proche."""
    return int(round(price / 100.0) * 100)

def pas_arrondi(prix: float) -> int:
    """Pas d'arrondi adapté au montant : 25 F sous 1 000 F, 50 F sous 5 000 F, 100 F au-delà.
    (Arrondir un trajet de ville à 100 F donnait 100 F partout et une fourchette vide.)"""
    if prix < 1000:
        return 25
    if prix < 5000:
        return 50
    return 100


def calculer_prix_suggeres(distance_km: float, price_per_km: float, margin_percent: float) -> dict:
    """
    Prix conseillé, minimum et maximum d'une place, à partir de la distance et des
    réglages du dashboard (prix par km, marge autorisée en %). Le minimum et le maximum
    encadrent toujours le prix conseillé quand la marge est positive.
    """
    distance_km = max(0.0, float(distance_km or 0))
    price_per_km = max(0.0, float(price_per_km or 0))
    marge = min(max(float(margin_percent or 0), 0.0), 90.0)

    brut = distance_km * price_per_km
    pas = pas_arrondi(brut)
    arrondi = lambda v: int(max(pas, round(v / pas) * pas))

    conseille = arrondi(brut)
    if marge > 0:
        minimum = arrondi(conseille * (1 - marge / 100.0))
        maximum = arrondi(conseille * (1 + marge / 100.0))
        if minimum >= conseille:
            minimum = max(pas, conseille - pas) if conseille > pas else conseille
        if maximum <= conseille:
            maximum = conseille + pas
    else:
        minimum = maximum = conseille

    return {
        'suggested_price': conseille,
        'min_price': minimum,
        'max_price': maximum,
        'distance_km': round(distance_km, 1),
        'price_per_km': price_per_km,
        'margin_percent': marge,
        'pas': pas,
    }
