import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { inferCoordinatesFromAddress } from './geo.ts';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'food_redistribution.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('donor', 'ngo', 'volunteer', 'admin')),
      organization_name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      is_verified INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS donations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      donor_id INTEGER NOT NULL,
      food_name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      quantity TEXT NOT NULL,
      servings INTEGER NOT NULL,
      prepared_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      pickup_location TEXT NOT NULL,
      donor_contact TEXT NOT NULL,
      safety_notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Available',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (donor_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      donation_id INTEGER NOT NULL,
      ngo_id INTEGER NOT NULL,
      volunteer_id INTEGER,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending',
      pickup_location TEXT NOT NULL,
      delivery_location TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (donation_id) REFERENCES donations(id) ON DELETE CASCADE,
      FOREIGN KEY (ngo_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (volunteer_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS donation_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      donation_id INTEGER NOT NULL,
      request_id INTEGER,
      actor_id INTEGER,
      action TEXT NOT NULL,
      status_snapshot TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (donation_id) REFERENCES donations(id) ON DELETE CASCADE,
      FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE SET NULL,
      FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS volunteer_badges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      badge_id TEXT NOT NULL,
      awarded_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, badge_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_donations_status_expires ON donations(status, expires_at);
    CREATE INDEX IF NOT EXISTS idx_requests_ngo ON requests(ngo_id, status);
    CREATE INDEX IF NOT EXISTS idx_requests_volunteer ON requests(volunteer_id, status);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_volunteer_badges_user ON volunteer_badges(user_id);
  `);

  ensureDonationCoordinateColumns();
  backfillMissingCoordinates();
  seedInitialShowcaseData();
  seedCommunityChampionsShowcase();
}

function ensureDonationCoordinateColumns() {
  const columns = db.prepare('PRAGMA table_info(donations)').all() as Array<{ name: string }>;
  const colNames = new Set(columns.map((c) => c.name));
  if (!colNames.has('latitude')) {
    db.exec('ALTER TABLE donations ADD COLUMN latitude REAL');
  }
  if (!colNames.has('longitude')) {
    db.exec('ALTER TABLE donations ADD COLUMN longitude REAL');
  }
}

function backfillMissingCoordinates() {
  const rows = db
    .prepare('SELECT id, pickup_location FROM donations WHERE latitude IS NULL OR longitude IS NULL')
    .all() as Array<{ id: number; pickup_location: string }>;
  if (rows.length === 0) return;

  const updateStmt = db.prepare('UPDATE donations SET latitude = ?, longitude = ? WHERE id = ?');
  for (const row of rows) {
    const coords = inferCoordinatesFromAddress(row.pickup_location);
    updateStmt.run(coords.latitude, coords.longitude, row.id);
  }
}

function seedInitialShowcaseData() {
  const seededMeta = db.prepare(`SELECT value FROM app_meta WHERE key = 'showcase_seeded_v2'`).get() as { value: string } | undefined;
  const existingDonations = db.prepare('SELECT COUNT(*) as count FROM donations').get() as { count: number };
  if (seededMeta || existingDonations.count > 0) {
    return;
  }

  db.exec('BEGIN');
  try {
    const findUserByEmail = db.prepare('SELECT id FROM users WHERE email = ?');
    const insertUser = db.prepare(`
      INSERT INTO users (name, email, password_hash, role, organization_name, phone, address, is_verified)
      VALUES (?, ?, '', ?, ?, ?, ?, 1)
    `);

    const ensureShowcaseUser = (
      name: string,
      email: string,
      role: string,
      organizationName: string,
      phone: string,
      address: string
    ): number => {
      const existing = findUserByEmail.get(email) as { id: number } | undefined;
      if (existing) {
        return Number(existing.id);
      }
      const res = insertUser.run(name, email, role, organizationName, phone, address);
      return Number(res.lastInsertRowid);
    };

    const donor1Id = ensureShowcaseUser(
      'Ananya Sharma',
      'kitchen@greenleafbistro.example',
      'donor',
      'GreenLeaf Bistro & Catering',
      '+1 (555) 234-8910',
      '420 Market Street, Suite 100'
    );
    const donor2Id = ensureShowcaseUser(
      'Marco Bellini',
      'bakery@hearthstone.example',
      'donor',
      'Hearthstone Artisan Bakery',
      '+1 (555) 392-4412',
      '118 Oakwood Avenue'
    );
    const donor3Id = ensureShowcaseUser(
      'Priya Nair',
      'events@grandhorizon.example',
      'donor',
      'Grand Horizon Convention Hall',
      '+1 (555) 601-7780',
      '850 Civic Center Plaza'
    );
    const donor4Id = ensureShowcaseUser(
      'Elena Rostova',
      'coop@bayfrontfresh.example',
      'donor',
      'Bayfront Fresh Co-op',
      '+1 (555) 812-3340',
      '310 Marina Harbor Pier'
    );
    const donor5Id = ensureShowcaseUser(
      'Lucas Vance',
      'dairy@meadowbrook.example',
      'donor',
      'Meadowbrook Creamery & Market',
      '+1 (555) 904-1182',
      '1450 Sunset Boulevard'
    );
    const ngo1Id = ensureShowcaseUser(
      'David Morales',
      'intake@hopetable.example',
      'ngo',
      'HopeTable Community Kitchen',
      '+1 (555) 488-9021',
      '74 Elmwood Shelter Road'
    );
    const volunteer1Id = ensureShowcaseUser(
      'Sarah Jenkins',
      'dispatch@rapidharvest.example',
      'volunteer',
      'City Bike & Van Rescue',
      '+1 (555) 773-1129',
      'Northside Hub'
    );

    const now = Date.now();
    const hoursFromNow = (h: number) => new Date(now + h * 3600 * 1000).toISOString();
    const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();

    const insertDonation = db.prepare(`
      INSERT INTO donations (
        donor_id, food_name, category, description, quantity, servings,
        prepared_at, expires_at, image_url, pickup_location, latitude, longitude,
        donor_contact, safety_notes, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const d1 = insertDonation.run(
      donor1Id,
      'Herbed Vegetable Pulao & Lentil Curry Trays',
      'Cooked Meals',
      'Freshly prepared vegetarian saffron rice, slow-simmered yellow lentils, and roasted seasonal vegetables packed in sealed foil catering trays.',
      '18 kg (6 full trays)',
      65,
      hoursAgo(1),
      hoursFromNow(5),
      '/src/assets/images/food_cooked_meals_1795662731562.jpg',
      '420 Market Street, Loading Dock B',
      37.7897,
      -122.4014,
      '+1 (555) 234-8910',
      'Kept hot above 63°C in insulated cambros. Allergen note: dairy-free, nut-free.',
      'Available'
    );

    const d2 = insertDonation.run(
      donor2Id,
      'Whole-Grain Sourdough Loaves & Morning Pastries',
      'Bakery & Bread',
      'Same-day baked artisan sourdough boules, multigrain sandwich loaves, and plain croissants boxed neatly in food-grade parchment.',
      '42 loaves & 30 rolls',
      80,
      hoursAgo(3),
      hoursFromNow(18),
      '/src/assets/images/food_bakery_bread_1795662732349.jpg',
      '118 Oakwood Avenue, Side Bakery Counter',
      37.7648,
      -122.4212,
      '+1 (555) 392-4412',
      'Ambient storage. Contains wheat gluten and trace dairy in croissants.',
      'Available'
    );

    const d3 = insertDonation.run(
      donor3Id,
      'Farm-Fresh Tomatoes, Spinach & Bell Peppers',
      'Fresh Produce',
      'Unblemished surplus culinary produce from a corporate summit prep kitchen: vine tomatoes, baby spinach, carrots, apples, and sweet peppers.',
      '32 kg (4 crates)',
      95,
      hoursAgo(4),
      hoursFromNow(36),
      '/src/assets/images/food_fresh_produce_1795662732778.jpg',
      '2400 Bayshore Ridge Road, Southside Dock',
      37.7105,
      -122.404,
      '+1 (555) 601-7780',
      'Washed and chilled at 4°C. Bring insulated crates if transport exceeds 45 minutes.',
      'Available'
    );

    const d4 = insertDonation.run(
      donor1Id,
      'Sealed Pantry Staple Kits (Rice, Pasta & Canned Beans)',
      'Packaged Groceries',
      'Factory-sealed dry goods kits containing basmati rice, durum wheat pasta, tomato sauce, chickpeas, and fruit juice bottles.',
      '24 family boxes',
      120,
      hoursAgo(12),
      hoursFromNow(240),
      '/src/assets/images/food_packaged_groceries_1795662733393.jpg',
      '900 Eastport Industrial Way, Harborview Depot',
      37.802,
      -122.271,
      '+1 (555) 234-8910',
      'Shelf-stable dry goods with 6+ months shelf life remaining.',
      'Available'
    );

    const d5 = insertDonation.run(
      donor3Id,
      'Hot Steamed Rice & Mixed Vegetable Medley',
      'Cooked Meals',
      'Surplus banquet lunch trays held in temperature-monitored warmers, ready for immediate community shelter distribution.',
      '12 kg (4 trays)',
      45,
      hoursAgo(1.5),
      hoursFromNow(2.5),
      '/src/assets/images/food_cooked_meals_1795662731562.jpg',
      '850 Civic Center Plaza, Kitchen Gate 3',
      37.7812,
      -122.4165,
      '+1 (555) 601-7780',
      'Urgent pickup required within 2.5 hours for food safety compliance.',
      'Available'
    );

    const d6 = insertDonation.run(
      donor4Id,
      'Organic Orchard Apples, Kale & Heirloom Carrots',
      'Fresh Produce',
      'Crisp seasonal produce crates sorted for community pantries: Gala apples, lacinato kale, sweet potatoes, and red onions.',
      '26 kg (3 crates)',
      70,
      hoursAgo(2),
      hoursFromNow(48),
      '/src/assets/images/food_fresh_produce_1795662732778.jpg',
      '310 Marina Harbor Pier, Northside Stall 4',
      37.8058,
      -122.4342,
      '+1 (555) 812-3340',
      'Stored in cool shaded crates at 5°C.',
      'Available'
    );

    const d7 = insertDonation.run(
      donor5Id,
      'Chilled Milk Cartons, Greek Yogurt & Citrus Juice',
      'Dairy & Beverages',
      'Unopened refrigerated half-gallon whole milk cartons, plain Greek yogurt tubs, and cold-pressed orange juice bottles with 5+ days shelf life.',
      '36 chilled packs',
      85,
      hoursAgo(2),
      hoursFromNow(30),
      '/src/assets/images/food_packaged_groceries_1795662733393.jpg',
      '1450 Sunset Boulevard, Elmwood Cold Bay',
      37.7525,
      -122.4945,
      '+1 (555) 904-1182',
      'Keep refrigerated below 4°C during transit. Contains dairy.',
      'Available'
    );

    const d8 = insertDonation.run(
      donor2Id,
      'Community Breakfast Sandwich & Fruit Boxes',
      'Cooked Meals',
      'Individually wrapped egg-and-cheese whole wheat breakfast wraps paired with fresh apples and orange juice.',
      '50 meal boxes',
      50,
      hoursAgo(28),
      hoursAgo(20),
      '/src/assets/images/food_packaged_groceries_1795662733393.jpg',
      '118 Oakwood Avenue',
      37.7648,
      -122.4212,
      '+1 (555) 392-4412',
      'Delivered chilled and distributed at morning shelter service.',
      'Completed'
    );

    const reqInsert = db.prepare(`
      INSERT INTO requests (
        donation_id, ngo_id, volunteer_id, notes, status, pickup_location, delivery_location
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const r1 = reqInsert.run(
      d8.lastInsertRowid,
      ngo1Id,
      volunteer1Id,
      'Morning shelter breakfast service for 50 guests.',
      'Completed',
      '118 Oakwood Avenue',
      '74 Elmwood Shelter Road'
    );

    const histInsert = db.prepare(`
      INSERT INTO donation_history (donation_id, request_id, actor_id, action, status_snapshot, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    histInsert.run(d1.lastInsertRowid, null, donor1Id, 'Donation Listed', 'Available', 'Listed 65 servings of Herbed Vegetable Pulao & Lentil Curry Trays.');
    histInsert.run(d2.lastInsertRowid, null, donor2Id, 'Donation Listed', 'Available', 'Listed 80 servings of Whole-Grain Sourdough Loaves & Morning Pastries.');
    histInsert.run(d6.lastInsertRowid, null, donor4Id, 'Donation Listed', 'Available', 'Listed 70 servings of Organic Orchard Apples, Kale & Heirloom Carrots.');
    histInsert.run(d7.lastInsertRowid, null, donor5Id, 'Donation Listed', 'Available', 'Listed 85 servings of Chilled Milk Cartons, Greek Yogurt & Citrus Juice.');
    histInsert.run(d8.lastInsertRowid, r1.lastInsertRowid, ngo1Id, 'Redistribution Completed', 'Completed', 'Delivered 50 breakfast boxes to HopeTable Community Kitchen.');

    db.prepare(`INSERT OR REPLACE INTO app_meta (key, value) VALUES ('showcase_seeded_v2', '1')`).run();
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function seedCommunityChampionsShowcase() {
  const seeded = db
    .prepare(`SELECT value FROM app_meta WHERE key = 'champions_showcase_v1'`)
    .get() as { value: string } | undefined;
  if (seeded) {
    return;
  }

  db.exec('BEGIN');
  try {
    const findUserByEmail = db.prepare('SELECT id FROM users WHERE email = ?');
    const insertUser = db.prepare(`
      INSERT INTO users (name, email, password_hash, role, organization_name, phone, address, is_verified)
      VALUES (?, ?, '', ?, ?, ?, ?, 1)
    `);

    const ensureUser = (
      name: string,
      email: string,
      role: string,
      org: string,
      phone: string,
      address: string
    ): number => {
      const existing = findUserByEmail.get(email) as { id: number } | undefined;
      if (existing) return Number(existing.id);
      const res = insertUser.run(name, email, role, org, phone, address);
      return Number(res.lastInsertRowid);
    };

    const donor1Id = ensureUser(
      'Ananya Sharma',
      'kitchen@greenleafbistro.example',
      'donor',
      'GreenLeaf Bistro & Catering',
      '+1 (555) 234-8910',
      '420 Market Street, Suite 100'
    );
    const donor3Id = ensureUser(
      'Priya Nair',
      'events@grandhorizon.example',
      'donor',
      'Grand Horizon Convention Hall',
      '+1 (555) 601-7780',
      '850 Civic Center Plaza'
    );
    const ngo1Id = ensureUser(
      'David Morales',
      'intake@hopetable.example',
      'ngo',
      'HopeTable Community Kitchen',
      '+1 (555) 488-9021',
      '74 Elmwood Shelter Road'
    );

    const mayaId = ensureUser(
      'Maya Lin',
      'maya.courier@rapidharvest.example',
      'volunteer',
      'Metro Cargo E-Bike Fleet',
      '+1 (555) 310-4401',
      'Market District Hub'
    );
    const carlosId = ensureUser(
      'Carlos Mendez',
      'carlos.rescue@communityvans.example',
      'volunteer',
      'Southside Refrigerated Van Team',
      '+1 (555) 310-4402',
      'Bayshore Hub'
    );
    const aminaId = ensureUser(
      'Amina Patel',
      'amina.volunteer@civicrelief.example',
      'volunteer',
      'Civic Center Rapid Responders',
      '+1 (555) 310-4403',
      'Civic Center Plaza'
    );
    const devonId = ensureUser(
      'Devon Brooks',
      'devon.driver@harborrescue.example',
      'volunteer',
      'Harborview Weekend Runners',
      '+1 (555) 310-4404',
      'Harborview Depot'
    );

    const daysAgoIso = (days: number) =>
      new Date(Date.now() - days * 86400 * 1000).toISOString();

    const insertDonation = db.prepare(`
      INSERT INTO donations (
        donor_id, food_name, category, description, quantity, servings,
        prepared_at, expires_at, image_url, pickup_location, latitude, longitude,
        donor_contact, safety_notes, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Completed', ?)
    `);

    const insertReq = db.prepare(`
      INSERT INTO requests (
        donation_id, ngo_id, volunteer_id, notes, status, pickup_location, delivery_location, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'Completed', ?, '74 Elmwood Shelter Road', ?, ?)
    `);

    const historicalRuns = [
      {
        donorId: donor3Id,
        volId: mayaId,
        food: 'Convention Banquet Fresh Produce Crates',
        category: 'Fresh Produce',
        qty: '145 lbs (6 crates)',
        servings: 130,
        loc: '850 Civic Center Plaza',
        lat: 37.7812,
        lng: -122.4165,
        daysAgo: 6,
      },
      {
        donorId: donor1Id,
        volId: mayaId,
        food: 'Evening Catering Rice & Lentil Trays',
        category: 'Cooked Meals',
        qty: '98 lbs (8 trays)',
        servings: 90,
        loc: '420 Market Street, Loading Dock B',
        lat: 37.7897,
        lng: -122.4014,
        daysAgo: 18,
      },
      {
        donorId: donor3Id,
        volId: carlosId,
        food: 'Corporate Summit Mixed Sandwich Platters',
        category: 'Cooked Meals',
        qty: '112 lbs (10 platters)',
        servings: 105,
        loc: '850 Civic Center Plaza',
        lat: 37.7812,
        lng: -122.4165,
        daysAgo: 10,
      },
      {
        donorId: donor1Id,
        volId: carlosId,
        food: 'Chilled Dairy & Yogurt Family Packs',
        category: 'Dairy & Beverages',
        qty: '74 lbs (40 packs)',
        servings: 68,
        loc: '420 Market Street, Suite 100',
        lat: 37.7897,
        lng: -122.4014,
        daysAgo: 35,
      },
      {
        donorId: donor1Id,
        volId: aminaId,
        food: 'Artisan Multigrain Bread & Roll Assortment',
        category: 'Bakery & Bread',
        qty: '120 lbs (5 racks)',
        servings: 110,
        loc: '118 Oakwood Avenue',
        lat: 37.7648,
        lng: -122.4212,
        daysAgo: 14,
      },
      {
        donorId: donor3Id,
        volId: devonId,
        food: 'Dry Pantry Grain & Canned Bean Kits',
        category: 'Packaged Groceries',
        qty: '82 lbs (16 boxes)',
        servings: 72,
        loc: '900 Eastport Industrial Way',
        lat: 37.802,
        lng: -122.271,
        daysAgo: 42,
      },
    ];

    for (const run of historicalRuns) {
      const ts = daysAgoIso(run.daysAgo);
      const dRes = insertDonation.run(
        run.donorId,
        run.food,
        run.category,
        `Completed community rescue: ${run.food}.`,
        run.qty,
        run.servings,
        ts,
        ts,
        '/src/assets/images/food_fresh_produce_1795662732778.jpg',
        run.loc,
        run.lat,
        run.lng,
        '+1 (555) 234-8910',
        'Temperature verified and safely delivered.',
        ts
      );
      insertReq.run(
        dRes.lastInsertRowid,
        ngo1Id,
        run.volId,
        'Completed scheduled community rescue run.',
        run.loc,
        ts,
        ts
      );
    }

    db.prepare(`INSERT OR REPLACE INTO app_meta (key, value) VALUES ('champions_showcase_v1', '1')`).run();
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
