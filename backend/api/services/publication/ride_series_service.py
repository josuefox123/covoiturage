import logging
from datetime import datetime, date, time
from typing import List, Optional
from django.db import transaction

from ...models.trajet import Ride, RideSeries
from ...models.utilisateur import Vehicle
from ...repositories.ride_series_repository import RideSeriesRepository
from ...repositories.ride_repository import RideRepository
from ...domain.trajets.regles_publication import ReglesPublicationDomain
from ...domain.trajets.validation_trajet import TrajetDomainValidation
from ...trajets.views.helpers import validate_driver_and_vehicle
from .ride_publication_service import RidePublicationService
from api.textes.lieux import lieu_lisible

logger = logging.getLogger(__name__)

class RideSeriesService:
    """Service d'orchestration pour la création et le déploiement des trajets récurrents."""

    @staticmethod
    def create_recurrent_rides(
        driver,
        start_date: date,
        end_date: date,
        repeat_type: str,
        week_days: List[int],
        departure_time: str,
        departure_location: str,
        arrival_location: str,
        driver_payout: int,
        zemy_commission: int,
        price_per_seat: int,
        total_seats: int,
        vehicle_id: Optional[str],
        accepts_parcels: bool,
        max_parcels: int,
        max_weight_per_parcel: float,
        max_dimensions: str,
        price_per_parcel: int,
        allowed_parcel_types: List[str],
        music: bool,
        smoking: bool,
        chatty: bool,
        air_conditioner: bool,
        pets_allowed: bool,
        luggage_allowed: bool,
        stops_allowed: bool,
        description: str,
        distance_km: Optional[float],
        duration_min: Optional[int],
        dep_lat: Optional[float] = None,
        dep_lon: Optional[float] = None,
        arr_lat: Optional[float] = None,
        arr_lon: Optional[float] = None,
        stopovers: Optional[List[dict]] = None
    ) -> dict:
        """
        Valide les récurrences et procède à la création de la série (RideSeries)
        ainsi que de chaque trajet individuel programmé (Ride).
        Retourne un bilan détaillé des trajets créés et de ceux en conflit/erreur.
        """
        MONTHS_FR = ["", "Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"]
        DAYS_FR = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"]

        def format_french_date(d: date) -> str:
            day_name = DAYS_FR[d.weekday()]
            month_name = MONTHS_FR[d.month]
            return f"{day_name} {d.day} {month_name} {d.year}"

        # 1. Validation métier de la récurrence dans le Domain
        error_msg = ReglesPublicationDomain.valider_parametres_recurrence(
            start_date, end_date, repeat_type, week_days
        )
        if error_msg:
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"error": error_msg})

        # 2. Parsing de l'heure
        departure_time_val = departure_time
        if isinstance(departure_time_val, str):
            parsed_time = None
            for fmt in ("%H:%M:%S", "%H:%M"):
                try:
                    parsed_time = datetime.strptime(departure_time_val.strip(), fmt).time()
                    break
                except ValueError:
                    continue
            if parsed_time is None:
                from rest_framework.exceptions import ValidationError
                raise ValidationError({"error": "Format d'heure de départ invalide (attendu HH:MM ou HH:MM:SS)."})
            departure_time_val = parsed_time

        # 3. Calcul des dates cibles via le Domain
        target_dates = ReglesPublicationDomain.determiner_jours_recurrence(
            start_date, end_date, repeat_type, week_days
        )

        if not target_dates:
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"error": "Aucune date ne correspond aux critères de récurrence sélectionnés."})

        # 4. Étapes dans l'ordre de la route, puis itinéraire Google une seule fois pour toute la série
        if stopovers and len(stopovers) > 1 and dep_lat is not None and arr_lat is not None:
            from .ordre_etapes import ordonner_etapes
            stopovers = ordonner_etapes(stopovers, (dep_lat, dep_lon), (arr_lat, arr_lon))
        precalculated_route = None
        if target_dates:
            from ...cartographie.routes import RoutesOrchestrator
            try:
                precalculated_route = RoutesOrchestrator.get_route(
                    origin_lat=dep_lat or 0.0,
                    origin_lon=dep_lon or 0.0,
                    dest_lat=arr_lat or 0.0,
                    dest_lon=arr_lon or 0.0,
                    stopovers=stopovers,
                    origin_place_id='',
                    dest_place_id='',
                    default_duration_min=duration_min or 120
                )
            except Exception as e:
                logger.warning(f"Erreur pré-calcul itinéraire récurrence : {e}")

        # 5. Verrouiller le conducteur pour sérialiser les publications
        from ...models.utilisateur import User as UserModel
        with transaction.atomic():
            UserModel.objects.select_for_update().get(id=driver.id)

        vehicle_obj = None
        if vehicle_id:
            vehicle_obj = Vehicle.objects.filter(id=vehicle_id).first()
        if not vehicle_obj:
            vehicle_obj = Vehicle.objects.filter(owner=driver).first()

        # Validation permis de conduire pour voiture
        if vehicle_obj and getattr(vehicle_obj, 'vehicle_type', None) == 'voiture':
            if not vehicle_obj.driver_license_number or not vehicle_obj.license_expiration:
                from rest_framework.exceptions import ValidationError
                raise ValidationError({"error": "Les informations du permis de conduire sont obligatoires pour publier un trajet en voiture."})
            
            from django.utils import timezone
            today_date = timezone.now().date()
            if vehicle_obj.license_expiration < today_date:
                from rest_framework.exceptions import ValidationError
                raise ValidationError({
                    "error": f"Votre permis de conduire a expiré le {vehicle_obj.license_expiration.strftime('%d/%m/%Y')}. Veuillez le renouveler dans votre profil avant de publier un trajet."
                })

            max_target_date = max(target_dates) if target_dates else end_date
            if max_target_date > vehicle_obj.license_expiration:
                from rest_framework.exceptions import ValidationError
                raise ValidationError({
                    "error": f"Votre permis de conduire expire le {vehicle_obj.license_expiration.strftime('%d/%m/%Y')}. Vous ne pouvez pas planifier de trajets récurrents après cette date."
                })

            # Contrôle assurance
            if not vehicle_obj.insurance_expiration or not vehicle_obj.insurance_photo:
                from rest_framework.exceptions import ValidationError
                raise ValidationError({"error": "L'attestation d'assurance en cours de validité est obligatoire pour publier un trajet en voiture."})

            if vehicle_obj.insurance_expiration < today_date:
                from rest_framework.exceptions import ValidationError
                raise ValidationError({
                    "error": f"L'assurance de votre véhicule a expiré le {vehicle_obj.insurance_expiration.strftime('%d/%m/%Y')}. Veuillez la renouveler dans votre profil."
                })

            if max_target_date > vehicle_obj.insurance_expiration:
                from rest_framework.exceptions import ValidationError
                raise ValidationError({
                    "error": f"L'assurance de votre véhicule expire le {vehicle_obj.insurance_expiration.strftime('%d/%m/%Y')}. Vous ne pouvez pas planifier de trajets récurrents après cette date."
                })

        # Création de la série via Repository
        series = RideSeriesRepository.create_series(
            driver=driver,
            start_date=start_date,
            end_date=end_date,
            repeat_type=repeat_type,
            week_days=week_days,
            departure_time=departure_time_val,
            departure_location=departure_location,
            arrival_location=arrival_location,
            price_per_seat=price_per_seat,
            driver_payout=driver_payout,
            zemy_commission=zemy_commission,
            total_seats=total_seats,
            vehicle=vehicle_obj,
            accepts_parcels=accepts_parcels,
            max_parcels=max_parcels,
            max_weight_per_parcel=max_weight_per_parcel,
            max_dimensions=max_dimensions,
            price_per_parcel=price_per_parcel,
            allowed_parcel_types=allowed_parcel_types,
            departure_latitude=dep_lat,
            departure_longitude=dep_lon,
            arrival_latitude=arr_lat,
            arrival_longitude=arr_lon
        )

        created_count = 0
        created_rides = []
        failed_rides = []
        time_str = departure_time_val.strftime("%H:%M") if hasattr(departure_time_val, 'strftime') else str(departure_time_val)

        # Création de chaque trajet avec isolation atomique par date
        for current_date in target_dates:
            date_formatted = current_date.strftime("%d/%m/%Y")
            day_name = format_french_date(current_date)
            try:
                with transaction.atomic():
                    validate_driver_and_vehicle(
                        driver=driver,
                        vehicle_id=vehicle_id,
                        departure_date=current_date,
                        departure_time=departure_time_val,
                        duration_min=duration_min,
                        series_id=series.id  # exclure les trajets déjà créés dans cette série
                    )

                    ride_obj = RideRepository.create_ride(
                        series=series,
                        driver=driver,
                        vehicle=vehicle_obj,
                        departure_location=departure_location,
                        arrival_location=arrival_location,
                        departure_date=current_date,
                        departure_time=departure_time_val,
                        price_per_seat=price_per_seat,
                        driver_payout=driver_payout,
                        zemy_commission=zemy_commission,
                        total_seats=total_seats,
                        seats_available=total_seats,
                        accepts_parcels=accepts_parcels,
                        max_parcels=max_parcels,
                        parcels_available=max_parcels,
                        max_weight_per_parcel=max_weight_per_parcel,
                        max_dimensions=max_dimensions,
                        price_per_parcel=price_per_parcel,
                        allowed_parcel_types=allowed_parcel_types,
                        departure_latitude=dep_lat,
                        departure_longitude=dep_lon,
                        arrival_latitude=arr_lat,
                        arrival_longitude=arr_lon,
                        music=music,
                        smoking=smoking,
                        chatty=chatty,
                        air_conditioner=air_conditioner,
                        pets_allowed=pets_allowed,
                        luggage_allowed=luggage_allowed,
                        stops_allowed=stops_allowed,
                        description=description,
                        distance_km=float(distance_km) if distance_km else None,
                        duration_min=int(duration_min) if duration_min else None,
                        stopovers=stopovers,
                    )

                    try:
                        RidePublicationService.generate_legs(ride_obj, precalculated_route=precalculated_route)
                    except Exception as e:
                        logger.error(f"Erreur legs trajet récurrent {ride_obj.id}: {e}")

                    created_count += 1
                    created_rides.append({
                        "date": date_formatted,
                        "date_iso": current_date.strftime("%Y-%m-%d"),
                        "day_name": day_name,
                        "time": time_str
                    })
            except Exception as err:
                err_msg = "Conflit d'horaire ou trajet déjà existant"
                if hasattr(err, "detail") and isinstance(err.detail, dict) and "error" in err.detail:
                    err_msg = str(err.detail["error"])
                elif hasattr(err, "detail"):
                    err_msg = str(err.detail)
                elif hasattr(err, "message"):
                    err_msg = str(err.message)
                else:
                    err_msg = str(err)

                logger.warning(f"[RideSeriesService] Conflit publication pour le {current_date}: {err_msg}")
                failed_rides.append({
                    "date": date_formatted,
                    "date_iso": current_date.strftime("%Y-%m-%d"),
                    "day_name": day_name,
                    "time": time_str,
                    "reason": err_msg
                })

        # Nettoyage de la série si aucun trajet n'a été créé
        if created_count == 0:
            try:
                series.delete()
            except Exception:
                pass
            from rest_framework.exceptions import ValidationError
            raise ValidationError({
                "error": f"Aucun trajet n'a pu être créé en raison de conflits.",
                "created_count": 0,
                "failed_count": len(failed_rides),
                "total_requested": len(target_dates),
                "failed_rides": failed_rides
            })

        logger.info(
            f"[RideSeriesService] Série {series.id} : {created_count} créés, "
            f"{len(failed_rides)} en conflit."
        )

        msg = (
            f"Félicitations ! Vos {created_count} trajets récurrents ont été créés avec succès."
            if len(failed_rides) == 0
            else f"{created_count} trajet(s) créé(s) avec succès. {len(failed_rides)} n'ont pas pu être créés en raison d'un conflit."
        )

        return {
            "status": "success" if len(failed_rides) == 0 else "partial",
            "created_count": created_count,
            "failed_count": len(failed_rides),
            "total_requested": len(target_dates),
            "created_rides": created_rides,
            "failed_rides": failed_rides,
            "message": msg
        }

    @staticmethod
    def get_series_summary(series_id: str) -> dict:
        """
        Retourne un résumé statistique d'une série de trajets :
        nombre total de trajets, nombre de trajets passés/futurs,
        places disponibles restantes, et taux de remplissage moyen.
        """
        from django.utils import timezone
        from django.db.models import Avg, Sum

        try:
            series = RideSeries.objects.get(id=series_id)
        except RideSeries.DoesNotExist:
            return {}

        rides_qs = Ride.objects.filter(series=series)
        now = timezone.now().date()

        total = rides_qs.count()
        past = rides_qs.filter(departure_date__lt=now).count()
        upcoming = rides_qs.filter(departure_date__gte=now).count()

        avg_fill = rides_qs.aggregate(
            avg_available=Avg('seats_available'),
            total_seats=Avg('total_seats')
        )
        total_seats_avg = avg_fill.get('total_seats') or 1
        avg_available = avg_fill.get('avg_available') or 0
        fill_rate = round((1 - avg_available / total_seats_avg) * 100, 1) if total_seats_avg else 0

        return {
            "series_id": str(series.id),
            "driver_id": str(series.driver_id),
            "route": f"{lieu_lisible(series.departure_location)} → {lieu_lisible(series.arrival_location)}",
            "total_rides": total,
            "past_rides": past,
            "upcoming_rides": upcoming,
            "avg_fill_rate_pct": fill_rate,
        }
