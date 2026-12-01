from django.contrib.auth.models import User
from django.db import models
from django.utils import timezone


class UserProfile(models.Model):
    ROLE_CHOICES = [
        ('donor', 'Food Donor'),
        ('ngo', 'NGO'),
        ('volunteer', 'Volunteer'),
        ('admin', 'Admin'),
    ]

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='donor')
    organization_name = models.CharField(max_length=150, blank=True)
    phone = models.CharField(max_length=30)
    address = models.CharField(max_length=255)
    is_verified = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user.get_full_name() or self.user.username} ({self.get_role_display()})"


class FoodDonation(models.Model):
    CATEGORY_CHOICES = [
        ('Cooked Meals', 'Cooked Meals'),
        ('Bakery & Bread', 'Bakery & Bread'),
        ('Fresh Produce', 'Fresh Produce'),
        ('Packaged Groceries', 'Packaged Groceries'),
        ('Dairy & Beverages', 'Dairy & Beverages'),
    ]

    STATUS_CHOICES = [
        ('Available', 'Available'),
        ('Requested', 'Requested'),
        ('Assigned', 'Assigned'),
        ('Completed', 'Completed'),
        ('Cancelled', 'Cancelled'),
    ]

    donor = models.ForeignKey(User, on_delete=models.CASCADE, related_name='donations')
    food_name = models.CharField(max_length=150)
    category = models.CharField(max_length=50, choices=CATEGORY_CHOICES)
    description = models.TextField()
    quantity = models.CharField(max_length=100)
    servings = models.PositiveIntegerField()
    prepared_at = models.DateTimeField()
    expires_at = models.DateTimeField()
    image = models.ImageField(upload_to='food_images/', blank=True, null=True)
    pickup_location = models.CharField(max_length=255)
    donor_contact = models.CharField(max_length=100)
    safety_notes = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='Available')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['expires_at', '-created_at']

    @property
    def is_expired(self):
        return self.expires_at <= timezone.now()

    @property
    def is_expiring_soon(self):
        remaining = self.expires_at - timezone.now()
        return 0 < remaining.total_seconds() <= 3 * 3600

    def __str__(self):
        return f"{self.food_name} ({self.servings} servings)"


class FoodRequest(models.Model):
    STATUS_CHOICES = [
        ('Pending', 'Pending'),
        ('Accepted', 'Accepted'),
        ('Rejected', 'Rejected'),
        ('Volunteer Assigned', 'Volunteer Assigned'),
        ('Pickup in Progress', 'Pickup in Progress'),
        ('Delivered', 'Delivered'),
        ('Completed', 'Completed'),
    ]

    donation = models.ForeignKey(FoodDonation, on_delete=models.CASCADE, related_name='requests')
    ngo = models.ForeignKey(User, on_delete=models.CASCADE, related_name='ngo_requests')
    delivery_location = models.CharField(max_length=255)
    notes = models.TextField(blank=True)
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='Pending')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Request #{self.id} for {self.donation.food_name} ({self.status})"


class VolunteerAssignment(models.Model):
    food_request = models.OneToOneField(FoodRequest, on_delete=models.CASCADE, related_name='assignment')
    volunteer = models.ForeignKey(User, on_delete=models.CASCADE, related_name='volunteer_assignments')
    assigned_at = models.DateTimeField(auto_now_add=True)
    picked_up_at = models.DateTimeField(blank=True, null=True)
    delivered_at = models.DateTimeField(blank=True, null=True)

    def __str__(self):
        return f"{self.volunteer.username} -> {self.food_request.donation.food_name}"


class Notification(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='notifications')
    title = models.CharField(max_length=150)
    message = models.TextField()
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.user.username}: {self.title}"


class DonationHistory(models.Model):
    donation = models.ForeignKey(FoodDonation, on_delete=models.CASCADE, related_name='history_logs')
    food_request = models.ForeignKey(FoodRequest, on_delete=models.SET_NULL, null=True, blank=True)
    actor = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    action = models.CharField(max_length=120)
    status_snapshot = models.CharField(max_length=40)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.donation.food_name} - {self.action}"
