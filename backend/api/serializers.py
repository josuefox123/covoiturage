"""
========================================================

Fichier :
serializers.py

Description :
Module de l'application Zemy.

Projet :
Zemy

========================================================
"""
from api.models import Payment
from django.db.models import Q
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from .models import User, Vehicle, UserPreference, Ride, Booking, Conversation, Message, Notification, FinancialSettings, RefundRequest, Transaction, Parcel, SupportTicket, DriverPayout
from api.textes.lieux import lieu_lisible


def _request_user(context):
    """Utilisateur authentifié de la requête en cours, ou None (anonyme / pas de requête)."""
    request = context.get('request') if context else None
    user = getattr(request, 'user', None)
    if user is not None and getattr(user, 'is_authenticated', False):
        return user
    return None


# SÉCURITÉ : pièces justificatives du véhicule, visibles uniquement par son propriétaire
# et par les administrateurs (jamais dans les listes publiques de trajets).
VEHICLE_PRIVATE_FIELDS = (
    'driver_license_number', 'license_expiration', 'driver_license_photo',
    'insurance_number', 'insurance_expiration', 'insurance_photo',
)

# Le téléphone du conducteur n'est communiqué qu'aux passagers dont la réservation est confirmée/payée.
DRIVER_CONTACT_BOOKING_STATUSES = ('confirmed', 'started', 'completed')
DRIVER_CONTACT_PAYMENT_STATUSES = ('escrow', 'paid')

class UserPreferenceSerializer(serializers.ModelSerializer):
    """
    Sérialiseur pour les préférences utilisateur (musique, bagages, animaux).
    """
    class Meta:
        model = UserPreference
        fields = '__all__'

class UserSerializer(serializers.ModelSerializer):
    """
    Sérialiseur pour le modèle User.
    Gère l'affichage des informations utilisateur et inclut des champs calculés
    tels que le nombre de trajets et les véhicules possédés.
    """
    preference = UserPreferenceSerializer(read_only=True)
    vehicles = serializers.SerializerMethodField()
    rides_count = serializers.SerializerMethodField()
    verification_status = serializers.SerializerMethodField()
    # Nombre de trajets effectués en tant que passager (proxy pour les avis)
    reviews_count = serializers.SerializerMethodField()
    # Total FCFA dépensé en covoiturage (trajets completés en tant que passager)
    total_spent = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'full_name', 'email', 'phone', 'country', 'avatar',
            'rating', 'parcels_completed', 'parcel_rating',
            'is_verified', 'is_active', 'created_at',
            'preference', 'vehicles',
            'rides_count', 'reviews_count', 'total_spent',
            'verification_status',
        ]
        # Unicité de l'email vérifiée dans validate_email, sans tenir compte des majuscules
        extra_kwargs = {'email': {'validators': []}}

    def validate_phone(self, value):
        from .utilisateurs.identifiants import valider_telephone
        return valider_telephone(value, self.instance)

    def validate_email(self, value):
        from .utilisateurs.identifiants import valider_email
        return valider_email(value, self.instance)

    @extend_schema_field(dict)
    def get_vehicles(self, obj):
        # Le contexte (requête) est transmis pour que VehicleSerializer masque les pièces justificatives
        return VehicleSerializer(obj.vehicles.all(), many=True, context=self.context).data

    @extend_schema_field(int)
    def get_rides_count(self, obj):
        """Nombre de trajets complétés en tant que conducteur."""
        return obj.rides_driven.filter(status='completed').count()

    @extend_schema_field(int)
    def get_reviews_count(self, obj):
        """
        Nombre de réservations complétées en tant que passager.
        Utilisé comme proxy pour le nombre d'avis.
        """
        return obj.bookings.filter(status='completed').count()

    @extend_schema_field(int)
    def get_total_spent(self, obj):
        """
        Total FCFA dépensé par l'utilisateur en covoiturage
        (somme des prix des réservations complétées).
        """
        from django.db.models import Sum, F, ExpressionWrapper, IntegerField
        result = obj.bookings.filter(status='completed').aggregate(
            total=Sum(
                ExpressionWrapper(
                    F('seats_booked') * F('ride__price_per_seat'),
                    output_field=IntegerField()
                )
            )
        )
        return result['total'] or 0


    @extend_schema_field(str)
    def get_verification_status(self, obj):
        if obj.is_verified:
            return 'verified'
        from .models import VerificationRequest
        existing = VerificationRequest.objects.filter(user=obj).first()
        if existing:
            if existing.status == 'approved':
                return 'verified'
            elif existing.status == 'rejected':
                return 'rejected'
            else:
                return 'pending'
        return 'not_verified'

class CompactUserSerializer(serializers.ModelSerializer):
    """
    Sérialiseur léger pour le modèle User utilisé comme relation imbriquée (N+1 queries optimization).
    """
    rides_count = serializers.SerializerMethodField()
    vehicles = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'full_name', 'phone', 'avatar', 'rating', 'is_verified', 'rides_count', 'vehicles'
        ]

    @extend_schema_field(int)
    def get_rides_count(self, obj):
        return obj.rides_driven.filter(status='completed').count()

    @extend_schema_field(dict)
    def get_vehicles(self, obj):
        # Le contexte (requête) est transmis pour que VehicleSerializer masque les pièces justificatives
        return VehicleSerializer(obj.vehicles.all(), many=True, context=self.context).data

class AdminUserSerializer(serializers.ModelSerializer):
    """
    Sérialiseur complet du modèle User pour le tableau de bord administrateur.
    Inclut des champs sensibles et toutes les informations.
    """
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)
    archived_by_name = serializers.SerializerMethodField()
    legal_consents = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'full_name', 'email', 'phone', 'avatar', 'rating', 
            'is_verified', 'is_active', 'is_staff', 'created_at', 'password',
            'is_archived', 'archived_at', 'archive_reason', 'archived_by_name',
            'legal_consents', 'date_of_birth',
        ]
        read_only_fields = ['id', 'created_at', 'rating', 'archived_at', 'archived_by_name', 'legal_consents']
        # Unicité de l'email vérifiée dans validate_email, sans tenir compte des majuscules
        extra_kwargs = {
            'email': {'validators': []},
            'date_of_birth': {'input_formats': ['%Y-%m-%d']},
        }

    def validate_phone(self, value):
        from .utilisateurs.identifiants import valider_telephone
        return valider_telephone(value, self.instance)

    def validate_email(self, value):
        from .utilisateurs.identifiants import valider_email
        return valider_email(value, self.instance)

    def validate_date_of_birth(self, value):
        """Même règle qu'à l'inscription : date passée, 18 ans ou plus. Vide = effacée."""
        if value is None:
            return value
        from .utilisateurs.age import valider_date_naissance
        return valider_date_naissance(value)

    def get_archived_by_name(self, obj):
        if obj.archived_by:
            return obj.archived_by.full_name or obj.archived_by.phone
        return None

    def get_legal_consents(self, obj):
        """Dernière version acceptée de chaque document légal (CGU, confidentialité), avec la date."""
        from .models.juridique import VERSIONS_EN_VIGUEUR
        latest = {}
        # .all() puis tri en Python : profite du prefetch_related de la liste des utilisateurs
        for consent in sorted(obj.legal_consents.all(), key=lambda c: c.accepted_at, reverse=True):
            latest.setdefault(consent.document, {
                'document': consent.document,
                'version': consent.version,
                'accepted_at': consent.accepted_at,
                'source': consent.source,
                'a_jour': consent.version == VERSIONS_EN_VIGUEUR.get(consent.document),
            })
        return list(latest.values())

    def create(self, validated_data):
        password = validated_data.pop('password', None)
        user = User(**validated_data)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop('password', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if password:
            instance.set_password(password)
        instance.save()
        return instance

class VehicleSerializer(serializers.ModelSerializer):
    """
    Sérialiseur pour le modèle Vehicle.
    Gère la création et mise à jour des véhicules d'un conducteur.
    """
    class Meta:
        model = Vehicle
        fields = '__all__'
        # BUG-009 FIX : 'owner' en lecture seule pour éviter le Mass Assignment.
        # La valeur est définie dans VehicleViewSet.perform_create() via request.user.
        read_only_fields = ['owner']

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        viewer = _request_user(self.context)
        is_authorized = viewer is not None and (
            getattr(viewer, 'is_staff', False) or instance.owner_id == viewer.pk
        )
        if not is_authorized:
            for field in VEHICLE_PRIVATE_FIELDS:
                ret.pop(field, None)
        return ret


class RideSerializer(serializers.ModelSerializer):
    """
    Sérialiseur pour le modèle Ride (Trajet).
    Valide les lieux de départ/arrivée, les prix et les options de colis.
    Inclus les relations imbriquées (conducteur, véhicule) en lecture.
    """
    driver_details = CompactUserSerializer(source='driver', read_only=True)
    vehicle_details = VehicleSerializer(source='vehicle', read_only=True)

    class Meta:
        model = Ride
        fields = '__all__'
        read_only_fields = ['driver', 'price_per_seat', 'zemy_commission']

    def _can_see_driver_contact(self, ride):
        viewer = _request_user(self.context)
        if viewer is None:
            return False
        if getattr(viewer, 'is_staff', False) or ride.driver_id == viewer.pk:
            return True
        # Trajets où le lecteur a une réservation confirmée ou payée. Calculé une seule fois
        # par requête HTTP (la recherche sérialise chaque trajet séparément).
        request = self.context.get('request')
        ride_ids = getattr(request, '_driver_contact_ride_ids', None)
        if ride_ids is None:
            ride_ids = set(
                Booking.objects.filter(passenger=viewer)
                .filter(
                    Q(status__in=DRIVER_CONTACT_BOOKING_STATUSES)
                    | Q(payment_status__in=DRIVER_CONTACT_PAYMENT_STATUSES)
                )
                .values_list('ride_id', flat=True)
            )
            setattr(request, '_driver_contact_ride_ids', ride_ids)
        return ride.pk in ride_ids

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        ret['original_price_per_seat'] = instance.price_per_seat

        # SÉCURITÉ : pas de téléphone du conducteur dans les listes publiques de trajets
        driver_details = ret.get('driver_details')
        if isinstance(driver_details, dict) and not self._can_see_driver_contact(instance):
            driver_details['phone'] = None

        # Filtrer pour exclure les escales générées automatiquement (is_driver = False)
        if 'stopovers' in ret and isinstance(ret['stopovers'], list):
            ret['stopovers'] = [s for s in ret['stopovers'] if isinstance(s, dict) and s.get('is_driver', True)]

        request = self.context.get('request')
        if request:
            user = getattr(request, 'user', None)
            if user and not user.is_anonymous:
                from api.services.ride_edit_service import RideEditService
                can_edit, reason = RideEditService.check_editability(instance, user)
                ret['can_edit'] = can_edit
                ret['edit_block_reason'] = reason
            else:
                ret['can_edit'] = False
                ret['edit_block_reason'] = "NOT_OWNER"

            query_params = request.query_params if hasattr(request, 'query_params') else getattr(request, 'GET', {})
            departure = query_params.get('departure')
            destination = query_params.get('destination')
            if departure and destination:
                segment_price = instance.get_segment_price(departure, destination)
                if segment_price:
                    ret['price_per_seat'] = segment_price
        else:
            ret['can_edit'] = False
            ret['edit_block_reason'] = None
        return ret

class BookingSerializer(serializers.ModelSerializer):
    """
    Sérialiseur pour le modèle Booking (Réservation).
    Valide le nombre de places et expose les informations du passager.
    """
    passenger_details = CompactUserSerializer(source='passenger', read_only=True)
    ride_details = RideSerializer(source='ride', read_only=True)
    portion_price = serializers.SerializerMethodField()
    pricing_breakdown = serializers.SerializerMethodField()

    class Meta:
        model = Booking
        fields = '__all__'
        read_only_fields = [
            'passenger', 'status', 'payment_status', 'transaction_id',
            'custom_price', 'driver_counter_price', 'pickup_surcharge',
            'dropoff_surcharge',
            # Fixés à la création, après validation (BookingService.create_booking)
            'accompagnants',
        ]

    @extend_schema_field(int)
    def get_portion_price(self, obj):
        """Prix total payé par le passager (driver_price + commission)."""
        return obj.total_amount

    @extend_schema_field(dict)
    def get_pricing_breakdown(self, obj):
        """Décomposition complète du prix pour l'affichage frontend."""
        from .services.pricing_service import PricingService
        r = PricingService.compute_for_booking(obj)
        return {
            'driver_price': r.driver_price,
            'commission': r.commission,
            'total_to_pay': r.total_to_pay,
            'driver_amount': r.driver_amount,
            'zemy_amount': r.zemy_amount,
            'seats': r.seats,
        }

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        ride = getattr(instance, 'ride', None)
        if ride and hasattr(ride, 'waypoints'):
            wps = list(ride.waypoints.all().order_by('order'))
            if wps:
                dep_order = instance.departure_waypoint_order
                arr_order = instance.arrival_waypoint_order
                
                if dep_order is not None and 0 <= dep_order < len(wps):
                    if not ret.get('departure_location') or (dep_order > 0 and ret.get('departure_location') == ride.departure_location):
                        ret['departure_location'] = wps[dep_order].name or ride.departure_location
                        
                if arr_order is not None and 0 <= arr_order < len(wps):
                    if not ret.get('arrival_location') or (arr_order < len(wps) - 1 and ret.get('arrival_location') == ride.arrival_location):
                        ret['arrival_location'] = wps[arr_order].name or ride.arrival_location

                # Heures de passage du passager (montée, descente) et durée de son tronçon,
                # calculées comme dans la recherche : « Mes trajets » affiche les mêmes heures.
                try:
                    from .matching.temps import TimingCalculator
                    dep_wp = wps[dep_order] if dep_order is not None and 0 <= dep_order < len(wps) else wps[0]
                    arr_wp = wps[arr_order] if arr_order is not None and 0 <= arr_order < len(wps) else wps[-1]
                    montee, descente, duree = TimingCalculator.estimate_passage_times(ride, dep_wp, arr_wp, wps)
                    ret['passenger_departure_time'] = montee.strftime('%H:%M:%S')
                    if duree and duree > 0:
                        ret['passenger_arrival_time'] = descente.strftime('%H:%M:%S')
                        ret['passenger_duration_min'] = duree
                except Exception:
                    pass
            else:
                if not ret.get('departure_location'):
                    ret['departure_location'] = ride.departure_location
                if not ret.get('arrival_location'):
                    ret['arrival_location'] = ride.arrival_location
        return ret

class ParcelSerializer(serializers.ModelSerializer):
    """
    Sérialiseur pour la gestion de l'envoi de colis.
    """
    sender_user_details = UserSerializer(source='sender_user', read_only=True)
    ride_details = RideSerializer(source='ride', read_only=True)

    class Meta:
        model = Parcel
        fields = '__all__'
        read_only_fields = ['qr_code_data', 'zemy_commission', 'driver_payout']


class MessageSerializer(serializers.ModelSerializer):
    """
    Sérialiseur pour les messages (Textes, Images, Audio).
    """
    sender_details = UserSerializer(source='sender', read_only=True)
    attachment_url = serializers.SerializerMethodField()
    moderation_status = serializers.CharField(read_only=True)

    class Meta:
        model = Message
        fields = ['id', 'conversation', 'sender', 'sender_details', 'content',
                  'message_type', 'attachment', 'attachment_url',
                  'location_lat', 'location_lng', 'is_read', 'is_urgent', 'created_at', 'moderation_status']
        read_only_fields = ['sender', 'is_read', 'moderation_status']

    # Photos acceptées au support (extensions d'image uniquement, 10 Mo au plus)
    EXTENSIONS_IMAGE = {'jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'gif'}
    TAILLE_MAX_IMAGE = 10 * 1024 * 1024

    def validate(self, attrs):
        """
        Règles d'envoi :
        - seul un participant de la conversation (ou l'équipe Zemy) peut y écrire ;
        - entre utilisateurs (conversation de trajet) : texte et position uniquement ;
        - une position doit avoir des coordonnées valides ;
        - une photo doit être une vraie image de 10 Mo au plus.
        """
        attrs = super().validate(attrs)
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        conversation = attrs.get('conversation')
        type_message = attrs.get('message_type', 'text')

        if conversation and user and not getattr(user, 'is_staff', False):
            if user not in (conversation.participant_1, conversation.participant_2):
                raise serializers.ValidationError({'conversation': "Vous ne faites pas partie de cette conversation."})

        if conversation and conversation.conversation_type == 'ride' and type_message not in ('text', 'location'):
            raise serializers.ValidationError({'message_type': "Dans cette discussion, vous pouvez envoyer des messages et votre position."})

        if type_message == 'location':
            lat, lng = attrs.get('location_lat'), attrs.get('location_lng')
            if lat is None or lng is None or not (-90 <= lat <= 90) or not (-180 <= lng <= 180):
                raise serializers.ValidationError({'location': "Position invalide."})

        fichier = attrs.get('attachment')
        if type_message == 'image':
            if not fichier:
                raise serializers.ValidationError({'attachment': "Aucune photo reçue."})
            # L'extension décide de la façon dont le fichier est servi : elle doit être celle d'une image
            extension = (getattr(fichier, 'name', '') or '').rsplit('.', 1)[-1].lower()
            if extension not in self.EXTENSIONS_IMAGE:
                raise serializers.ValidationError({'attachment': "Seules les photos peuvent être envoyées."})
            if getattr(fichier, 'size', 0) > self.TAILLE_MAX_IMAGE:
                raise serializers.ValidationError({'attachment': "La photo est trop lourde (10 Mo au maximum)."})
        elif fichier:
            # Jamais de page web ou de script stocké sur le serveur sous couvert de pièce jointe
            extension = (getattr(fichier, 'name', '') or '').rsplit('.', 1)[-1].lower()
            if extension in {'html', 'htm', 'svg', 'js', 'xhtml', 'xml', 'php', 'exe', 'sh', 'bat'}:
                raise serializers.ValidationError({'attachment': "Ce type de fichier n'est pas accepté."})
        return attrs

    def create(self, validated_data):
        from .services.moderation_service import MessageModerator
        from .models import ModerationLog

        content = validated_data.get('content', '')
        moderation_status = 'accepted'
        moderation_result: dict = {}

        if content and validated_data.get('message_type', 'text') == 'text':
            moderation_result = MessageModerator.analyze_and_filter(content)
            moderation_status = moderation_result['status']

            if moderation_status in ['modified', 'blocked']:
                validated_data['content'] = moderation_result['filtered_content']

        # Save the message
        message = super().create(validated_data)

        # We temporarily store moderation_status on the instance to be used by the serializer representation
        message.moderation_status = moderation_status

        # Log if modified or blocked
        if moderation_status in ['modified', 'blocked'] and moderation_result:
            ModerationLog.objects.create(
                message=message,
                sender=message.sender,
                original_content=content,
                modified_content=moderation_result['filtered_content'],
                action_taken=moderation_status,
                detected_types=moderation_result['detected']
            )

        return message

    @extend_schema_field(str)
    def get_attachment_url(self, obj):
        request = self.context.get('request')
        if obj.attachment and hasattr(obj.attachment, 'url'):
            if request:
                return request.build_absolute_uri(obj.attachment.url)
            return obj.attachment.url
        return None

class ConversationSerializer(serializers.ModelSerializer):
    """
    Sérialiseur pour les conversations (Messagerie et Support).
    Expose le dernier message, le nombre de non-lus et l'urgence.
    """
    participant_1_details = UserSerializer(source='participant_1', read_only=True, allow_null=True)
    participant_2_details = UserSerializer(source='participant_2', read_only=True, allow_null=True)
    ride_details = RideSerializer(source='ride', read_only=True, allow_null=True)
    last_message = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()
    has_urgent_unread = serializers.SerializerMethodField()
    booking_details = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = '__all__'

    @extend_schema_field(dict)
    def get_booking_details(self, obj):
        if obj.conversation_type != 'ride' or not obj.ride:
            return None
        
        # Le passager est le participant qui n'est pas le conducteur (driver) du trajet.
        driver_id = obj.ride.driver_id
        passenger = None
        if obj.participant_1_id != driver_id:
            passenger = obj.participant_1
        elif obj.participant_2_id != driver_id:
            passenger = obj.participant_2
            
        if not passenger:
            return None
            
        booking = Booking.objects.filter(ride=obj.ride, passenger=passenger).first()
        if booking:
            return {
                'id': str(booking.id),
                'status': booking.status,
                'departure_location': booking.departure_location,
                'arrival_location': booking.arrival_location,
                'seats_booked': booking.seats_booked,
            }
        return None

    @extend_schema_field(dict)
    def get_last_message(self, obj):
        last_msg = obj.messages.order_by('-created_at').first()
        if last_msg:
            return MessageSerializer(last_msg, context=self.context).data
        return None

    @extend_schema_field(int)
    def get_unread_count(self, obj):
        request = self.context.get('request')
        if request and hasattr(request, 'user') and request.user.is_authenticated:
            return obj.messages.filter(is_read=False).exclude(sender=request.user).count()
        return 0

    @extend_schema_field(bool)
    def get_has_urgent_unread(self, obj):
        request = self.context.get('request')
        if request and hasattr(request, 'user') and request.user.is_authenticated:
            return obj.messages.filter(is_read=False, is_urgent=True).exclude(sender=request.user).exists()
        return False

class RegisterSerializer(serializers.ModelSerializer):
    """
    Sérialiseur pour l'inscription d'un nouvel utilisateur.
    Accepte le pays de l'utilisateur (code ISO 2 lettres) pour les marchés africains multi-pays.
    """
    password = serializers.CharField(write_only=True)
    # Code pays optionnel – défaut Bénin si non fourni
    country = serializers.CharField(max_length=5, required=False, default='BJ')
    # Date de naissance (AAAA-MM-JJ), 18 ans minimum. Facultative ici pour ne pas bloquer une
    # ancienne version de l'application : l'app la demande ensuite avant de continuer.
    date_of_birth = serializers.DateField(
        required=False, allow_null=True, input_formats=['%Y-%m-%d'],
        error_messages={'invalid': 'Date de naissance invalide (format AAAA-MM-JJ attendu).'},
    )

    class Meta:
        model = User
        fields = ['full_name', 'email', 'phone', 'password', 'country', 'date_of_birth']

    def validate_date_of_birth(self, value):
        if value is None:
            return value
        from .utilisateurs.age import valider_date_naissance
        return valider_date_naissance(value)

    def create(self, validated_data):
        # BUG-010 FIX : email doit être None (pas "") pour respecter la contrainte
        # UNIQUE nullable. Deux comptes sans email produisaient un IntegrityError
        # car email="" est traité comme une valeur en double par PostgreSQL.
        user = User.objects.create_user(
            phone=validated_data['phone'],
            email=validated_data.get('email') or None,
            full_name=validated_data.get('full_name', ''),
            country=validated_data.get('country', 'BJ'),
            password=validated_data['password'],
            date_of_birth=validated_data.get('date_of_birth'),
        )
        return user

class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField()
    password = serializers.CharField(write_only=True)

class NotificationSerializer(serializers.ModelSerializer):
    """
    Sérialiseur pour les notifications (Alertes push FCM ou in-app).
    """
    user_details = UserSerializer(source='user', read_only=True)

    class Meta:
        model = Notification
        fields = '__all__'

class AppBrandingSerializer(serializers.ModelSerializer):
    class Meta:
        from .models import AppBranding
        model = AppBranding
        fields = '__all__'

class VerificationRequestSerializer(serializers.ModelSerializer):
    """
    Sérialiseur pour les demandes de vérification d'identité.
    Gère l'upload de photos (Selfie, CNI).
    """
    user_details = UserSerializer(source='user', read_only=True)
    
    class Meta:
        from .models import VerificationRequest
        model = VerificationRequest
        fields = '__all__'

class PromotionSerializer(serializers.ModelSerializer):
    """
    Sérialiseur pour les bannières promotionnelles (Dashboard Admin).
    """
    class Meta:
        from .models import Promotion
        model = Promotion
        fields = '__all__'

class MobileSettingsSerializer(serializers.ModelSerializer):
    """
    Sérialiseur pour les paramètres mobiles globaux.
    """
    class Meta:
        from .models import MobileSettings
        model = MobileSettings
        fields = '__all__'

class FinancialSettingsSerializer(serializers.ModelSerializer):
    """
    Sérialiseur pour les paramètres financiers (Commissions).
    Réglés depuis le dashboard ; ils pilotent la commission et le prix conseillé de l'app.
    """
    class Meta:
        model = FinancialSettings
        fields = '__all__'
        read_only_fields = ['id', 'updated_at']

    def to_internal_value(self, data):
        # Champ « maximum » vide ou à 0 dans le dashboard : aucune limite
        if hasattr(data, 'copy'):
            data = data.copy()
        for champ in ('max_commission', 'max_parcel_commission'):
            if champ in data and data[champ] in ('', 0, '0', None):
                data[champ] = None
        return super().to_internal_value(data)

    def validate(self, attrs):
        erreurs = {}
        for champ in ('commission_percentage', 'parcel_commission_percentage'):
            v = attrs.get(champ)
            if v is not None and not (0 <= v <= 100):
                erreurs[champ] = "Le pourcentage doit être compris entre 0 et 100."
        for champ in ('min_commission', 'min_parcel_commission', 'max_commission', 'max_parcel_commission'):
            v = attrs.get(champ)
            if v is not None and v < 0:
                erreurs[champ] = "Le montant ne peut pas être négatif."
        for mini, maxi in (('min_commission', 'max_commission'), ('min_parcel_commission', 'max_parcel_commission')):
            vmin = attrs.get(mini, getattr(self.instance, mini, None))
            vmax = attrs.get(maxi, getattr(self.instance, maxi, None))
            if vmin is not None and vmax and vmax < vmin:
                erreurs[maxi] = "Le maximum doit être supérieur ou égal au minimum."
        km = attrs.get('price_per_km')
        if km is not None and not (1 <= km <= 10000):
            erreurs['price_per_km'] = "Le prix par kilomètre doit être compris entre 1 et 10 000 FCFA."
        marge = attrs.get('price_margin_percent')
        if marge is not None and not (0 <= marge <= 90):
            erreurs['price_margin_percent'] = "La marge doit être comprise entre 0 et 90 %."
        if erreurs:
            raise serializers.ValidationError(erreurs)
        return attrs

class RefundRequestSerializer(serializers.ModelSerializer):
    """
    Sérialiseur pour les demandes de remboursement.
    """
    passenger_details = UserSerializer(source='passenger', read_only=True)
    driver_details = UserSerializer(source='driver', read_only=True)
    booking_details = BookingSerializer(source='booking', read_only=True)

    class Meta:
        model = RefundRequest
        fields = '__all__'
        # SÉCURITÉ : champs gérés uniquement par le serveur (déduits de la réservation
        # ou mis à jour par le circuit de virement FeexPay), jamais par le client.
        read_only_fields = [
            'passenger', 'driver', 'status', 'payment_mode',
            'refund_reference', 'feexpay_reference',
            'failure_reason', 'failure_code',
            'processed_at', 'refunded_at', 'failed_at',
        ]

class TransactionSerializer(serializers.ModelSerializer):
    """
    Sérialiseur pour les transactions financières.
    """
    ride_details = RideSerializer(source='ride', read_only=True)

    class Meta:
        model = Transaction
        fields = '__all__'

class PopularPlaceSerializer(serializers.ModelSerializer):
    class Meta:
        from .models import PopularPlace
        model = PopularPlace
        fields = '__all__'


class SupportTicketSerializer(serializers.ModelSerializer):
    class Meta:
        model = SupportTicket
        fields = '__all__'
        read_only_fields = ('id', 'ticket_number', 'status', 'created_at', 'updated_at', 'ip_address')

    def validate_message(self, value):
        from django.utils.html import strip_tags
        cleaned_value = strip_tags(value).strip()
        if len(cleaned_value) < 10:
            raise serializers.ValidationError("Le message doit contenir au moins 10 caractères.")
        return cleaned_value

    def validate(self, attrs):
        from django.utils.html import strip_tags
        if 'name' in attrs:
            attrs['name'] = strip_tags(attrs['name']).strip()
        if 'email' in attrs:
            attrs['email'] = strip_tags(attrs['email']).strip()
        if 'subject' in attrs:
            attrs['subject'] = strip_tags(attrs['subject']).strip()
        return attrs


class PaymentSerializer(serializers.ModelSerializer):
    user_details = UserSerializer(source='user', read_only=True)
    booking_details = BookingSerializer(source='booking', read_only=True)
    parcel_details = ParcelSerializer(source='parcel', read_only=True)

    class Meta:
        model = Transaction
        fields = '__all__'


class UserPaymentSerializer(serializers.ModelSerializer):
    """
    Serializer enrichi pour l'historique de paiements côté utilisateur mobile.
    Expose les détails du trajet ou du colis associé.
    """
    service_type = serializers.SerializerMethodField()
    service_label = serializers.SerializerMethodField()
    departure_location = serializers.SerializerMethodField()
    arrival_location = serializers.SerializerMethodField()
    departure_date = serializers.SerializerMethodField()
    booking_id = serializers.UUIDField(source='booking.id', read_only=True, allow_null=True)
    booking_status = serializers.CharField(source='booking.status', read_only=True, allow_null=True)
    driver_id = serializers.UUIDField(source='booking.ride.driver.id', read_only=True, allow_null=True)
    has_refund_request = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        fields = [
            'id', 'transaction_id', 'amount', 'status', 'provider',
            'service_type', 'service_label', 'departure_location',
            'arrival_location', 'departure_date', 'created_at',
            'booking_id', 'booking_status', 'driver_id', 'has_refund_request',
        ]

    def get_has_refund_request(self, obj):
        if obj.booking:
            return obj.booking.refund_requests.exists()
        return False

    def get_service_type(self, obj):
        if obj.booking:
            return 'ride'
        if obj.parcel:
            return 'parcel'
        return 'other'

    def get_service_label(self, obj):
        if obj.booking and obj.booking.ride:
            ride = obj.booking.ride
            return f"{lieu_lisible(ride.departure_location)} → {lieu_lisible(ride.arrival_location)}"
        if obj.parcel:
            return "Livraison de colis"
        return "Service Zemy"

    def get_departure_location(self, obj):
        if obj.booking and obj.booking.ride:
            return obj.booking.ride.departure_location
        return None

    def get_arrival_location(self, obj):
        if obj.booking and obj.booking.ride:
            return obj.booking.ride.arrival_location
        return None

    def get_departure_date(self, obj):
        if obj.booking and obj.booking.ride:
            return obj.booking.ride.departure_date
        return None


class DriverPayoutSerializer(serializers.ModelSerializer):
    """
    Serializer pour les demandes de virement conducteur (dashboard admin).
    """
    driver_name = serializers.ReadOnlyField(source='driver.full_name')
    driver_email = serializers.ReadOnlyField(source='driver.email')
    driver_phone = serializers.ReadOnlyField(source='driver.phone')
    ride_route = serializers.SerializerMethodField()
    ride_date = serializers.ReadOnlyField(source='ride.departure_date')
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    operator_display = serializers.CharField(source='get_operator_display', read_only=True)
    payment_mode_display = serializers.CharField(source='get_payment_mode_display', read_only=True)
    # « Échoué » sans refus confirmé par FeexPay : l'argent a pu partir, à vérifier
    en_verification = serializers.SerializerMethodField()

    class Meta:
        model = DriverPayout
        fields = [
            'id', 'driver', 'driver_name', 'driver_email', 'driver_phone',
            'ride', 'ride_route', 'ride_date',
            'amount', 'phone_number', 'operator', 'operator_display',
            'status', 'status_display',
            'payment_mode', 'payment_mode_display',
            'payout_reference', 'feexpay_reference',
            'admin_note', 'failure_reason', 'failure_code',
            'requested_at', 'processed_at', 'paid_at', 'failed_at', 'en_verification',
        ]
        read_only_fields = ['id', 'payout_reference', 'requested_at']

    def get_en_verification(self, obj):
        from api.services.suivi_retraits import est_echec_douteux
        return bool(est_echec_douteux(obj))

    def get_ride_route(self, obj):
        if obj.ride:
            return f"{lieu_lisible(obj.ride.departure_location)} → {lieu_lisible(obj.ride.arrival_location)}"
        return ""

# updated

