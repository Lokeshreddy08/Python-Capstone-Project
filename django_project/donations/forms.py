from django import forms
from django.contrib.auth.forms import UserCreationForm
from django.contrib.auth.models import User
from django.utils import timezone
from .models import FoodDonation, FoodRequest, UserProfile


class RegistrationForm(UserCreationForm):
    PUBLIC_ROLE_CHOICES = [
        ('donor', 'Food Donor'),
        ('ngo', 'NGO'),
        ('volunteer', 'Volunteer'),
    ]

    first_name = forms.CharField(max_length=80, required=True, label='Full Name')
    email = forms.EmailField(required=True)
    role = forms.ChoiceField(choices=PUBLIC_ROLE_CHOICES, required=True)
    organization_name = forms.CharField(max_length=150, required=False, label='Organization / Restaurant / NGO Name')
    phone = forms.CharField(max_length=30, required=True)
    address = forms.CharField(max_length=255, required=True)

    class Meta:
        model = User
        fields = ['username', 'first_name', 'email', 'role', 'organization_name', 'phone', 'address', 'password1', 'password2']

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field in self.fields.values():
            field.widget.attrs.update({'class': 'form-control'})

    def clean_email(self):
        email = self.cleaned_data['email'].lower()
        if User.objects.filter(email=email).exists():
            raise forms.ValidationError('An account with this email already exists.')
        return email


class ProfileUpdateForm(forms.ModelForm):
    first_name = forms.CharField(max_length=80, required=True, label='Full Name')

    class Meta:
        model = UserProfile
        fields = ['organization_name', 'phone', 'address']

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field in self.fields.values():
            field.widget.attrs.update({'class': 'form-control'})


class FoodDonationForm(forms.ModelForm):
    class Meta:
        model = FoodDonation
        fields = [
            'food_name',
            'category',
            'description',
            'quantity',
            'servings',
            'prepared_at',
            'expires_at',
            'image',
            'pickup_location',
            'donor_contact',
            'safety_notes',
        ]
        widgets = {
            'prepared_at': forms.DateTimeInput(attrs={'type': 'datetime-local'}),
            'expires_at': forms.DateTimeInput(attrs={'type': 'datetime-local'}),
            'description': forms.Textarea(attrs={'rows': 3}),
            'safety_notes': forms.Textarea(attrs={'rows': 2}),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for name, field in self.fields.items():
            css = 'form-select' if name == 'category' else 'form-control'
            field.widget.attrs.update({'class': css})

    def clean_expires_at(self):
        expires_at = self.cleaned_data['expires_at']
        if expires_at <= timezone.now():
            raise forms.ValidationError('Expiry time must be in the future.')
        return expires_at


class FoodRequestForm(forms.ModelForm):
    class Meta:
        model = FoodRequest
        fields = ['delivery_location', 'notes']
        widgets = {
            'notes': forms.Textarea(attrs={'rows': 2, 'placeholder': 'Optional pickup instructions or container notes'}),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field in self.fields.values():
            field.widget.attrs.update({'class': 'form-control'})
