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
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView
from .views.legal import legal_consents, admin_consentements, definir_date_naissance
from .views import (
    verify_code, register_user, login_user, logout_user, get_current_user, check_availability,
    request_verification, verification_status,
    dashboard_stats, save_fcm_token, payment_checkout, confirm_payment, sync_payments,
    PaymentViewSet,
    UserViewSet, VehicleViewSet, UserPreferenceViewSet,
    RideViewSet, BookingViewSet, ConversationViewSet, MessageViewSet, NotificationViewSet,
    AppBrandingView, VerificationRequestViewSet, PromotionViewSet, MobileSettingsView,
    FinancialSettingsViewSet, RefundRequestViewSet, TransactionViewSet, ParcelViewSet,
    PopularPlaceViewSet, send_reset_code, verify_reset_code, reset_password,
    update_profile, change_password,
    contact_view, SupportTicketViewSet,
    DriverEarningsView, DriverClaimPayoutView, DriverPayoutViewSet,
    DriverPayoutsListView, DriverPayoutDetailView,
)

from .views.admin_suivi import suivi_direct_admin, position_utilisateur_admin

router = DefaultRouter()
router.register(r'users', UserViewSet, basename='user')
router.register(r'vehicles', VehicleViewSet, basename='vehicle')
router.register(r'preferences', UserPreferenceViewSet, basename='preference')
router.register(r'rides', RideViewSet, basename='ride')
router.register(r'bookings', BookingViewSet, basename='booking')
router.register(r'conversations', ConversationViewSet, basename='conversation')
router.register(r'messages', MessageViewSet, basename='message')
router.register(r'notifications', NotificationViewSet, basename='notification')
router.register(r'verifications', VerificationRequestViewSet, basename='verification')
router.register(r'promotions', PromotionViewSet, basename='promotion')
router.register(r'financial-settings', FinancialSettingsViewSet, basename='financial_settings')
router.register(r'refund-requests', RefundRequestViewSet, basename='refund_requests')
router.register(r'transactions', TransactionViewSet, basename='transactions')
router.register(r'parcels', ParcelViewSet, basename='parcel')
router.register(r'popular-places', PopularPlaceViewSet, basename='popular_place')
router.register(r'support-tickets', SupportTicketViewSet, basename='support_ticket')
router.register(r'payments', PaymentViewSet, basename='payments')
router.register(r'driver-payouts', DriverPayoutViewSet, basename='driver_payouts')

urlpatterns = [
    path('auth/verify-code/', verify_code, name='verify_code'),
    path('auth/register/', register_user, name='register_user'),
    path('auth/login/', login_user, name='login_user'),
    path('auth/logout/', logout_user, name='logout_user'),
    path('auth/token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('auth/me/', get_current_user, name='auth_me'),
    path('auth/check-availability/', check_availability, name='check_availability'),
    path('auth/request-verification/', request_verification, name='request_verification'),
    path('auth/verification-status/', verification_status, name='verification_status'),

    path('auth/fcm-token/', save_fcm_token, name='save_fcm_token'),
    path('auth/send-reset-code/', send_reset_code, name='send_reset_code'),
    path('auth/verify-reset-code/', verify_reset_code, name='verify_reset_code'),
    path('auth/reset-password/', reset_password, name='reset_password'),
    path('auth/update-profile/', update_profile, name='update_profile'),
    path('auth/change-password/', change_password, name='change_password'),
    path('dashboard/stats/', dashboard_stats, name='dashboard_stats'),
    path('admin/suivi-direct/', suivi_direct_admin, name='admin_suivi_direct'),
    path('admin/users/<uuid:pk>/position/', position_utilisateur_admin, name='admin_position_utilisateur'),
    path('branding/', AppBrandingView.as_view(), name='app_branding'),
    path('mobile-settings/', MobileSettingsView.as_view(), name='mobile_settings'),
    path('payments/', include('api.payments.urls')),
    path('contact/', contact_view, name='contact'),
    # Acceptation des CGU et de la politique de confidentialité (preuve)
    path('legal/consents/', legal_consents, name='legal_consents'),
    path('admin/consentements/', admin_consentements, name='admin_consentements'),
    path('auth/date-naissance/', definir_date_naissance, name='definir_date_naissance'),
    path('driver/earnings/', DriverEarningsView.as_view(), name='driver_earnings'),
    path('driver/claim/', DriverClaimPayoutView.as_view(), name='driver_claim_payout'),
    path('driver/payouts/', DriverPayoutsListView.as_view(), name='driver_payouts_list'),
    path('driver/payouts/<uuid:pk>/', DriverPayoutDetailView.as_view(), name='driver_payouts_detail'),
    path('', include(router.urls)),
]