from django.urls import path
from . import views

urlpatterns = [
    path('', views.home, name='home'),
    path('register/', views.register_view, name='register'),
    path('login/', views.login_view, name='login'),
    path('logout/', views.logout_view, name='logout'),
    path('profile/', views.profile_view, name='profile'),
    path('dashboard/', views.role_redirect, name='role_redirect'),

    # Food Donations & Browsing
    path('donate/', views.donate_food, name='donate_food'),
    path('available/', views.available_food, name='available_food'),
    path('food/<int:pk>/', views.food_detail, name='food_detail'),

    # Role Dashboards
    path('dashboard/donor/', views.donor_dashboard, name='donor_dashboard'),
    path('dashboard/ngo/', views.ngo_dashboard, name='ngo_dashboard'),
    path('dashboard/volunteer/', views.volunteer_dashboard, name='volunteer_dashboard'),
    path('dashboard/admin/', views.admin_dashboard, name='admin_dashboard'),

    # Workflow Actions
    path('request/<int:pk>/decision/', views.donor_decision, name='donor_decision'),
    path('request/<int:pk>/claim/', views.claim_pickup, name='claim_pickup'),
    path('request/<int:pk>/status/', views.update_request_status, name='update_request_status'),
    path('request/<int:pk>/assign/', views.admin_assign_volunteer, name='admin_assign_volunteer'),
    path('donation/<int:pk>/cancel/', views.cancel_donation, name='cancel_donation'),
    path('admin-user/<int:pk>/toggle-verify/', views.admin_toggle_verify, name='admin_toggle_verify'),

    # History & Notifications
    path('history/', views.donation_history, name='donation_history'),
    path('notifications/', views.notifications_view, name='notifications'),
]
