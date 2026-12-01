from django.contrib import messages
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.decorators import login_required
from django.contrib.auth.models import User
from django.db.models import Q, Sum
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone

from .forms import FoodDonationForm, FoodRequestForm, ProfileUpdateForm, RegistrationForm
from .models import (
    DonationHistory,
    FoodDonation,
    FoodRequest,
    Notification,
    UserProfile,
    VolunteerAssignment,
)


def get_user_role(user):
    if user.is_superuser or user.is_staff:
        return 'admin'
    if hasattr(user, 'profile'):
        return user.profile.role
    return 'donor'


def create_notification(user, title, message):
    Notification.objects.create(user=user, title=title, message=message)


def log_history(donation, food_request, actor, action, status_snapshot, notes=''):
    DonationHistory.objects.create(
        donation=donation,
        food_request=food_request,
        actor=actor,
        action=action,
        status_snapshot=status_snapshot,
        notes=notes,
    )


def home(request):
    now = timezone.now()
    active_donations = FoodDonation.objects.filter(status='Available', expires_at__gt=now)[:3]
    stats = {
        'meals_served': FoodDonation.objects.exclude(status='Cancelled').aggregate(total=Sum('servings'))['total'] or 0,
        'active_listings': FoodDonation.objects.filter(status='Available', expires_at__gt=now).count(),
        'total_ngos': UserProfile.objects.filter(role='ngo').count(),
        'completed_donations': FoodDonation.objects.filter(status='Completed').count(),
    }
    return render(request, 'home.html', {'active_donations': active_donations, 'stats': stats})


def register_view(request):
    if request.user.is_authenticated:
        return redirect('role_redirect')
    if request.method == 'POST':
        form = RegistrationForm(request.POST)
        if form.is_valid():
            user = form.save(commit=False)
            user.first_name = form.cleaned_data['first_name']
            user.email = form.cleaned_data['email']
            user.save()
            UserProfile.objects.create(
                user=user,
                role=form.cleaned_data['role'],
                organization_name=form.cleaned_data.get('organization_name') or user.first_name,
                phone=form.cleaned_data['phone'],
                address=form.cleaned_data['address'],
            )
            login(request, user)
            messages.success(request, 'Account created successfully!')
            return redirect('role_redirect')
    else:
        form = RegistrationForm()
    return render(request, 'register.html', {'form': form})


def login_view(request):
    if request.user.is_authenticated:
        return redirect('role_redirect')
    if request.method == 'POST':
        username = request.POST.get('username', '').strip()
        password = request.POST.get('password', '')
        user = authenticate(request, username=username, password=password)
        if user is not None:
            login(request, user)
            messages.success(request, f'Welcome back, {user.first_name or user.username}!')
            return redirect('role_redirect')
        messages.error(request, 'Invalid username or password.')
    return render(request, 'login.html')


def logout_view(request):
    logout(request)
    messages.info(request, 'You have been logged out.')
    return redirect('home')


@login_required
def role_redirect(request):
    role = get_user_role(request.user)
    if role == 'admin':
        return redirect('admin_dashboard')
    if role == 'ngo':
        return redirect('ngo_dashboard')
    if role == 'volunteer':
        return redirect('volunteer_dashboard')
    return redirect('donor_dashboard')


@login_required
def profile_view(request):
    profile, _ = UserProfile.objects.get_or_create(
        user=request.user,
        defaults={'role': get_user_role(request.user), 'phone': '', 'address': ''},
    )
    if request.method == 'POST':
        form = ProfileUpdateForm(request.POST, instance=profile)
        if form.is_valid():
            request.user.first_name = form.cleaned_data['first_name']
            request.user.save()
            form.save()
            messages.success(request, 'Profile updated successfully.')
            return redirect('profile')
    else:
        form = ProfileUpdateForm(instance=profile, initial={'first_name': request.user.first_name})
    return render(request, 'profile.html', {'form': form, 'profile': profile})


@login_required
def donate_food(request):
    role = get_user_role(request.user)
    if role not in ('donor', 'admin'):
        messages.error(request, 'Only Food Donor accounts can submit food donations.')
        return redirect('role_redirect')

    if request.method == 'POST':
        form = FoodDonationForm(request.POST, request.FILES)
        if form.is_valid():
            donation = form.save(commit=False)
            donation.donor = request.user
            donation.save()
            log_history(donation, None, request.user, 'Donation Listed', 'Available', f'Listed {donation.servings} servings.')
            create_notification(request.user, 'Donation Published', f'"{donation.food_name}" is now live for NGOs.')
            messages.success(request, 'Food donation submitted successfully!')
            return redirect('donor_dashboard')
    else:
        profile = getattr(request.user, 'profile', None)
        form = FoodDonationForm(initial={
            'pickup_location': profile.address if profile else '',
            'donor_contact': profile.phone if profile else '',
        })
    return render(request, 'donate_food.html', {'form': form})


def available_food(request):
    now = timezone.now()
    search = request.GET.get('search', '').strip()
    category = request.GET.get('category', '').strip()

    donations = FoodDonation.objects.filter(status='Available', expires_at__gt=now)
    if search:
        donations = donations.filter(
            Q(food_name__icontains=search) | Q(description__icontains=search) | Q(pickup_location__icontains=search)
        )
    if category and category != 'All':
        donations = donations.filter(category=category)

    categories = ['All'] + [c[0] for c in FoodDonation.CATEGORY_CHOICES]
    return render(request, 'available_food.html', {
        'donations': donations,
        'categories': categories,
        'selected_category': category or 'All',
        'search': search,
    })


def food_detail(request, pk):
    donation = get_object_or_404(FoodDonation, pk=pk)
    form = FoodRequestForm()

    if request.method == 'POST':
        if not request.user.is_authenticated or get_user_role(request.user) != 'ngo':
            messages.error(request, 'Please log in with an NGO account to request food.')
            return redirect('login')
        if donation.status != 'Available' or donation.is_expired:
            messages.error(request, 'This food listing is no longer available.')
            return redirect('available_food')
        if FoodRequest.objects.filter(donation=donation, ngo=request.user).exclude(status='Rejected').exists():
            messages.warning(request, 'You have already requested this food donation.')
            return redirect('ngo_dashboard')

        form = FoodRequestForm(request.POST)
        if form.is_valid():
            req = form.save(commit=False)
            req.donation = donation
            req.ngo = request.user
            req.save()
            log_history(donation, req, request.user, 'NGO Requested Food', 'Pending', req.notes)
            create_notification(donation.donor, 'New Food Request', f'An NGO requested "{donation.food_name}".')
            messages.success(request, 'Food request submitted! Track status in your NGO Dashboard.')
            return redirect('ngo_dashboard')

    return render(request, 'food_detail.html', {'donation': donation, 'form': form})


@login_required
def donor_dashboard(request):
    if get_user_role(request.user) not in ('donor', 'admin'):
        return redirect('role_redirect')
    donations = FoodDonation.objects.filter(donor=request.user)
    incoming_requests = FoodRequest.objects.filter(donation__donor=request.user).select_related('donation', 'ngo')
    return render(request, 'donor_dashboard.html', {
        'donations': donations,
        'incoming_requests': incoming_requests,
    })


@login_required
def donor_decision(request, pk):
    food_request = get_object_or_404(FoodRequest, pk=pk)
    if food_request.donation.donor != request.user and get_user_role(request.user) != 'admin':
        messages.error(request, 'Unauthorized action.')
        return redirect('role_redirect')

    decision = request.POST.get('decision')
    if decision in ('Accepted', 'Rejected') and request.method == 'POST':
        food_request.status = decision
        food_request.save()
        if decision == 'Accepted':
            food_request.donation.status = 'Requested'
            food_request.donation.save()
            create_notification(food_request.ngo, 'Request Accepted', f'Your request for "{food_request.donation.food_name}" was accepted.')
        else:
            create_notification(food_request.ngo, 'Request Declined', f'Your request for "{food_request.donation.food_name}" was declined.')
        log_history(food_request.donation, food_request, request.user, f'Request {decision}', decision)
        messages.success(request, f'Request marked as {decision}.')
    return redirect('donor_dashboard')


@login_required
def cancel_donation(request, pk):
    donation = get_object_or_404(FoodDonation, pk=pk)
    if donation.donor == request.user or get_user_role(request.user) == 'admin':
        donation.status = 'Cancelled'
        donation.save()
        log_history(donation, None, request.user, 'Donation Cancelled', 'Cancelled')
        messages.info(request, 'Donation listing cancelled.')
    return redirect('donor_dashboard')


@login_required
def ngo_dashboard(request):
    if get_user_role(request.user) not in ('ngo', 'admin'):
        return redirect('role_redirect')
    my_requests = FoodRequest.objects.filter(ngo=request.user).select_related('donation', 'donation__donor')
    available = FoodDonation.objects.filter(status='Available', expires_at__gt=timezone.now())[:6]
    return render(request, 'ngo_dashboard.html', {'my_requests': my_requests, 'available': available})


@login_required
def volunteer_dashboard(request):
    if get_user_role(request.user) not in ('volunteer', 'admin'):
        return redirect('role_redirect')
    open_pickups = FoodRequest.objects.filter(status='Accepted', assignment__isnull=True).select_related('donation', 'ngo')
    my_assignments = VolunteerAssignment.objects.filter(volunteer=request.user).select_related('food_request', 'food_request__donation', 'food_request__ngo')
    return render(request, 'volunteer_dashboard.html', {
        'open_pickups': open_pickups,
        'my_assignments': my_assignments,
    })


@login_required
def claim_pickup(request, pk):
    if get_user_role(request.user) not in ('volunteer', 'admin'):
        return redirect('role_redirect')
    food_request = get_object_or_404(FoodRequest, pk=pk, status='Accepted')
    if hasattr(food_request, 'assignment'):
        messages.warning(request, 'This pickup has already been claimed.')
        return redirect('volunteer_dashboard')

    VolunteerAssignment.objects.create(food_request=food_request, volunteer=request.user)
    food_request.status = 'Volunteer Assigned'
    food_request.save()
    food_request.donation.status = 'Assigned'
    food_request.donation.save()
    log_history(food_request.donation, food_request, request.user, 'Volunteer Claimed Pickup', 'Volunteer Assigned')
    create_notification(food_request.ngo, 'Volunteer Assigned', f'{request.user.username} is picking up "{food_request.donation.food_name}".')
    messages.success(request, 'Pickup assignment claimed!')
    return redirect('volunteer_dashboard')


@login_required
def update_request_status(request, pk):
    food_request = get_object_or_404(FoodRequest, pk=pk)
    new_status = request.POST.get('status')
    valid_statuses = dict(FoodRequest.STATUS_CHOICES).keys()
    if request.method == 'POST' and new_status in valid_statuses:
        food_request.status = new_status
        food_request.save()
        if new_status == 'Completed':
            food_request.donation.status = 'Completed'
            food_request.donation.save()
        log_history(food_request.donation, food_request, request.user, 'Status Updated', new_status)
        create_notification(food_request.ngo, 'Delivery Update', f'"{food_request.donation.food_name}" is now {new_status}.')
        create_notification(food_request.donation.donor, 'Pickup Update', f'"{food_request.donation.food_name}" is now {new_status}.')
        messages.success(request, f'Status updated to {new_status}.')
    return redirect('role_redirect')


@login_required
def admin_dashboard(request):
    if get_user_role(request.user) != 'admin':
        messages.error(request, 'Administrator access required.')
        return redirect('role_redirect')

    stats = {
        'total_users': User.objects.count(),
        'total_donors': UserProfile.objects.filter(role='donor').count(),
        'total_ngos': UserProfile.objects.filter(role='ngo').count(),
        'total_volunteers': UserProfile.objects.filter(role='volunteer').count(),
        'total_donations': FoodDonation.objects.count(),
        'pending_requests': FoodRequest.objects.filter(status='Pending').count(),
        'approved_requests': FoodRequest.objects.filter(status__in=['Accepted', 'Volunteer Assigned', 'Pickup in Progress', 'Delivered']).count(),
        'completed_donations': FoodDonation.objects.filter(status='Completed').count(),
    }
    users = UserProfile.objects.select_related('user').all()
    donations = FoodDonation.objects.select_related('donor').all()
    requests_list = FoodRequest.objects.select_related('donation', 'ngo').all()
    volunteers = UserProfile.objects.filter(role='volunteer').select_related('user')

    return render(request, 'admin_dashboard.html', {
        'stats': stats,
        'users': users,
        'donations': donations,
        'requests_list': requests_list,
        'volunteers': volunteers,
        'status_choices': [s[0] for s in FoodRequest.STATUS_CHOICES],
    })


@login_required
def admin_assign_volunteer(request, pk):
    if get_user_role(request.user) != 'admin':
        return redirect('role_redirect')
    food_request = get_object_or_404(FoodRequest, pk=pk)
    volunteer_id = request.POST.get('volunteer_id')
    if volunteer_id:
        volunteer = get_object_or_404(User, pk=volunteer_id)
        VolunteerAssignment.objects.update_or_create(
            food_request=food_request,
            defaults={'volunteer': volunteer},
        )
        food_request.status = 'Volunteer Assigned'
        food_request.save()
        create_notification(volunteer, 'New Assignment', f'Admin assigned you to "{food_request.donation.food_name}".')
        log_history(food_request.donation, food_request, request.user, 'Volunteer Assigned by Admin', 'Volunteer Assigned')
        messages.success(request, f'Assigned {volunteer.username} to pickup.')
    return redirect('admin_dashboard')


@login_required
def admin_toggle_verify(request, pk):
    if get_user_role(request.user) != 'admin':
        return redirect('role_redirect')
    profile = get_object_or_404(UserProfile, pk=pk)
    profile.is_verified = not profile.is_verified
    profile.save()
    messages.success(request, 'User verification updated.')
    return redirect('admin_dashboard')


@login_required
def donation_history(request):
    role = get_user_role(request.user)
    if role == 'admin':
        logs = DonationHistory.objects.select_related('donation', 'actor').all()
    elif role == 'donor':
        logs = DonationHistory.objects.filter(donation__donor=request.user).select_related('donation', 'actor')
    elif role == 'ngo':
        logs = DonationHistory.objects.filter(food_request__ngo=request.user).select_related('donation', 'actor')
    else:
        logs = DonationHistory.objects.filter(food_request__assignment__volunteer=request.user).select_related('donation', 'actor')
    return render(request, 'donation_history.html', {'logs': logs})


@login_required
def notifications_view(request):
    notifs = Notification.objects.filter(user=request.user)
    if request.method == 'POST':
        notifs.update(is_read=True)
        return redirect('notifications')
    return render(request, 'notifications.html', {'notifications': notifs})
