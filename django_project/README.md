# Food Donation and Redistribution Website (Django Capstone Project)

A beginner-friendly **Django + SQLite + Bootstrap 5** web application that connects food donors (restaurants, hotels, event organizers, and individuals) with NGOs and volunteers to rescue and redistribute surplus food safely.

## Features
- **4 Role-Based Dashboards**: Food Donor, NGO, Volunteer, and Admin
- **Authentication & Profile Management**: Role-based registration, login/logout, secure password hashing, and profile editing
- **Food Donation Submission**: Food details, servings, preparation & expiry times, image uploads via Django `MEDIA_ROOT`, pickup location, and food safety notes
- **Available Food Search & Filter**: Search by food name/location, filter by category, automatic hiding of expired or unavailable listings, and food expiry warnings
- **7-Stage Request & Pickup Tracking**: `Pending`, `Accepted`, `Rejected`, `Volunteer Assigned`, `Pickup in Progress`, `Delivered`, `Completed`
- **Notifications & Donation History**: Automatic audit trail and user alerts across all roles

## Beginner-Friendly Setup & Run Instructions

### 1. Open Terminal in the `django_project` Folder
```bash
cd django_project
```

### 2. Create and Activate a Virtual Environment
- **Windows:**
  ```bash
  python -m venv venv
  venv\Scripts\activate
  ```
- **macOS / Linux:**
  ```bash
  python3 -m venv venv
  source venv/bin/activate
  ```

### 3. Install Dependencies
```bash
pip install -r requirements.txt
```

### 4. Apply Database Migrations (SQLite)
```bash
python manage.py makemigrations donations
python manage.py migrate
```

### 5. Create an Admin Account
```bash
python manage.py createsuperuser
```
Follow the prompts to set a username, email, and password. After logging in with this superuser account on the website, you can access `/dashboard/admin/` or `/admin/`.

### 6. Run the Development Server
```bash
python manage.py runserver
```
Open your browser and visit: **http://127.0.0.1:8000/**
