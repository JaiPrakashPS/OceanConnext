import * as SQLite from 'expo-sqlite';

let db = null;

/**
 * Get or open the SQLite database (singleton)
 */
export const getDatabase = () => {
  if (!db) {
    db = SQLite.openDatabaseSync('kadal_thunai.db');
  }
  return db;
};

/**
 * Initialize all tables
 */
export const initDatabase = async () => {
  const database = getDatabase();

  const ensureColumn = (table, column, definition) => {
    const columns = database.getAllSync(`PRAGMA table_info(${table})`);
    if (!columns.some((item) => item.name === column)) {
      database.execSync(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  };

  database.execSync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
  `);

  // Local app accounts. The mobile app supports fishermen and officers only.
  database.execSync(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL COLLATE NOCASE,
      password TEXT NOT NULL,
      phone TEXT,
      role TEXT NOT NULL CHECK (role IN ('fisherman', 'officer')),
      preferred_language TEXT DEFAULT 'ta',
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  database.runSync(
    `INSERT OR IGNORE INTO users (id, name, email, password, phone, role, preferred_language)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ['demo-officer', 'Demo Fisheries Officer', 'officer@kadalthunai.gov.in', 'Officer@1234', '9888888888', 'officer', 'ta']
  );
  database.runSync(
    `INSERT OR IGNORE INTO users (id, name, email, password, phone, role, preferred_language)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ['demo-fisherman', 'Demo Fisherman', 'fisherman@kadalthunai.gov.in', 'Fisherman@1234', '9777777777', 'fisherman', 'ta']
  );

  // Profile cache
  database.execSync(`
    CREATE TABLE IF NOT EXISTS profile_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT UNIQUE NOT NULL,
      name TEXT,
      email TEXT,
      phone TEXT,
      role TEXT,
      preferred_language TEXT DEFAULT 'ta',
      license_no TEXT,
      license_expiry TEXT,
      village TEXT,
      district TEXT,
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Boats cache
  database.execSync(`
    CREATE TABLE IF NOT EXISTS boats_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      server_id TEXT UNIQUE,
      name TEXT,
      registration_no TEXT,
      type TEXT,
      capacity INTEGER,
      engine_no TEXT,
      is_active INTEGER DEFAULT 1,
      owner_id TEXT,
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);
  ensureColumn('boats_cache', 'owner_id', 'TEXT');

  // Fishing zones cache (recreated with point-marker structure)
  database.execSync(`
    DROP TABLE IF EXISTS fishing_zones_cache;
    CREATE TABLE IF NOT EXISTS fishing_zones_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      server_id TEXT UNIQUE NOT NULL,
      species TEXT NOT NULL,
      abundance TEXT DEFAULT 'medium',
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      reporter_name TEXT,
      notes TEXT,
      created_at TEXT,
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Fishing zones offline queue
  database.execSync(`
    CREATE TABLE IF NOT EXISTS fishing_zones_offline (
      local_id INTEGER PRIMARY KEY AUTOINCREMENT,
      server_id TEXT,
      sync_status TEXT DEFAULT 'pending',
      sync_error TEXT,
      species TEXT NOT NULL,
      abundance TEXT DEFAULT 'medium',
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Catches - offline write table
  database.execSync(`
    CREATE TABLE IF NOT EXISTS catches_offline (
      local_id INTEGER PRIMARY KEY AUTOINCREMENT,
      server_id TEXT,
      sync_status TEXT DEFAULT 'pending',
      sync_error TEXT,
      species TEXT NOT NULL,
      species_tamil TEXT,
      quantity REAL DEFAULT 0,
      weight REAL DEFAULT 0,
      weight_unit TEXT DEFAULT 'kg',
      earnings REAL DEFAULT 0,
      catch_lat REAL,
      catch_lng REAL,
      catch_location_name TEXT,
      boat_id TEXT,
      notes TEXT,
      catch_date TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // SOS offline write table
  database.execSync(`
    CREATE TABLE IF NOT EXISTS sos_offline (
      local_id INTEGER PRIMARY KEY AUTOINCREMENT,
      server_id TEXT,
      message_id TEXT,
      sync_status TEXT DEFAULT 'pending',
      sync_error TEXT,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      accuracy REAL,
      message TEXT DEFAULT 'Emergency! Need immediate assistance.',
      emergency_type TEXT DEFAULT 'other',
      boat_id TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Complaints offline write table
  database.execSync(`
    CREATE TABLE IF NOT EXISTS complaints_offline (
      local_id INTEGER PRIMARY KEY AUTOINCREMENT,
      server_id TEXT,
      sync_status TEXT DEFAULT 'pending',
      sync_error TEXT,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      lat REAL,
      lng REAL,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  ensureColumn('catches_offline', 'sync_error', 'TEXT');
  ensureColumn('catches_offline', 'fisherman_id', 'TEXT');
  ensureColumn('sos_offline', 'sync_error', 'TEXT');
  ensureColumn('sos_offline', 'message_id', 'TEXT');
  ensureColumn('complaints_offline', 'sync_error', 'TEXT');
  ensureColumn('fishing_zones_offline', 'sync_error', 'TEXT');

  // Government schemes cache
  database.execSync(`
    CREATE TABLE IF NOT EXISTS schemes_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      server_id TEXT UNIQUE NOT NULL,
      title TEXT,
      title_tamil TEXT,
      description TEXT,
      description_tamil TEXT,
      category TEXT,
      eligibility TEXT,
      deadline TEXT,
      is_active INTEGER DEFAULT 1,
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Notifications cache
  database.execSync(`
    CREATE TABLE IF NOT EXISTS notifications_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      server_id TEXT UNIQUE NOT NULL,
      title TEXT,
      title_tamil TEXT,
      body TEXT,
      body_tamil TEXT,
      type TEXT,
      is_read INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Weather cache
  database.execSync(`
    CREATE TABLE IF NOT EXISTS weather_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lat REAL,
      lng REAL,
      data TEXT,
      fetched_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Market prices cache
  database.execSync(`
    CREATE TABLE IF NOT EXISTS market_prices_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      server_id TEXT UNIQUE,
      species TEXT,
      species_tamil TEXT,
      price REAL,
      min_price REAL,
      max_price REAL,
      unit TEXT DEFAULT 'kg',
      market TEXT,
      district TEXT,
      price_date TEXT,
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Border consent cache
  database.execSync(`
    CREATE TABLE IF NOT EXISTS border_consent_cache (
      fisherman_id TEXT PRIMARY KEY NOT NULL,
      enabled INTEGER DEFAULT 0,
      consent_given_at TEXT,
      consent_withdrawn_at TEXT,
      consent_text_version TEXT DEFAULT 'v1.0',
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Offline IMBL trips
  database.execSync(`
    CREATE TABLE IF NOT EXISTS trips_offline (
      trip_id TEXT PRIMARY KEY NOT NULL,
      fisherman_id TEXT NOT NULL,
      boat_id TEXT,
      boundary_version TEXT NOT NULL,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      sync_status TEXT DEFAULT 'pending',
      last_synced_at TEXT
    );
  `);

  // Offline trip positions
  database.execSync(`
    CREATE TABLE IF NOT EXISTS trip_positions_offline (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trip_id TEXT NOT NULL,
      t TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      acc REAL,
      side TEXT DEFAULT 'IN',
      dist_km REAL,
      low_accuracy INTEGER DEFAULT 0,
      synced INTEGER DEFAULT 0
    );
  `);

  // Offline trip alerts
  database.execSync(`
    CREATE TABLE IF NOT EXISTS trip_alerts_offline (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trip_id TEXT NOT NULL,
      t TEXT NOT NULL,
      level TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      acknowledged INTEGER DEFAULT 0,
      synced INTEGER DEFAULT 0
    );
  `);

  // Community catch reports offline queue (UUID-keyed)
  database.execSync(`
    CREATE TABLE IF NOT EXISTS catch_reports_offline (
      uuid TEXT PRIMARY KEY NOT NULL,
      device_hash TEXT NOT NULL,
      boat_id TEXT,
      species TEXT NOT NULL,
      quantity_kg REAL NOT NULL,
      gear TEXT NOT NULL,
      trip_hours REAL NOT NULL,
      lat REAL NOT NULL,
      lon REAL NOT NULL,
      gps_accuracy_m REAL,
      reported_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      error_message TEXT
    );
  `);

  // Cached grid cell recommendations for offline use
  database.execSync(`
    CREATE TABLE IF NOT EXISTS recommendations_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cell_id TEXT NOT NULL,
      center_lat REAL NOT NULL,
      center_lon REAL NOT NULL,
      species TEXT NOT NULL,
      catch_per_hour_kg REAL NOT NULL,
      real_trips INTEGER DEFAULT 0,
      real_devices INTEGER DEFAULT 0,
      synthetic_weight REAL DEFAULT 0,
      satellite_flag INTEGER DEFAULT 0,
      data_window_start TEXT,
      data_window_end TEXT,
      confidence TEXT DEFAULT 'limited',
      border_suppressed INTEGER DEFAULT 0,
      border_distance_km REAL,
      computed_at TEXT
    );
  `);

  // Cached daily FMPIS harbour prices (Small / Medium / Large grades)
  database.execSync(`
    CREATE TABLE IF NOT EXISTS harbour_prices_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      state TEXT DEFAULT 'Tamil Nadu',
      market TEXT NOT NULL,
      species TEXT NOT NULL,
      small REAL,
      medium REAL,
      large REAL,
      updated_on TEXT,
      retrieved_at TEXT,
      source TEXT DEFAULT 'FMPIS scrape'
    );
  `);

  console.log('✅ SQLite database initialized');
};
