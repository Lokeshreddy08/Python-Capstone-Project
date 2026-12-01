from django.contrib import admin
from .models import (
    DonationHistory,
    FoodDonation,
    FoodRequest,
    Notification,
    UserProfile,
    VolunteerAssignment,
)

admin.site.register(UserProfile)
admin.site.register(FoodDonation)
admin.site.register(FoodRequest)
admin.site.register(VolunteerAssignment)
admin.site.register(Notification)
admin.site.register(DonationHistory)
