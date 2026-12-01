import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import multer from 'multer';
import dotenv from 'dotenv';
import { db, initDatabase } from './server/db.ts';
import { haversineDistanceKm, inferCoordinatesFromAddress } from './server/geo.ts';
import {
  type AuthenticatedRequest,
  createSession,
  deleteSession,
  hashPassword,
  optionalAuth,
  requireAuth,
  requireRole,
  verifyPassword,
} from './server/auth.ts';
import type { VolunteerBadge } from './src/types.ts';
const UserRole = {
  Donor: 'donor',
  NGO: 'ngo',
  Volunteer: 'volunteer',
  Admin: 'admin',
} as const;

const DonationStatus = {
  Available: 'Available',
  Requested: 'Requested',
  Assigned: 'Assigned',
  Completed: 'Completed',
  Cancelled: 'Cancelled',
} as const;

const RequestStatus = {
  Pending: 'Pending',
  Accepted: 'Accepted',
  Rejected: 'Rejected',
  VolunteerAssigned: 'Volunteer Assigned',
  PickupInProgress: 'Pickup in Progress',
  Delivered: 'Delivered',
  Completed: 'Completed',
} as const;

dotenv.config();
initDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Safe media uploads directory
const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const extMap: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const ext = extMap[file.mimetype] || '.jpg';
    cb(null, `food_${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (allowedMimeTypes.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG, WebP, or GIF images are allowed.'));
    }
  },
});

// Serve uploaded media safely
app.get('/uploads/:filename', (req, res) => {
  const filename = path.basename(req.params.filename || '');
  const resolved = path.resolve(uploadsDir, filename);
  if (!resolved.startsWith(uploadsDir + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Image not found' });
    return;
  }
  res.sendFile(resolved);
});

function addNotification(userId: number, title: string, message: string) {
  db.prepare(`
    INSERT INTO notifications (user_id, title, message)
    VALUES (?, ?, ?)
  `).run(userId, title, message);
}

function addHistory(
  donationId: number,
  requestId: number | null,
  actorId: number | null,
  action: string,
  statusSnapshot: string,
  notes: string
) {
  db.prepare(`
    INSERT INTO donation_history (donation_id, request_id, actor_id, action, status_snapshot, notes)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(donationId, requestId, actorId, action, statusSnapshot, notes);
}

function isSafeImageUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/uploads/') || url.startsWith('/src/assets/images/')) return true;
  return false;
}

// ---------- AUTH ROUTES ----------

app.get('/api/auth/status', (_req, res) => {
  const adminCount = db.prepare(`SELECT COUNT(*) as count FROM users WHERE role = 'admin'`).get() as { count: number };
  res.json({
    hasAdmin: adminCount.count > 0,
    hasEnvAdminPasscode: Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0),
  });
});

app.post('/api/auth/claim-admin', (req, res) => {
  const adminCount = db.prepare(`SELECT COUNT(*) as count FROM users WHERE role = 'admin'`).get() as { count: number };
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    res.status(403).json({ error: 'Admin access is configured via server environment passcode.' });
    return;
  }
  if (adminCount.count > 0) {
    res.status(409).json({ error: 'An admin account has already been claimed. Please sign in.' });
    return;
  }

  const { name, email, password, organization_name, phone } = req.body || {};
  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Please enter a valid admin name.' });
    return;
  }
  if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (!password || typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ error: 'Admin password must be at least 8 characters.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const pwHash = hashPassword(password);
  const result = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, organization_name, phone, address, is_verified)
    VALUES (?, ?, ?, 'admin', ?, ?, 'Platform Operations', 1)
  `).run(
    name.trim(),
    normalizedEmail,
    pwHash,
    (organization_name || 'FoodBridge Administration').toString().trim(),
    (phone || '').toString().trim()
  );

  const userId = Number(result.lastInsertRowid);
  const user = db.prepare('SELECT id, name, email, role, organization_name, phone, address, is_verified, created_at FROM users WHERE id = ?').get(userId);
  const token = createSession(userId);

  addNotification(userId, 'Admin Account Initialized', 'You have claimed primary administrator access for Food Donation and Redistribution.');
  res.status(201).json({ user, token });
});

app.post('/api/auth/register', (req, res) => {
  const { name, email, password, role, organization_name, phone, address } = req.body || {};

  const allowedPublicRoles = new Set(['donor', 'ngo', 'volunteer']);
  if (!role || !allowedPublicRoles.has(role)) {
    res.status(400).json({ error: 'Please select a valid role: Food Donor, NGO, or Volunteer.' });
    return;
  }
  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }
  if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (!password || typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  if (!phone || typeof phone !== 'string' || phone.trim().length < 6) {
    res.status(400).json({ error: 'Please provide a contact phone number.' });
    return;
  }
  if (!address || typeof address !== 'string' || address.trim().length < 4) {
    res.status(400).json({ error: 'Please provide your pickup or service address.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email is already registered.' });
    return;
  }

  const pwHash = hashPassword(password);
  const result = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, organization_name, phone, address, is_verified)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `).run(
    name.trim(),
    normalizedEmail,
    pwHash,
    role,
    (organization_name || name).toString().trim(),
    phone.trim(),
    address.trim()
  );

  const userId = Number(result.lastInsertRowid);
  const user = db.prepare('SELECT id, name, email, role, organization_name, phone, address, is_verified, created_at FROM users WHERE id = ?').get(userId);
  const token = createSession(userId);

  addNotification(userId, 'Welcome to Food Donation & Redistribution', `Your ${role.toUpperCase()} account is active and ready.`);
  res.status(201).json({ user, token });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || typeof email !== 'string' || !password || typeof password !== 'string') {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();

  const row = db.prepare(`
    SELECT id, name, email, password_hash, role, organization_name, phone, address, is_verified, created_at
    FROM users WHERE email = ?
  `).get(normalizedEmail) as (Record<string, unknown> & { id: number; password_hash: string; role: string }) | undefined;

  // Check if logging in with configured ADMIN_PASSCODE
  if (envPasscode && password === envPasscode) {
    if (row && row.role === 'admin') {
      const token = createSession(row.id);
      const { password_hash: _ph, ...user } = row;
      res.json({ user, token });
      return;
    }
    if (!row) {
      const existingAdmin = db.prepare(`SELECT id, name, email, role, organization_name, phone, address, is_verified, created_at FROM users WHERE role = 'admin' LIMIT 1`).get() as { id: number } | undefined;
      if (existingAdmin) {
        const token = createSession(existingAdmin.id);
        res.json({ user: existingAdmin, token });
        return;
      }
      const created = db.prepare(`
        INSERT INTO users (name, email, password_hash, role, organization_name, phone, address, is_verified)
        VALUES ('Platform Admin', ?, '', 'admin', 'FoodBridge Administration', '', 'Operations Center', 1)
      `).run(normalizedEmail);
      const userId = Number(created.lastInsertRowid);
      const user = db.prepare('SELECT id, name, email, role, organization_name, phone, address, is_verified, created_at FROM users WHERE id = ?').get(userId);
      const token = createSession(userId);
      res.json({ user, token });
      return;
    }
  }

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = createSession(row.id);
  const { password_hash: _ph, ...user } = row;
  res.json({ user, token });
});

app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.tokenHash) {
    deleteSession(req.tokenHash);
  }
  res.json({ success: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

app.patch('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const { name, organization_name, phone, address } = req.body || {};
  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Name must be at least 2 characters.' });
    return;
  }

  db.prepare(`
    UPDATE users
    SET name = ?, organization_name = ?, phone = ?, address = ?
    WHERE id = ?
  `).run(
    name.trim(),
    (organization_name || '').toString().trim(),
    (phone || '').toString().trim(),
    (address || '').toString().trim(),
    req.user!.id
  );

  const updated = db.prepare('SELECT id, name, email, role, organization_name, phone, address, is_verified, created_at FROM users WHERE id = ?').get(req.user!.id);
  res.json({ user: updated });
});

// ---------- PUBLIC STATS & FOOD LISTINGS ----------

app.get('/api/stats', (_req, res) => {
  const nowIso = new Date().toISOString();
  const totalDonations = (db.prepare('SELECT COUNT(*) as c FROM donations').get() as { c: number }).c;
  const activeListings = (db.prepare(`SELECT COUNT(*) as c FROM donations WHERE status = 'Available' AND expires_at > ?`).get(nowIso) as { c: number }).c;
  const completedDonations = (db.prepare(`SELECT COUNT(*) as c FROM donations WHERE status = 'Completed'`).get() as { c: number }).c;
  const mealsServedRow = db.prepare(`SELECT COALESCE(SUM(servings), 0) as s FROM donations WHERE status != 'Cancelled'`).get() as { s: number };
  const totalDonors = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'donor'`).get() as { c: number }).c;
  const totalNgos = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'ngo'`).get() as { c: number }).c;
  const totalVolunteers = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'volunteer'`).get() as { c: number }).c;

  res.json({
    total_donations: totalDonations,
    active_listings: activeListings,
    meals_served: mealsServedRow.s,
    completed_donations: completedDonations,
    total_donors: totalDonors,
    total_ngos: totalNgos,
    total_volunteers: totalVolunteers,
  });
});

app.get('/api/donations', optionalAuth, (req: AuthenticatedRequest, res) => {
  const search = (req.query.search as string | undefined)?.trim() || '';
  const category = (req.query.category as string | undefined)?.trim() || '';
  const categoriesRaw = (req.query.categories as string | undefined)?.trim() || '';
  const sort = (req.query.sort as string | undefined)?.trim() || 'expiring';
  const includeAll = req.query.all === 'true' && req.user?.role === UserRole.Admin;

  const latParam = req.query.lat !== undefined ? Number(req.query.lat) : NaN;
  const lngParam = req.query.lng !== undefined ? Number(req.query.lng) : NaN;
  const maxDistanceParam =
    req.query.maxDistanceKm !== undefined && req.query.maxDistanceKm !== ''
      ? Number(req.query.maxDistanceKm)
      : NaN;
  const hasRefCoords =
    Number.isFinite(latParam) &&
    Number.isFinite(lngParam) &&
    latParam >= -90 &&
    latParam <= 90 &&
    lngParam >= -180 &&
    lngParam <= 180;
  const hasDistanceFilter =
    hasRefCoords && Number.isFinite(maxDistanceParam) && maxDistanceParam > 0;

  const nowIso = new Date().toISOString();
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (!includeAll) {
    conditions.push(`d.status = 'Available'`);
    conditions.push(`d.expires_at > ?`);
    params.push(nowIso);
  }

  if (search) {
    const like = `%${search}%`;
    if (search.toLowerCase().includes('prepared')) {
      conditions.push(
        `(d.food_name LIKE ? OR d.description LIKE ? OR d.pickup_location LIKE ? OR d.category LIKE ? OR u.organization_name LIKE ? OR d.category = 'Cooked Meals')`
      );
      params.push(like, like, like, like, like);
    } else {
      conditions.push(
        `(d.food_name LIKE ? OR d.description LIKE ? OR d.pickup_location LIKE ? OR d.category LIKE ? OR u.organization_name LIKE ?)`
      );
      params.push(like, like, like, like, like);
    }
  }

  const categoryList = categoriesRaw
    ? categoriesRaw
        .split(',')
        .map((c) => c.trim())
        .filter((c) => c && c !== 'All')
    : category && category !== 'All'
      ? [category]
      : [];

  if (categoryList.length > 0) {
    const placeholders = categoryList.map(() => '?').join(', ');
    conditions.push(`d.category IN (${placeholders})`);
    params.push(...categoryList);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT d.*, u.name as donor_name, u.organization_name as donor_org,
      (SELECT COUNT(*) FROM requests r WHERE r.donation_id = d.id AND r.status != 'Rejected') as request_count
    FROM donations d
    JOIN users u ON u.id = d.donor_id
    ${whereClause}
    ORDER BY d.expires_at ASC, d.created_at DESC
  `).all(...params) as Array<
    Record<string, unknown> & {
      latitude?: number | null;
      longitude?: number | null;
      expires_at?: string;
      servings?: number;
    }
  >;

  let enriched = rows.map((row) => {
    const rowLat = typeof row.latitude === 'number' ? row.latitude : Number(row.latitude);
    const rowLng = typeof row.longitude === 'number' ? row.longitude : Number(row.longitude);
    let distanceKm: number | null = null;
    if (hasRefCoords && Number.isFinite(rowLat) && Number.isFinite(rowLng)) {
      distanceKm = Number(haversineDistanceKm(latParam, lngParam, rowLat, rowLng).toFixed(1));
    }
    return {
      ...row,
      distance_km: distanceKm,
    };
  });

  if (hasDistanceFilter) {
    enriched = enriched.filter(
      (item) => item.distance_km !== null && item.distance_km <= maxDistanceParam
    );
  }

  if (sort === 'nearest' && hasRefCoords) {
    enriched.sort((a, b) => {
      const da = a.distance_km ?? Number.POSITIVE_INFINITY;
      const dbVal = b.distance_km ?? Number.POSITIVE_INFINITY;
      if (da !== dbVal) return da - dbVal;
      return String(a.expires_at).localeCompare(String(b.expires_at));
    });
  } else if (sort === 'servings') {
    enriched.sort((a, b) => Number(b.servings || 0) - Number(a.servings || 0));
  }

  res.json({ donations: enriched });
});

app.get('/api/donations/:id', optionalAuth, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid donation ID.' });
    return;
  }

  const donation = db.prepare(`
    SELECT d.*, u.name as donor_name, u.organization_name as donor_org
    FROM donations d
    JOIN users u ON u.id = d.donor_id
    WHERE d.id = ?
  `).get(id);

  if (!donation) {
    res.status(404).json({ error: 'Food donation listing not found.' });
    return;
  }

  let ngoRequest = null;
  if (req.user?.role === UserRole.NGO) {
    ngoRequest = db.prepare(`
      SELECT * FROM requests WHERE donation_id = ? AND ngo_id = ? ORDER BY id DESC LIMIT 1
    `).get(id, req.user.id) || null;
  }

  res.json({ donation, ngoRequest });
});

// ---------- DONOR ROUTES ----------

app.post('/api/donations', requireAuth, requireRole(UserRole.Donor, UserRole.Admin), upload.single('image'), (req: AuthenticatedRequest, res) => {
  const {
    food_name,
    category,
    description,
    quantity,
    servings,
    prepared_at,
    expires_at,
    pickup_location,
    latitude,
    longitude,
    donor_contact,
    safety_notes,
    preset_image_url,
  } = req.body || {};

  if (!food_name || typeof food_name !== 'string' || food_name.trim().length < 2) {
    res.status(400).json({ error: 'Food name is required.' });
    return;
  }
  if (!category || typeof category !== 'string') {
    res.status(400).json({ error: 'Food category is required.' });
    return;
  }
  if (!description || typeof description !== 'string' || description.trim().length < 10) {
    res.status(400).json({ error: 'Please provide a clear food description (at least 10 characters).' });
    return;
  }
  if (!quantity || typeof quantity !== 'string') {
    res.status(400).json({ error: 'Food quantity is required.' });
    return;
  }

  const parsedServings = Number(servings);
  if (!Number.isFinite(parsedServings) || parsedServings < 1 || parsedServings > 10000) {
    res.status(400).json({ error: 'Number of servings must be between 1 and 10,000.' });
    return;
  }

  const prepDate = prepared_at ? new Date(prepared_at) : new Date();
  const expDate = expires_at ? new Date(expires_at) : null;
  if (!expDate || Number.isNaN(expDate.getTime()) || expDate.getTime() <= Date.now()) {
    res.status(400).json({ error: 'Expiry time must be a valid date and time in the future.' });
    return;
  }
  if (!pickup_location || typeof pickup_location !== 'string' || pickup_location.trim().length < 4) {
    res.status(400).json({ error: 'Pickup location is required.' });
    return;
  }
  if (!donor_contact || typeof donor_contact !== 'string' || donor_contact.trim().length < 5) {
    res.status(400).json({ error: 'Donor contact details are required.' });
    return;
  }

  const parsedLat = latitude !== undefined && latitude !== '' ? Number(latitude) : NaN;
  const parsedLng = longitude !== undefined && longitude !== '' ? Number(longitude) : NaN;
  const hasExplicitCoords =
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180;
  const resolvedCoords = hasExplicitCoords
    ? { latitude: parsedLat, longitude: parsedLng }
    : inferCoordinatesFromAddress(pickup_location.trim());

  const categoryFallbackMap: Record<string, string> = {
    'Cooked Meals': '/src/assets/images/food_cooked_meals_1795662731562.jpg',
    'Bakery & Bread': '/src/assets/images/food_bakery_bread_1795662732349.jpg',
    'Fresh Produce': '/src/assets/images/food_fresh_produce_1795662732778.jpg',
    'Packaged Groceries': '/src/assets/images/food_packaged_groceries_1795662733393.jpg',
    'Dairy & Beverages': '/src/assets/images/food_packaged_groceries_1795662733393.jpg',
  };

  let imageUrl = categoryFallbackMap[category] || '/src/assets/images/food_cooked_meals_1795662731562.jpg';
  if (req.file) {
    imageUrl = `/uploads/${req.file.filename}`;
  } else if (typeof preset_image_url === 'string' && isSafeImageUrl(preset_image_url) && preset_image_url.trim()) {
    imageUrl = preset_image_url.trim();
  }

  const result = db.prepare(`
    INSERT INTO donations (
      donor_id, food_name, category, description, quantity, servings,
      prepared_at, expires_at, image_url, pickup_location, latitude, longitude,
      donor_contact, safety_notes, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Available')
  `).run(
    req.user!.id,
    food_name.trim(),
    category.trim(),
    description.trim(),
    quantity.trim(),
    Math.round(parsedServings),
    prepDate.toISOString(),
    expDate.toISOString(),
    imageUrl,
    pickup_location.trim(),
    resolvedCoords.latitude,
    resolvedCoords.longitude,
    donor_contact.trim(),
    (safety_notes || '').toString().trim()
  );

  const donationId = Number(result.lastInsertRowid);
  addHistory(donationId, null, req.user!.id, 'Donation Created', 'Available', `Listed ${Math.round(parsedServings)} servings of ${food_name.trim()}.`);
  addNotification(req.user!.id, 'Donation Published', `"${food_name.trim()}" is now visible to verified NGOs.`);

  const created = db.prepare('SELECT * FROM donations WHERE id = ?').get(donationId);
  res.status(201).json({ donation: created });
});

app.get('/api/donor/donations', requireAuth, requireRole(UserRole.Donor, UserRole.Admin), (req: AuthenticatedRequest, res) => {
  const donations = db.prepare(`
    SELECT * FROM donations WHERE donor_id = ? ORDER BY created_at DESC
  `).all(req.user!.id);

  const requests = db.prepare(`
    SELECT r.*, d.food_name, ngo.name as ngo_name, ngo.organization_name as ngo_org, ngo.phone as ngo_phone,
           vol.name as volunteer_name, vol.phone as volunteer_phone
    FROM requests r
    JOIN donations d ON d.id = r.donation_id
    JOIN users ngo ON ngo.id = r.ngo_id
    LEFT JOIN users vol ON vol.id = r.volunteer_id
    WHERE d.donor_id = ?
    ORDER BY r.created_at DESC
  `).all(req.user!.id);

  res.json({ donations, requests });
});

app.patch('/api/donations/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM donations WHERE id = ?').get(id) as { id: number; donor_id: number; status: string; food_name: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Donation not found.' });
    return;
  }
  if (existing.donor_id !== req.user!.id && req.user!.role !== UserRole.Admin) {
    res.status(403).json({ error: 'You can only modify your own donations.' });
    return;
  }

  const { status, quantity, pickup_location, safety_notes } = req.body || {};
  const allowedStatuses = new Set(Object.values(DonationStatus));
  const nextStatus = status && allowedStatuses.has(status) ? status : existing.status;

  db.prepare(`
    UPDATE donations
    SET status = COALESCE(?, status),
        quantity = COALESCE(?, quantity),
        pickup_location = COALESCE(?, pickup_location),
        safety_notes = COALESCE(?, safety_notes)
    WHERE id = ?
  `).run(
    nextStatus,
    quantity ? String(quantity).trim() : null,
    pickup_location ? String(pickup_location).trim() : null,
    safety_notes !== undefined ? String(safety_notes).trim() : null,
    id
  );

  if (nextStatus !== existing.status) {
    addHistory(id, null, req.user!.id, `Donation Status Changed`, nextStatus, `Status updated to ${nextStatus}.`);
  }

  const updated = db.prepare('SELECT * FROM donations WHERE id = ?').get(id);
  res.json({ donation: updated });
});

app.patch('/api/requests/:id/donor-decision', requireAuth, requireRole(UserRole.Donor, UserRole.Admin), (req: AuthenticatedRequest, res) => {
  const requestId = Number(req.params.id);
  const { decision } = req.body || {};
  if (decision !== RequestStatus.Accepted && decision !== RequestStatus.Rejected) {
    res.status(400).json({ error: 'Decision must be Accepted or Rejected.' });
    return;
  }

  const reqRow = db.prepare(`
    SELECT r.*, d.donor_id, d.food_name
    FROM requests r
    JOIN donations d ON d.id = r.donation_id
    WHERE r.id = ?
  `).get(requestId) as { id: number; donation_id: number; ngo_id: number; donor_id: number; food_name: string; status: string } | undefined;

  if (!reqRow) {
    res.status(404).json({ error: 'Request not found.' });
    return;
  }
  if (reqRow.donor_id !== req.user!.id && req.user!.role !== UserRole.Admin) {
    res.status(403).json({ error: 'You are not authorized to decide on this request.' });
    return;
  }

  db.prepare(`UPDATE requests SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(decision, requestId);

  if (decision === RequestStatus.Accepted) {
    db.prepare(`UPDATE donations SET status = 'Requested' WHERE id = ?`).run(reqRow.donation_id);
    // Reject other pending requests on the same donation
    const otherPending = db.prepare(`SELECT id, ngo_id FROM requests WHERE donation_id = ? AND id != ? AND status = 'Pending'`).all(reqRow.donation_id, requestId) as { id: number; ngo_id: number }[];
    for (const other of otherPending) {
      db.prepare(`UPDATE requests SET status = 'Rejected', updated_at = datetime('now') WHERE id = ?`).run(other.id);
      addNotification(other.ngo_id, 'Request Update', `Another NGO was matched for "${reqRow.food_name}".`);
    }
    addNotification(reqRow.ngo_id, 'Food Request Accepted', `Your request for "${reqRow.food_name}" was accepted! Ready for volunteer pickup assignment.`);
  } else {
    addNotification(reqRow.ngo_id, 'Food Request Declined', `Your request for "${reqRow.food_name}" was declined by the donor.`);
  }

  addHistory(reqRow.donation_id, requestId, req.user!.id, `Request ${decision}`, decision, `Donor marked request as ${decision}.`);
  res.json({ success: true, status: decision });
});

// ---------- NGO ROUTES ----------

app.post('/api/requests', requireAuth, requireRole(UserRole.NGO, UserRole.Admin), (req: AuthenticatedRequest, res) => {
  const { donation_id, delivery_location, notes } = req.body || {};
  const donationId = Number(donation_id);
  if (!Number.isInteger(donationId) || donationId <= 0) {
    res.status(400).json({ error: 'Valid donation ID is required.' });
    return;
  }

  const donation = db.prepare('SELECT * FROM donations WHERE id = ?').get(donationId) as {
    id: number;
    donor_id: number;
    food_name: string;
    pickup_location: string;
    expires_at: string;
    status: string;
  } | undefined;

  if (!donation) {
    res.status(404).json({ error: 'Donation listing not found.' });
    return;
  }
  if (donation.status !== DonationStatus.Available) {
    res.status(409).json({ error: 'This donation is no longer available.' });
    return;
  }
  if (new Date(donation.expires_at).getTime() <= Date.now()) {
    res.status(409).json({ error: 'This donation has expired and cannot be requested.' });
    return;
  }

  const duplicate = db.prepare(`
    SELECT id FROM requests WHERE donation_id = ? AND ngo_id = ? AND status != 'Rejected'
  `).get(donationId, req.user!.id);
  if (duplicate) {
    res.status(409).json({ error: 'Your organization already has an active request for this donation.' });
    return;
  }

  const finalDelivery = (delivery_location && String(delivery_location).trim()) || req.user!.address || 'NGO Center';
  const result = db.prepare(`
    INSERT INTO requests (donation_id, ngo_id, notes, status, pickup_location, delivery_location)
    VALUES (?, ?, ?, 'Pending', ?, ?)
  `).run(
    donationId,
    req.user!.id,
    (notes || '').toString().trim(),
    donation.pickup_location,
    finalDelivery
  );

  const requestId = Number(result.lastInsertRowid);
  addHistory(donationId, requestId, req.user!.id, 'NGO Requested Food', 'Pending', `${req.user!.organization_name || req.user!.name} requested "${donation.food_name}".`);
  addNotification(donation.donor_id, 'New Food Request', `${req.user!.organization_name || req.user!.name} requested "${donation.food_name}".`);
  addNotification(req.user!.id, 'Request Submitted', `Your request for "${donation.food_name}" is pending approval.`);

  const created = db.prepare('SELECT * FROM requests WHERE id = ?').get(requestId);
  res.status(201).json({ request: created });
});

app.get('/api/ngo/requests', requireAuth, requireRole(UserRole.NGO, UserRole.Admin), (req: AuthenticatedRequest, res) => {
  const rows = db.prepare(`
    SELECT r.*, d.food_name, d.category, d.quantity, d.servings, d.expires_at, d.image_url, d.donor_contact,
           donor.name as donor_name, donor.organization_name as donor_org,
           vol.name as volunteer_name, vol.phone as volunteer_phone
    FROM requests r
    JOIN donations d ON d.id = r.donation_id
    JOIN users donor ON donor.id = d.donor_id
    LEFT JOIN users vol ON vol.id = r.volunteer_id
    WHERE r.ngo_id = ?
    ORDER BY r.created_at DESC
  `).all(req.user!.id);

  res.json({ requests: rows });
});

app.patch('/api/requests/:id/ngo-confirm', requireAuth, requireRole(UserRole.NGO, UserRole.Admin), (req: AuthenticatedRequest, res) => {
  const requestId = Number(req.params.id);
  const row = db.prepare(`
    SELECT r.*, d.donor_id, d.food_name
    FROM requests r
    JOIN donations d ON d.id = r.donation_id
    WHERE r.id = ?
  `).get(requestId) as { id: number; ngo_id: number; donation_id: number; donor_id: number; volunteer_id: number | null; food_name: string } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Request not found.' });
    return;
  }
  if (row.ngo_id !== req.user!.id && req.user!.role !== UserRole.Admin) {
    res.status(403).json({ error: 'Not authorized to confirm this receipt.' });
    return;
  }

  db.prepare(`UPDATE requests SET status = 'Completed', updated_at = datetime('now') WHERE id = ?`).run(requestId);
  db.prepare(`UPDATE donations SET status = 'Completed' WHERE id = ?`).run(row.donation_id);

  addHistory(row.donation_id, requestId, req.user!.id, 'Redistribution Completed', 'Completed', `NGO confirmed receipt of "${row.food_name}".`);
  addNotification(row.donor_id, 'Donation Completed', `"${row.food_name}" has been received by the NGO and distributed.`);
  let newlyAwardedBadges: VolunteerBadge[] = [];
  if (row.volunteer_id) {
    addNotification(row.volunteer_id, 'Assignment Completed', `Delivery of "${row.food_name}" was confirmed by the NGO.`);
    newlyAwardedBadges = evaluateAndAwardVolunteerBadges(row.volunteer_id).newly_awarded;
  }

  res.json({ success: true, status: RequestStatus.Completed, newly_awarded: newlyAwardedBadges });
});

// ---------- VOLUNTEER ROUTES ----------

app.get('/api/volunteer/assignments', requireAuth, requireRole(UserRole.Volunteer, UserRole.Admin), (req: AuthenticatedRequest, res) => {
  const availablePickups = db.prepare(`
    SELECT r.*, d.food_name, d.category, d.quantity, d.servings, d.expires_at, d.image_url, d.donor_contact,
           donor.name as donor_name, donor.organization_name as donor_org,
           ngo.name as ngo_name, ngo.organization_name as ngo_org, ngo.phone as ngo_phone
    FROM requests r
    JOIN donations d ON d.id = r.donation_id
    JOIN users donor ON donor.id = d.donor_id
    JOIN users ngo ON ngo.id = r.ngo_id
    WHERE r.status = 'Accepted' AND r.volunteer_id IS NULL
    ORDER BY d.expires_at ASC
  `).all();

  const myTasks = db.prepare(`
    SELECT r.*, d.food_name, d.category, d.quantity, d.servings, d.expires_at, d.image_url, d.donor_contact,
           donor.name as donor_name, donor.organization_name as donor_org,
           ngo.name as ngo_name, ngo.organization_name as ngo_org, ngo.phone as ngo_phone
    FROM requests r
    JOIN donations d ON d.id = r.donation_id
    JOIN users donor ON donor.id = d.donor_id
    JOIN users ngo ON ngo.id = r.ngo_id
    WHERE r.volunteer_id = ?
    ORDER BY r.updated_at DESC
  `).all(req.user!.id);

  res.json({ availablePickups, myTasks });
});

app.post('/api/volunteer/claim/:requestId', requireAuth, requireRole(UserRole.Volunteer, UserRole.Admin), (req: AuthenticatedRequest, res) => {
  const requestId = Number(req.params.requestId);
  const row = db.prepare(`
    SELECT r.*, d.donor_id, d.food_name
    FROM requests r
    JOIN donations d ON d.id = r.donation_id
    WHERE r.id = ?
  `).get(requestId) as { id: number; donation_id: number; ngo_id: number; donor_id: number; volunteer_id: number | null; status: string; food_name: string } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Pickup assignment not found.' });
    return;
  }
  if (row.volunteer_id !== null || row.status !== RequestStatus.Accepted) {
    res.status(409).json({ error: 'This pickup assignment has already been claimed.' });
    return;
  }

  db.prepare(`UPDATE requests SET volunteer_id = ?, status = 'Volunteer Assigned', updated_at = datetime('now') WHERE id = ?`).run(req.user!.id, requestId);
  db.prepare(`UPDATE donations SET status = 'Assigned' WHERE id = ?`).run(row.donation_id);

  addHistory(row.donation_id, requestId, req.user!.id, 'Volunteer Assigned', 'Volunteer Assigned', `${req.user!.name} claimed pickup for "${row.food_name}".`);
  addNotification(row.donor_id, 'Volunteer Assigned', `${req.user!.name} will pick up "${row.food_name}".`);
  addNotification(row.ngo_id, 'Volunteer Assigned', `${req.user!.name} is assigned to deliver "${row.food_name}".`);
  addNotification(req.user!.id, 'Pickup Claimed', `You claimed "${row.food_name}" for pickup and delivery.`);

  const claimedTask = db.prepare(`
    SELECT r.*, d.food_name, d.category, d.quantity, d.servings, d.expires_at, d.image_url, d.donor_contact,
           donor.name as donor_name, donor.organization_name as donor_org,
           ngo.name as ngo_name, ngo.organization_name as ngo_org, ngo.phone as ngo_phone
    FROM requests r
    JOIN donations d ON d.id = r.donation_id
    JOIN users donor ON donor.id = d.donor_id
    JOIN users ngo ON ngo.id = r.ngo_id
    WHERE r.id = ?
  `).get(requestId);

  res.json({ success: true, task: claimedTask });
});

app.patch('/api/volunteer/status/:requestId', requireAuth, requireRole(UserRole.Volunteer, UserRole.Admin), (req: AuthenticatedRequest, res) => {
  const requestId = Number(req.params.requestId);
  const { status } = req.body || {};
  const allowedVolunteerStatuses = new Set([
    RequestStatus.PickupInProgress,
    RequestStatus.Delivered,
    RequestStatus.Completed,
  ]);
  if (!allowedVolunteerStatuses.has(status)) {
    res.status(400).json({ error: 'Invalid status update for volunteer.' });
    return;
  }

  const row = db.prepare(`
    SELECT r.*, d.donor_id, d.food_name
    FROM requests r
    JOIN donations d ON d.id = r.donation_id
    WHERE r.id = ?
  `).get(requestId) as { id: number; donation_id: number; ngo_id: number; donor_id: number; volunteer_id: number | null; food_name: string } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Assignment not found.' });
    return;
  }
  if (row.volunteer_id !== req.user!.id && req.user!.role !== UserRole.Admin) {
    res.status(403).json({ error: 'You are not assigned to this pickup.' });
    return;
  }

  db.prepare(`UPDATE requests SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, requestId);
  if (status === RequestStatus.Completed) {
    db.prepare(`UPDATE donations SET status = 'Completed' WHERE id = ?`).run(row.donation_id);
  }

  addHistory(row.donation_id, requestId, req.user!.id, 'Delivery Status Updated', status, `Volunteer updated "${row.food_name}" to ${status}.`);
  addNotification(row.ngo_id, 'Delivery Update', `"${row.food_name}" status is now: ${status}.`);
  addNotification(row.donor_id, 'Pickup Update', `"${row.food_name}" status is now: ${status}.`);

  let newlyAwardedBadges: VolunteerBadge[] = [];
  if (status === RequestStatus.Delivered || status === RequestStatus.Completed) {
    const badgeTargetId = row.volunteer_id ?? req.user!.id;
    newlyAwardedBadges = evaluateAndAwardVolunteerBadges(badgeTargetId).newly_awarded;
  }

  res.json({ success: true, status, newly_awarded: newlyAwardedBadges });
});

// ---------- ADMIN ROUTES ----------

app.get('/api/admin/overview', requireAuth, requireRole(UserRole.Admin), (_req, res) => {
  const totalUsers = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  const totalDonors = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'donor'`).get() as { c: number }).c;
  const totalNgos = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'ngo'`).get() as { c: number }).c;
  const totalVolunteers = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'volunteer'`).get() as { c: number }).c;
  const totalDonations = (db.prepare('SELECT COUNT(*) as c FROM donations').get() as { c: number }).c;
  const pendingRequests = (db.prepare(`SELECT COUNT(*) as c FROM requests WHERE status = 'Pending'`).get() as { c: number }).c;
  const approvedRequests = (db.prepare(`SELECT COUNT(*) as c FROM requests WHERE status IN ('Accepted', 'Volunteer Assigned', 'Pickup in Progress', 'Delivered')`).get() as { c: number }).c;
  const completedDonations = (db.prepare(`SELECT COUNT(*) as c FROM donations WHERE status = 'Completed'`).get() as { c: number }).c;

  res.json({
    total_users: totalUsers,
    total_donors: totalDonors,
    total_ngos: totalNgos,
    total_volunteers: totalVolunteers,
    total_donations: totalDonations,
    pending_requests: pendingRequests,
    approved_requests: approvedRequests,
    completed_donations: completedDonations,
  });
});

app.get('/api/admin/users', requireAuth, requireRole(UserRole.Admin), (_req, res) => {
  const users = db.prepare(`
    SELECT id, name, email, role, organization_name, phone, address, is_verified, created_at
    FROM users
    ORDER BY created_at DESC
  `).all();
  res.json({ users });
});

app.patch('/api/admin/users/:id', requireAuth, requireRole(UserRole.Admin), (req, res) => {
  const id = Number(req.params.id);
  const { is_verified } = req.body || {};
  const verifiedVal = is_verified ? 1 : 0;
  db.prepare('UPDATE users SET is_verified = ? WHERE id = ?').run(verifiedVal, id);
  res.json({ success: true });
});

app.get('/api/admin/requests', requireAuth, requireRole(UserRole.Admin), (_req, res) => {
  const requests = db.prepare(`
    SELECT r.*, d.food_name, d.category, d.quantity, d.servings, d.expires_at,
           donor.name as donor_name, donor.organization_name as donor_org,
           ngo.name as ngo_name, ngo.organization_name as ngo_org,
           vol.name as volunteer_name
    FROM requests r
    JOIN donations d ON d.id = r.donation_id
    JOIN users donor ON donor.id = d.donor_id
    JOIN users ngo ON ngo.id = r.ngo_id
    LEFT JOIN users vol ON vol.id = r.volunteer_id
    ORDER BY r.created_at DESC
  `).all();
  res.json({ requests });
});

app.patch('/api/admin/requests/:id', requireAuth, requireRole(UserRole.Admin), (req: AuthenticatedRequest, res) => {
  const requestId = Number(req.params.id);
  const { status, volunteer_id } = req.body || {};

  const existing = db.prepare(`
    SELECT r.*, d.donor_id, d.food_name
    FROM requests r
    JOIN donations d ON d.id = r.donation_id
    WHERE r.id = ?
  `).get(requestId) as { id: number; donation_id: number; ngo_id: number; donor_id: number; volunteer_id: number | null; status: string; food_name: string } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Request not found.' });
    return;
  }

  let nextStatus = existing.status;
  if (status && Object.values(RequestStatus).includes(status)) {
    nextStatus = status;
  }

  let nextVolunteerId = existing.volunteer_id;
  if (volunteer_id !== undefined) {
    if (volunteer_id === null || volunteer_id === '') {
      nextVolunteerId = null;
    } else {
      const vol = db.prepare(`SELECT id, name FROM users WHERE id = ? AND role = 'volunteer'`).get(Number(volunteer_id)) as { id: number; name: string } | undefined;
      if (!vol) {
        res.status(400).json({ error: 'Selected volunteer does not exist.' });
        return;
      }
      nextVolunteerId = vol.id;
      if (nextStatus === RequestStatus.Accepted || nextStatus === RequestStatus.Pending) {
        nextStatus = RequestStatus.VolunteerAssigned;
      }
      addNotification(vol.id, 'New Pickup Assignment', `Admin assigned you to pick up "${existing.food_name}".`);
    }
  }

  db.prepare(`
    UPDATE requests SET status = ?, volunteer_id = ?, updated_at = datetime('now') WHERE id = ?
  `).run(nextStatus, nextVolunteerId, requestId);

  if (nextStatus === RequestStatus.Accepted) {
    db.prepare(`UPDATE donations SET status = 'Requested' WHERE id = ?`).run(existing.donation_id);
  } else if (nextStatus === RequestStatus.VolunteerAssigned || nextStatus === RequestStatus.PickupInProgress) {
    db.prepare(`UPDATE donations SET status = 'Assigned' WHERE id = ?`).run(existing.donation_id);
  } else if (nextStatus === RequestStatus.Completed) {
    db.prepare(`UPDATE donations SET status = 'Completed' WHERE id = ?`).run(existing.donation_id);
  }

  addHistory(existing.donation_id, requestId, req.user!.id, 'Admin Updated Request', nextStatus, `Admin updated "${existing.food_name}" request to ${nextStatus}.`);
  addNotification(existing.ngo_id, 'Request Status Updated', `Admin updated your request for "${existing.food_name}" to: ${nextStatus}.`);
  addNotification(existing.donor_id, 'Donation Request Update', `Admin updated request for "${existing.food_name}" to: ${nextStatus}.`);

  if (nextVolunteerId && (nextStatus === RequestStatus.Delivered || nextStatus === RequestStatus.Completed)) {
    evaluateAndAwardVolunteerBadges(nextVolunteerId);
  }

  res.json({ success: true });
});

app.delete('/api/admin/donations/:id', requireAuth, requireRole(UserRole.Admin), (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM donations WHERE id = ?').run(id);
  res.json({ success: true });
});

// ---------- NOTIFICATIONS & HISTORY ----------

app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const notifications = db.prepare(`
    SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30
  `).all(req.user!.id);
  const unreadRow = db.prepare(`SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0`).get(req.user!.id) as { c: number };
  res.json({ notifications, unreadCount: unreadRow.c });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(id, req.user!.id);
  res.json({ success: true });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ success: true });
});

app.get('/api/history', requireAuth, (req: AuthenticatedRequest, res) => {
  let rows;
  if (req.user!.role === UserRole.Admin) {
    rows = db.prepare(`
      SELECT h.*, d.food_name, d.servings, u.name as actor_name,
             donor.organization_name as donor_name,
             ngo.organization_name as ngo_org
      FROM donation_history h
      JOIN donations d ON d.id = h.donation_id
      JOIN users donor ON donor.id = d.donor_id
      LEFT JOIN requests r ON r.id = h.request_id
      LEFT JOIN users ngo ON ngo.id = r.ngo_id
      LEFT JOIN users u ON u.id = h.actor_id
      ORDER BY h.created_at DESC
      LIMIT 100
    `).all();
  } else if (req.user!.role === UserRole.Donor) {
    rows = db.prepare(`
      SELECT h.*, d.food_name, d.servings, u.name as actor_name,
             donor.organization_name as donor_name,
             ngo.organization_name as ngo_org
      FROM donation_history h
      JOIN donations d ON d.id = h.donation_id
      JOIN users donor ON donor.id = d.donor_id
      LEFT JOIN requests r ON r.id = h.request_id
      LEFT JOIN users ngo ON ngo.id = r.ngo_id
      LEFT JOIN users u ON u.id = h.actor_id
      WHERE d.donor_id = ?
      ORDER BY h.created_at DESC
      LIMIT 100
    `).all(req.user!.id);
  } else if (req.user!.role === UserRole.NGO) {
    rows = db.prepare(`
      SELECT h.*, d.food_name, d.servings, u.name as actor_name,
             donor.organization_name as donor_name,
             ngo.organization_name as ngo_org
      FROM donation_history h
      JOIN donations d ON d.id = h.donation_id
      JOIN users donor ON donor.id = d.donor_id
      JOIN requests r ON r.id = h.request_id
      JOIN users ngo ON ngo.id = r.ngo_id
      LEFT JOIN users u ON u.id = h.actor_id
      WHERE r.ngo_id = ?
      ORDER BY h.created_at DESC
      LIMIT 100
    `).all(req.user!.id);
  } else {
    rows = db.prepare(`
      SELECT h.*, d.food_name, d.servings, u.name as actor_name,
             donor.organization_name as donor_name,
             ngo.organization_name as ngo_org
      FROM donation_history h
      JOIN donations d ON d.id = h.donation_id
      JOIN users donor ON donor.id = d.donor_id
      JOIN requests r ON r.id = h.request_id
      JOIN users ngo ON ngo.id = r.ngo_id
      LEFT JOIN users u ON u.id = h.actor_id
      WHERE r.volunteer_id = ?
      ORDER BY h.created_at DESC
      LIMIT 100
    `).all(req.user!.id);
  }

  res.json({ history: rows });
});

function estimatePoundsFromQuantity(quantity: string, servings: number): number {
  const match = (quantity || '').match(/(\d+(?:\.\d+)?)\s*(kg|kilos?|kilograms?|lbs?|pounds?)\b/i);
  if (match) {
    const val = Number(match[1]);
    const unit = match[2].toLowerCase();
    if (Number.isFinite(val) && val > 0) {
      if (unit.startsWith('kg') || unit.startsWith('kilo')) {
        return Number((val * 2.20462).toFixed(1));
      }
      return Number(val.toFixed(1));
    }
  }
  return Number((Math.max(0, Number(servings || 0)) * 1.2).toFixed(1));
}

app.get('/api/impact', requireAuth, (req: AuthenticatedRequest, res) => {
  type ImpactRow = {
    id: number;
    category: string;
    quantity: string;
    servings: number;
    status: string;
    created_at: string;
  };

  let records: ImpactRow[] = [];
  if (req.user!.role === UserRole.Admin) {
    records = db.prepare(`
      SELECT id, category, quantity, servings, status, created_at
      FROM donations
      WHERE status != 'Cancelled'
      ORDER BY created_at ASC
    `).all() as ImpactRow[];
  } else if (req.user!.role === UserRole.Donor) {
    records = db.prepare(`
      SELECT id, category, quantity, servings, status, created_at
      FROM donations
      WHERE donor_id = ? AND status != 'Cancelled'
      ORDER BY created_at ASC
    `).all(req.user!.id) as ImpactRow[];
  } else if (req.user!.role === UserRole.NGO) {
    records = db.prepare(`
      SELECT d.id, d.category, d.quantity, d.servings, r.status, r.created_at
      FROM requests r
      JOIN donations d ON d.id = r.donation_id
      WHERE r.ngo_id = ? AND r.status != 'Rejected'
      ORDER BY r.created_at ASC
    `).all(req.user!.id) as ImpactRow[];
  } else {
    records = db.prepare(`
      SELECT d.id, d.category, d.quantity, d.servings, r.status, r.created_at
      FROM requests r
      JOIN donations d ON d.id = r.donation_id
      WHERE r.volunteer_id = ?
      ORDER BY r.created_at ASC
    `).all(req.user!.id) as ImpactRow[];
  }

  let totalPounds = 0;
  let completedPounds = 0;
  let activePipelinePounds = 0;
  let totalServings = 0;
  let completedRescues = 0;
  let activeRescues = 0;

  const categoriesOrder = [
    'Cooked Meals',
    'Fresh Produce',
    'Bakery & Bread',
    'Packaged Groceries',
    'Dairy & Beverages',
  ];
  const categoryMap = new Map<
    string,
    { pounds: number; co2Kg: number; servings: number; count: number }
  >();
  for (const cat of categoriesOrder) {
    categoryMap.set(cat, { pounds: 0, co2Kg: 0, servings: 0, count: 0 });
  }

  // Trailing 6 months timeline buckets
  const now = new Date();
  const monthBuckets: Array<{ key: string; label: string; pounds: number; co2Kg: number; servings: number }> = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
    monthBuckets.push({ key, label, pounds: 0, co2Kg: 0, servings: 0 });
  }
  const monthMap = new Map(monthBuckets.map((b) => [b.key, b]));

  for (const row of records) {
    const lbs = estimatePoundsFromQuantity(row.quantity, row.servings);
    const co2Kg = Number((lbs * 1.72).toFixed(1));
    const servingsNum = Number(row.servings || 0);
    const isCompleted = row.status === 'Completed' || row.status === 'Delivered';

    totalPounds += lbs;
    totalServings += servingsNum;
    if (isCompleted) {
      completedPounds += lbs;
      completedRescues += 1;
    } else {
      activePipelinePounds += lbs;
      activeRescues += 1;
    }

    const catEntry = categoryMap.get(row.category) || { pounds: 0, co2Kg: 0, servings: 0, count: 0 };
    catEntry.pounds = Number((catEntry.pounds + lbs).toFixed(1));
    catEntry.co2Kg = Number((catEntry.co2Kg + co2Kg).toFixed(1));
    catEntry.servings += servingsNum;
    catEntry.count += 1;
    categoryMap.set(row.category, catEntry);

    const parsedDate = new Date(row.created_at.includes('T') ? row.created_at : `${row.created_at}Z`);
    const monthKey = !Number.isNaN(parsedDate.getTime())
      ? `${parsedDate.getUTCFullYear()}-${String(parsedDate.getUTCMonth() + 1).padStart(2, '0')}`
      : monthBuckets[monthBuckets.length - 1].key;
    const bucket = monthMap.get(monthKey) || monthBuckets[monthBuckets.length - 1];
    bucket.pounds = Number((bucket.pounds + lbs).toFixed(1));
    bucket.co2Kg = Number((bucket.co2Kg + co2Kg).toFixed(1));
    bucket.servings += servingsNum;
  }

  const roundedTotalPounds = Number(totalPounds.toFixed(1));
  const roundedCompletedPounds = Number(completedPounds.toFixed(1));
  const roundedPipelinePounds = Number(activePipelinePounds.toFixed(1));

  res.json({
    role: req.user!.role,
    summary: {
      total_pounds_rescued: roundedTotalPounds,
      completed_pounds_rescued: roundedCompletedPounds,
      active_pounds_pipeline: roundedPipelinePounds,
      co2_kg_prevented: Number((roundedTotalPounds * 1.72).toFixed(1)),
      co2_lbs_prevented: Number((roundedTotalPounds * 3.8).toFixed(1)),
      total_servings: totalServings,
      completed_rescues: completedRescues,
      active_rescues: activeRescues,
    },
    by_category: Array.from(categoryMap.entries()).map(([category, vals]) => ({
      category,
      pounds_rescued: vals.pounds,
      co2_kg_prevented: vals.co2Kg,
      servings: vals.servings,
      listings_count: vals.count,
    })),
    timeline: monthBuckets.map((b) => ({
      period: b.label,
      pounds_rescued: b.pounds,
      co2_kg_prevented: b.co2Kg,
      servings: b.servings,
    })),
  });
});

app.get('/api/volunteers/leaderboard', requireAuth, (req: AuthenticatedRequest, res) => {
  type VolunteerRow = {
    id: number;
    name: string;
    organization_name: string;
  };
  type VolunteerDeliveryRow = {
    volunteer_id: number;
    status: string;
    quantity: string;
    servings: number;
  };

  const volunteers = db.prepare(`
    SELECT id, name, organization_name
    FROM users
    WHERE role = 'volunteer' AND is_verified = 1
  `).all() as VolunteerRow[];

  const deliveries = db.prepare(`
    SELECT r.volunteer_id, r.status, d.quantity, d.servings
    FROM requests r
    JOIN donations d ON d.id = r.donation_id
    WHERE r.volunteer_id IS NOT NULL AND r.status != 'Rejected'
  `).all() as VolunteerDeliveryRow[];

  const aggMap = new Map<
    number,
    {
      poundsRescued: number;
      activePounds: number;
      completedDeliveries: number;
      activeDeliveries: number;
      totalServings: number;
    }
  >();

  for (const v of volunteers) {
    aggMap.set(v.id, {
      poundsRescued: 0,
      activePounds: 0,
      completedDeliveries: 0,
      activeDeliveries: 0,
      totalServings: 0,
    });
  }

  for (const del of deliveries) {
    const entry = aggMap.get(del.volunteer_id);
    if (!entry) continue;
    const lbs = estimatePoundsFromQuantity(del.quantity, del.servings);
    const isCompleted = del.status === 'Completed' || del.status === 'Delivered';
    if (isCompleted) {
      entry.poundsRescued = Number((entry.poundsRescued + lbs).toFixed(1));
      entry.completedDeliveries += 1;
      entry.totalServings += Number(del.servings || 0);
    } else {
      entry.activePounds = Number((entry.activePounds + lbs).toFixed(1));
      entry.activeDeliveries += 1;
    }
  }

  const ranked = volunteers
    .map((v) => {
      const stats = aggMap.get(v.id)!;
      return {
        id: v.id,
        name: v.name,
        organization_name: v.organization_name,
        pounds_rescued: stats.poundsRescued,
        active_pounds: stats.activePounds,
        co2_kg_prevented: Number((stats.poundsRescued * 1.72).toFixed(1)),
        completed_deliveries: stats.completedDeliveries,
        active_deliveries: stats.activeDeliveries,
        total_servings: stats.totalServings,
        is_current_user: v.id === req.user!.id,
      };
    })
    .sort((a, b) => {
      if (b.pounds_rescued !== a.pounds_rescued) return b.pounds_rescued - a.pounds_rescued;
      if (b.completed_deliveries !== a.completed_deliveries) {
        return b.completed_deliveries - a.completed_deliveries;
      }
      if (b.total_servings !== a.total_servings) return b.total_servings - a.total_servings;
      return a.id - b.id;
    })
    .map((entry, idx) => ({
      rank: idx + 1,
      ...entry,
    }));

  const currentUserEntry = ranked.find((entry) => entry.is_current_user) || null;

  res.json({
    champions: ranked.slice(0, 10),
    current_user_entry: currentUserEntry,
    total_volunteers: ranked.length,
  });
});

function parseSqliteOrIsoDate(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

function evaluateAndAwardVolunteerBadges(volunteerId: number): {
  badges: VolunteerBadge[];
  earned_count: number;
  total_count: number;
  newly_awarded: VolunteerBadge[];
} {
  type CompletedRescueRow = {
    quantity: string;
    servings: number;
    expires_at: string;
    request_created_at: string;
    request_updated_at: string;
  };

  const completedRows = db.prepare(`
    SELECT d.quantity, d.servings, d.expires_at, r.created_at as request_created_at, r.updated_at as request_updated_at
    FROM requests r
    JOIN donations d ON d.id = r.donation_id
    WHERE r.volunteer_id = ? AND r.status IN ('Delivered', 'Completed')
  `).all(volunteerId) as CompletedRescueRow[];

  let totalPoundsRescued = 0;
  let completedDeliveries = 0;
  let morningRescues = 0;
  let rapidRescues = 0;

  for (const row of completedRows) {
    completedDeliveries += 1;
    totalPoundsRescued += estimatePoundsFromQuantity(row.quantity, row.servings);

    const completedAt = parseSqliteOrIsoDate(row.request_updated_at) || parseSqliteOrIsoDate(row.request_created_at);
    if (completedAt) {
      const localHour = completedAt.getHours();
      if (localHour >= 5 && localHour < 11) {
        morningRescues += 1;
      }
    }

    const expiresAt = parseSqliteOrIsoDate(row.expires_at);
    const createdAt = parseSqliteOrIsoDate(row.request_created_at);
    if (expiresAt && createdAt) {
      const windowMs = expiresAt.getTime() - createdAt.getTime();
      if (windowMs <= 24 * 3600 * 1000) {
        rapidRescues += 1;
      }
    }
  }

  const roundedPounds = Number(totalPoundsRescued.toFixed(1));

  const existingRows = db.prepare(`
    SELECT badge_id, awarded_at FROM volunteer_badges WHERE user_id = ?
  `).all(volunteerId) as Array<{ badge_id: string; awarded_at: string }>;
  const existingMap = new Map(existingRows.map((r) => [r.badge_id, r.awarded_at]));

  const insertBadgeStmt = db.prepare(`
    INSERT OR IGNORE INTO volunteer_badges (user_id, badge_id) VALUES (?, ?)
  `);
  const fetchAwardedAtStmt = db.prepare(`
    SELECT awarded_at FROM volunteer_badges WHERE user_id = ? AND badge_id = ?
  `);

  const badgeCatalog: Array<{
    id: string;
    name: string;
    description: string;
    category: 'weight' | 'timing' | 'consistency';
    qualified: boolean;
    progress_current: number;
    progress_target: number;
    progress_label: string;
  }> = [
    {
      id: 'first_rescue',
      name: 'First Rescue',
      description: 'Completed your very first surplus food pickup and delivery.',
      category: 'consistency',
      qualified: completedDeliveries >= 1,
      progress_current: Math.min(1, completedDeliveries),
      progress_target: 1,
      progress_label: `${Math.min(1, completedDeliveries)} / 1 delivery`,
    },
    {
      id: 'early_bird',
      name: 'Early Bird',
      description: 'Completed a morning food rescue run between 5:00 AM and 11:00 AM.',
      category: 'timing',
      qualified: morningRescues >= 1,
      progress_current: Math.min(1, morningRescues),
      progress_target: 1,
      progress_label: `${Math.min(1, morningRescues)} / 1 morning rescue`,
    },
    {
      id: '100lb_hero',
      name: '100lb Hero',
      description: 'Rescued and delivered at least 100 cumulative pounds of surplus food.',
      category: 'weight',
      qualified: roundedPounds >= 100,
      progress_current: Math.min(100, roundedPounds),
      progress_target: 100,
      progress_label: `${Math.min(100, roundedPounds)} / 100 lbs`,
    },
    {
      id: 'rapid_responder',
      name: 'Rapid Responder',
      description: 'Rescued a time-sensitive donation expiring within 24 hours.',
      category: 'timing',
      qualified: rapidRescues >= 1,
      progress_current: Math.min(1, rapidRescues),
      progress_target: 1,
      progress_label: `${Math.min(1, rapidRescues)} / 1 <24h rescue`,
    },
    {
      id: 'five_deliveries',
      name: 'Neighborhood Courier',
      description: 'Completed 5 verified food rescue deliveries to partner shelters.',
      category: 'consistency',
      qualified: completedDeliveries >= 5,
      progress_current: Math.min(5, completedDeliveries),
      progress_target: 5,
      progress_label: `${Math.min(5, completedDeliveries)} / 5 deliveries`,
    },
    {
      id: '250lb_guardian',
      name: '250lb Harvest Guardian',
      description: 'Achieved 250+ cumulative pounds of surplus food safely redistributed.',
      category: 'weight',
      qualified: roundedPounds >= 250,
      progress_current: Math.min(250, roundedPounds),
      progress_target: 250,
      progress_label: `${Math.min(250, roundedPounds)} / 250 lbs`,
    },
  ];

  const newlyAwarded: VolunteerBadge[] = [];
  const badges: VolunteerBadge[] = [];

  for (const def of badgeCatalog) {
    let awardedAt = existingMap.get(def.id) || null;
    let earned = Boolean(awardedAt) || def.qualified;

    if (earned && !awardedAt) {
      const insertRes = insertBadgeStmt.run(volunteerId, def.id);
      const row = fetchAwardedAtStmt.get(volunteerId, def.id) as { awarded_at: string } | undefined;
      awardedAt = row?.awarded_at || new Date().toISOString();

      if (insertRes.changes > 0) {
        addNotification(
          volunteerId,
          `Badge Unlocked: ${def.name}`,
          def.description
        );
        newlyAwarded.push({
          id: def.id,
          name: def.name,
          description: def.description,
          category: def.category,
          earned: true,
          awarded_at: awardedAt,
          progress_current: def.progress_target,
          progress_target: def.progress_target,
          progress_label: def.progress_label,
        });
      }
    }

    badges.push({
      id: def.id,
      name: def.name,
      description: def.description,
      category: def.category,
      earned,
      awarded_at: awardedAt,
      progress_current: earned ? def.progress_target : def.progress_current,
      progress_target: def.progress_target,
      progress_label: def.progress_label,
    });
  }

  return {
    badges,
    earned_count: badges.filter((b) => b.earned).length,
    total_count: badges.length,
    newly_awarded: newlyAwarded,
  };
}

app.get('/api/volunteer/badges', requireAuth, requireRole(UserRole.Volunteer, UserRole.Admin), (req: AuthenticatedRequest, res) => {
  const result = evaluateAndAwardVolunteerBadges(req.user!.id);
  res.json({
    badges: result.badges,
    earned_count: result.earned_count,
    total_count: result.total_count,
  });
});

app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Error handler for multer & JSON
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(400).json({ error: err.message || 'Bad request.' });
});

async function startServer() {
  const distDir = path.resolve(process.cwd(), 'dist');
  const isRunningUnderTsx = process.execArgv.some((arg) => arg.includes('tsx'));
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (!isRunningUnderTsx && fs.existsSync(path.join(distDir, 'index.html')));

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Food Donation & Redistribution server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
