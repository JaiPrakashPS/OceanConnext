import { getDatabase } from './database';

// ─── Local authentication ───────────────────────────────────────────────────

const toUser = (row) => ({
  id: row.id,
  name: row.name,
  email: row.email,
  phone: row.phone || null,
  role: row.role,
  preferredLanguage: row.preferred_language || 'ta',
});

export const authenticateLocalUser = (email, password) => {
  const row = getDatabase().getFirstSync(
    `SELECT * FROM users WHERE email = ? COLLATE NOCASE AND password = ? AND is_active = 1`,
    [email.trim().toLowerCase(), password]
  );
  return row ? toUser(row) : null;
};

export const getLocalUser = (id) => {
  const row = getDatabase().getFirstSync(
    `SELECT * FROM users WHERE id = ? AND is_active = 1`,
    [id]
  );
  return row ? toUser(row) : null;
};

export const createLocalUser = ({ name, email, password, phone, role = 'fisherman', preferredLanguage = 'ta' }) => {
  const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  getDatabase().runSync(
    `INSERT INTO users (id, name, email, password, phone, role, preferred_language)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, name.trim(), email.trim().toLowerCase(), password, phone?.trim() || null, role, preferredLanguage]
  );
  return getLocalUser(id);
};

export const upsertLocalUser = ({ id, name, email, password, phone, role = 'fisherman', preferredLanguage = 'ta' }) => {
  if (role !== 'fisherman' && role !== 'officer') return null;
  const normalizedEmail = email.trim().toLowerCase();
  const userId = String(id);
  getDatabase().runSync(
    `INSERT INTO users (id, name, email, password, phone, role, preferred_language, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)
     ON CONFLICT(email) DO UPDATE SET
       id = excluded.id,
       name = excluded.name,
       password = excluded.password,
       phone = excluded.phone,
       role = excluded.role,
       preferred_language = excluded.preferred_language,
       is_active = 1`,
    [userId, name.trim(), normalizedEmail, password, phone?.trim() || null, role, preferredLanguage]
  );
  return getLocalUser(userId);
};

export const resetLocalPassword = (email, password) => {
  const result = getDatabase().runSync(
    `UPDATE users SET password = ? WHERE email = ? COLLATE NOCASE AND is_active = 1`,
    [password, email.trim().toLowerCase()]
  );
  return result.changes > 0;
};

export const saveLocalProfile = (user) => {
  getDatabase().runSync(
    `INSERT OR REPLACE INTO profile_cache
      (user_id, name, email, phone, role, preferred_language)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [user.id, user.name, user.email, user.phone || null, user.role, user.preferredLanguage || 'ta']
  );
};

export const saveLocalBoat = (boat, ownerId = null) => {
  const id = `local-boat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  getDatabase().runSync(
    `INSERT INTO boats_cache
      (server_id, name, registration_no, type, capacity, is_active, owner_id)
     VALUES (?, ?, ?, ?, ?, 1, ?)`,
    [id, boat.name, boat.registrationNo, boat.type || 'motorized', boat.capacity || 1, ownerId ? String(ownerId) : null]
  );
  return id;
};

// ─── Catches ─────────────────────────────────────────────────────────────────

export const saveCatchOffline = (data) => {
  const db = getDatabase();
  const result = db.runSync(
    `INSERT INTO catches_offline
      (species, species_tamil, quantity, weight, weight_unit, earnings,
       catch_lat, catch_lng, catch_location_name, boat_id, notes, catch_date, fisherman_id, sync_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [
      data.species, data.speciesTamil || null, data.quantity, data.weight,
      data.weightUnit || 'kg', data.earnings || 0,
      data.location?.lat || null, data.location?.lng || null,
      data.location?.name || null, data.boatId || null, data.notes || null,
      data.catchDate || new Date().toISOString(),
      data.fishermanId ? String(data.fishermanId) : null,
    ]
  );
  return result.lastInsertRowId;
};

export const getPendingCatches = () => {
  const db = getDatabase();
  return db.getAllSync(`SELECT * FROM catches_offline WHERE sync_status IN ('pending', 'failed')`);
};

export const markCatchSynced = (localId, serverId) => {
  const db = getDatabase();
  db.runSync(
    `UPDATE catches_offline SET sync_status = 'synced', server_id = ?, updated_at = datetime('now') WHERE local_id = ?`,
    [serverId, localId]
  );
};
export const markCatchFailed = (localId, error) => {
  getDatabase().runSync(
    `UPDATE catches_offline SET sync_status = 'failed', sync_error = ?, updated_at = datetime('now') WHERE local_id = ?`,
    [error || 'Sync failed', localId]
  );
};

export const getAllCatches = (limit = 50, fishermanId = null) => {
  const db = getDatabase();
  if (fishermanId) {
    return db.getAllSync(
      `SELECT * FROM catches_offline WHERE fisherman_id = ? ORDER BY catch_date DESC LIMIT ?`,
      [String(fishermanId), limit]
    );
  }
  return db.getAllSync(
    `SELECT * FROM catches_offline ORDER BY catch_date DESC LIMIT ?`,
    [limit]
  );
};

export const getAllLocalBoats = () => getDatabase().getAllSync(
  `SELECT * FROM boats_cache WHERE is_active = 1 ORDER BY name`
);

export const getLocalUsers = (role) => getDatabase().getAllSync(
  `SELECT id, name, email, phone, role, is_active AS isActive FROM users
   WHERE is_active = 1 AND role = ? ORDER BY name`,
  [role]
);

export const getLocalProfile = (userId) => getDatabase().getFirstSync(
  `SELECT * FROM profile_cache WHERE user_id = ?`,
  [userId]
);

export const getCachedNotifications = () => getDatabase().getAllSync(
  `SELECT * FROM notifications_cache ORDER BY created_at DESC`
);

export const markNotificationRead = (id) => {
  getDatabase().runSync(`UPDATE notifications_cache SET is_read = 1 WHERE server_id = ?`, [id]);
};

export const getLocalComplaints = (status) => {
  const rows = getDatabase().getAllSync(
    `SELECT * FROM complaints_offline ORDER BY created_at DESC`
  );
  return rows.map((row) => ({
    _id: `local-complaint-${row.local_id}`,
    category: row.category,
    title: row.title,
    description: row.description,
    status: row.sync_status === 'synced' ? 'submitted' : 'submitted',
    createdAt: row.created_at,
    location: row.lat == null ? null : { lat: row.lat, lng: row.lng },
  })).filter((row) => !status || row.status === status);
};

export const getLocalFishingZones = () => getCachedFishingZones();

// ─── SOS ─────────────────────────────────────────────────────────────────────

export const saveSOSOffline = (data) => {
  const db = getDatabase();
  const lat = data.location?.lat ?? data.latitude ?? null;
  const lng = data.location?.lng ?? data.longitude ?? null;
  const accuracy = data.location?.accuracy ?? data.accuracy ?? null;
  const message = data.message || 'Emergency!';
  const emergencyType = data.emergencyType || data.emergency_type || 'other';
  const boatId = data.boatId || null;

  const result = db.runSync(
    `INSERT INTO sos_offline (message_id, lat, lng, accuracy, message, emergency_type, boat_id, sync_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [data.messageId || null, lat, lng, accuracy, message, emergencyType, boatId]
  );
  return result.lastInsertRowId;
};

export const getPendingSOS = () => {
  const db = getDatabase();
  return db.getAllSync(`SELECT * FROM sos_offline WHERE sync_status IN ('pending', 'failed')`);
};

export const markSOSSynced = (localId, serverId) => {
  const db = getDatabase();
  db.runSync(
    `UPDATE sos_offline SET sync_status = 'synced', server_id = ?, updated_at = datetime('now') WHERE local_id = ?`,
    [serverId, localId]
  );
};
export const markSOSFailed = (localId, error) => {
  getDatabase().runSync(
    `UPDATE sos_offline SET sync_status = 'failed', sync_error = ?, updated_at = datetime('now') WHERE local_id = ?`,
    [error || 'Sync failed', localId]
  );
};

// ─── Complaints ──────────────────────────────────────────────────────────────

export const saveComplaintOffline = (data) => {
  const db = getDatabase();
  const result = db.runSync(
    `INSERT INTO complaints_offline (category, title, description, lat, lng, sync_status)
     VALUES (?, ?, ?, ?, ?, 'pending')`,
    [data.category, data.title, data.description, data.location?.lat, data.location?.lng]
  );
  return result.lastInsertRowId;
};

export const getPendingComplaints = () => {
  const db = getDatabase();
  return db.getAllSync(`SELECT * FROM complaints_offline WHERE sync_status IN ('pending', 'failed')`);
};

export const markComplaintSynced = (localId, serverId) => {
  const db = getDatabase();
  db.runSync(
    `UPDATE complaints_offline SET sync_status = 'synced', server_id = ?, updated_at = datetime('now') WHERE local_id = ?`,
    [serverId, localId]
  );
};
export const markComplaintFailed = (localId, error) => {
  getDatabase().runSync(
    `UPDATE complaints_offline SET sync_status = 'failed', sync_error = ?, updated_at = datetime('now') WHERE local_id = ?`,
    [error || 'Sync failed', localId]
  );
};

// ─── Fishing Recommendations Caching & Offline Helpers ──────────────────────────

export const cacheFishingZones = (zones) => {
  const db = getDatabase();
  db.runSync(`DELETE FROM fishing_zones_cache`);
  for (const z of zones) {
    db.runSync(
      `INSERT OR REPLACE INTO fishing_zones_cache
        (server_id, species, abundance, lat, lng, reporter_name, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        z._id, z.species, z.abundance || 'medium',
        z.location?.lat, z.location?.lng,
        z.fishermanId?.name || null, z.notes || null, z.createdAt || null
      ]
    );
  }
};

export const getCachedFishingZones = () => {
  const db = getDatabase();
  const cached = db.getAllSync(`SELECT * FROM fishing_zones_cache`);
  const pending = db.getAllSync(`SELECT * FROM fishing_zones_offline WHERE sync_status = 'pending'`);
  
  const mappedPending = pending.map(p => ({
    _id: `pending_${p.local_id}`,
    localId: p.local_id.toString(),
    species: p.species,
    abundance: p.abundance,
    location: { lat: p.lat, lng: p.lng },
    fishermanId: { name: 'You (Pending)' },
    notes: p.notes,
    createdAt: p.created_at,
    isPending: true
  }));

  const mappedCached = cached.map(c => ({
    _id: c.server_id,
    species: c.species,
    abundance: c.abundance,
    location: { lat: c.lat, lng: c.lng },
    fishermanId: { name: c.reporter_name || 'Fisherman' },
    notes: c.notes,
    createdAt: c.created_at
  }));

  return [...mappedPending, ...mappedCached];
};

export const saveFishingZoneOffline = (data) => {
  const db = getDatabase();
  const result = db.runSync(
    `INSERT INTO fishing_zones_offline (species, abundance, lat, lng, notes)
     VALUES (?, ?, ?, ?, ?)`,
    [data.species, data.abundance || 'medium', data.lat, data.lng, data.notes || null]
  );
  return result.lastInsertRowId;
};

export const getPendingFishingZones = () => {
  const db = getDatabase();
  return db.getAllSync(`SELECT * FROM fishing_zones_offline WHERE sync_status IN ('pending', 'failed')`);
};

export const markFishingZoneSynced = (localId, serverId) => {
  const db = getDatabase();
  db.runSync(
    `UPDATE fishing_zones_offline SET sync_status = 'synced', server_id = ?, updated_at = datetime('now') WHERE local_id = ?`,
    [serverId, localId]
  );
};
export const markFishingZoneFailed = (localId, error) => {
  getDatabase().runSync(
    `UPDATE fishing_zones_offline SET sync_status = 'failed', sync_error = ?, updated_at = datetime('now') WHERE local_id = ?`,
    [error || 'Sync failed', localId]
  );
};

// Accept both: cacheWeather(data)  or  cacheWeather(lat, lng, data)
export const cacheWeather = (latOrData, lng, data) => {
  const db = getDatabase();
  let lat, weatherData;
  if (typeof latOrData === 'object' && latOrData !== null) {
    // Called as cacheWeather(data)
    lat = latOrData.lat || null;
    lng = latOrData.lng || null;
    weatherData = latOrData;
  } else {
    // Called as cacheWeather(lat, lng, data)
    lat = latOrData;
    weatherData = data;
  }
  db.runSync(`DELETE FROM weather_cache`);
  db.runSync(
    `INSERT INTO weather_cache (lat, lng, data) VALUES (?, ?, ?)`,
    [lat || null, lng || null, JSON.stringify(weatherData)]
  );
};

export const getCachedWeather = () => {
  const db = getDatabase();
  const row = db.getFirstSync(`SELECT * FROM weather_cache ORDER BY fetched_at DESC LIMIT 1`);
  if (!row) return null;
  return { ...JSON.parse(row.data), cachedAt: row.fetched_at };
};

export const cacheMarketPrices = (prices) => {
  const db = getDatabase();
  for (const p of prices) {
    db.runSync(
      `INSERT OR REPLACE INTO market_prices_cache
        (server_id, species, species_tamil, price, min_price, max_price, unit, market, district, price_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        p._id || p.id || null,
        p.fishName || p.species || 'Unknown',
        p.fishNameTamil || p.speciesTamil || p.species_tamil || null,
        p.retailPrice !== undefined ? p.retailPrice : (p.price || 0),
        p.wholesalePrice !== undefined ? p.wholesalePrice : (p.minPrice || p.min_price || null),
        p.retailPrice !== undefined ? p.retailPrice : (p.maxPrice || p.max_price || null),
        p.unit || 'kg',
        p.market,
        p.district,
        p.date || p.priceDate || p.price_date || new Date().toISOString()
      ]
    );
  }
};

export const getCachedMarketPrices = () => {
  const db = getDatabase();
  return db.getAllSync(`SELECT * FROM market_prices_cache ORDER BY price_date DESC`);
};

export const cacheSchemes = (schemes) => {
  const db = getDatabase();
  for (const s of schemes) {
    db.runSync(
      `INSERT OR REPLACE INTO schemes_cache
        (server_id, title, title_tamil, description, description_tamil, category, eligibility, deadline, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [s._id, s.title, s.titleTamil || null, s.description, s.descriptionTamil || null,
       s.category, s.eligibility || null, s.deadline || null, s.isActive ? 1 : 0]
    );
  }
};

export const getCachedSchemes = () => {
  const db = getDatabase();
  return db.getAllSync(`SELECT * FROM schemes_cache WHERE is_active = 1`);
};

// ─── Boats ───────────────────────────────────────────────────────────────────

export const cacheBoats = (boats, ownerId = null) => {
  const db = getDatabase();
  db.runSync(`DELETE FROM boats_cache`);
  for (const b of boats) {
    const resolvedOwner = b.ownerId?._id || b.ownerId || ownerId || null;
    db.runSync(
      `INSERT OR REPLACE INTO boats_cache (server_id, name, registration_no, type, capacity, engine_no, is_active, owner_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [b._id || b.id || null, b.name, b.registrationNo || b.registration_no || null, b.type || null, b.capacity || 0, b.engineNo || b.engine_no || null, b.isActive !== false ? 1 : 0, resolvedOwner ? String(resolvedOwner) : null]
    );
  }
};

export const getCachedBoats = (ownerId = null) => {
  const db = getDatabase();
  if (ownerId) {
    return db.getAllSync(`SELECT * FROM boats_cache WHERE owner_id = ?`, [String(ownerId)]);
  }
  return db.getAllSync(`SELECT * FROM boats_cache`);
};

export const clearCachedBoats = () => {
  getDatabase().runSync(`DELETE FROM boats_cache`);
};


// ─── Border Consent & Offline Trips ─────────────────────────────────────────

export const saveLocalBorderConsent = (fishermanId, consent) => {
  const db = getDatabase();
  db.runSync(
    `INSERT OR REPLACE INTO border_consent_cache
      (fisherman_id, enabled, consent_given_at, consent_withdrawn_at, consent_text_version, updated_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))`,
    [
      String(fishermanId),
      consent.enabled ? 1 : 0,
      consent.consentGivenAt || null,
      consent.consentWithdrawnAt || null,
      consent.consentTextVersion || 'v1.0',
    ]
  );
};

export const getLocalBorderConsent = (fishermanId) => {
  const db = getDatabase();
  const row = db.getFirstSync(
    `SELECT * FROM border_consent_cache WHERE fisherman_id = ?`,
    [String(fishermanId)]
  );
  if (!row) return null;
  return {
    fishermanId: row.fisherman_id,
    enabled: row.enabled === 1,
    consentGivenAt: row.consent_given_at,
    consentWithdrawnAt: row.consent_withdrawn_at,
    consentTextVersion: row.consent_text_version,
  };
};

export const createOfflineTrip = ({ tripId, fishermanId, boatId, boundaryVersion, startedAt }) => {
  const db = getDatabase();
  db.runSync(
    `INSERT OR REPLACE INTO trips_offline
      (trip_id, fisherman_id, boat_id, boundary_version, started_at, ended_at, sync_status)
     VALUES (?, ?, ?, ?, ?, NULL, 'pending')`,
    [tripId, String(fishermanId), boatId ? String(boatId) : null, boundaryVersion, startedAt]
  );
};

export const endOfflineTrip = (tripId, endedAt = new Date().toISOString()) => {
  const db = getDatabase();
  db.runSync(
    `UPDATE trips_offline SET ended_at = ?, sync_status = 'pending' WHERE trip_id = ?`,
    [endedAt, tripId]
  );
};

export const getActiveOfflineTrip = (fishermanId) => {
  const db = getDatabase();
  return db.getFirstSync(
    `SELECT * FROM trips_offline WHERE fisherman_id = ? AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1`,
    [String(fishermanId)]
  );
};

export const appendTripPosition = (tripId, pos) => {
  const db = getDatabase();
  db.runSync(
    `INSERT INTO trip_positions_offline (trip_id, t, lat, lng, acc, side, dist_km, low_accuracy, synced)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [tripId, pos.t, pos.lat, pos.lng, pos.acc ?? null, pos.side || 'IN', pos.distKm ?? null, pos.lowAccuracy ? 1 : 0]
  );
  db.runSync(`UPDATE trips_offline SET sync_status = 'pending' WHERE trip_id = ?`, [tripId]);
};

export const appendTripAlert = (tripId, alert) => {
  const db = getDatabase();
  db.runSync(
    `INSERT INTO trip_alerts_offline (trip_id, t, level, lat, lng, acknowledged, synced)
     VALUES (?, ?, ?, ?, ?, 0, 0)`,
    [tripId, alert.t, alert.level, alert.lat, alert.lng]
  );
  db.runSync(`UPDATE trips_offline SET sync_status = 'pending' WHERE trip_id = ?`, [tripId]);
};

export const getTripDetailsOffline = (tripId) => {
  const db = getDatabase();
  const trip = db.getFirstSync(`SELECT * FROM trips_offline WHERE trip_id = ?`, [tripId]);
  if (!trip) return null;
  const positions = db.getAllSync(
    `SELECT * FROM trip_positions_offline WHERE trip_id = ? ORDER BY id DESC LIMIT 100`,
    [tripId]
  );
  const alerts = db.getAllSync(
    `SELECT * FROM trip_alerts_offline WHERE trip_id = ? ORDER BY id DESC LIMIT 50`,
    [tripId]
  );
  return { trip, positions, alerts };
};

export const getPendingTripsForSync = () => {
  const db = getDatabase();
  const trips = db.getAllSync(`SELECT * FROM trips_offline WHERE sync_status = 'pending'`);
  return trips.map((trip) => {
    const positions = db.getAllSync(
      `SELECT * FROM trip_positions_offline WHERE trip_id = ? AND synced = 0`,
      [trip.trip_id]
    );
    const alerts = db.getAllSync(
      `SELECT * FROM trip_alerts_offline WHERE trip_id = ? AND synced = 0`,
      [trip.trip_id]
    );
    return { trip, positions, alerts };
  });
};

export const markTripDataSynced = (tripId, maxPosId, maxAlertId) => {
  const db = getDatabase();
  if (maxPosId) {
    db.runSync(`UPDATE trip_positions_offline SET synced = 1 WHERE trip_id = ? AND id <= ?`, [tripId, maxPosId]);
  }
  if (maxAlertId) {
    db.runSync(`UPDATE trip_alerts_offline SET synced = 1 WHERE trip_id = ? AND id <= ?`, [tripId, maxAlertId]);
  }
  db.runSync(
    `UPDATE trips_offline SET sync_status = 'synced', last_synced_at = datetime('now') WHERE trip_id = ?`,
    [tripId]
  );
};


// ─── Community Catch Reports & Recommendations Cache ────────────────────────

export const saveCatchReportOffline = (report) => {
  const db = getDatabase();
  db.runSync(
    `INSERT OR REPLACE INTO catch_reports_offline
      (uuid, device_hash, boat_id, species, quantity_kg, gear, trip_hours, lat, lon, gps_accuracy_m, reported_at, sync_status, error_message)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL)`,
    [
      report.uuid,
      report.device_hash,
      report.boat_id ? String(report.boat_id) : null,
      report.species,
      report.quantity_kg,
      report.gear || 'gill_net',
      report.trip_hours,
      report.lat,
      report.lon,
      report.gps_accuracy_m ?? null,
      report.reported_at || new Date().toISOString(),
    ]
  );
};

export const getPendingCatchReports = () => {
  const db = getDatabase();
  return db.getAllSync(`SELECT * FROM catch_reports_offline WHERE sync_status IN ('pending', 'failed') ORDER BY reported_at ASC`);
};

export const markCatchReportSynced = (uuid) => {
  const db = getDatabase();
  db.runSync(`UPDATE catch_reports_offline SET sync_status = 'synced', error_message = NULL WHERE uuid = ?`, [uuid]);
};

export const markCatchReportFailed = (uuid, errorMsg) => {
  const db = getDatabase();
  db.runSync(`UPDATE catch_reports_offline SET sync_status = 'failed', error_message = ? WHERE uuid = ?`, [errorMsg || 'Sync error', uuid]);
};

export const cacheRecommendations = (recs = []) => {
  const db = getDatabase();
  db.runSync(`DELETE FROM recommendations_cache`);
  for (const r of recs) {
    db.runSync(
      `INSERT INTO recommendations_cache
        (cell_id, center_lat, center_lon, species, catch_per_hour_kg, real_trips, real_devices, synthetic_weight, satellite_flag, data_window_start, data_window_end, confidence, border_suppressed, border_distance_km, computed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        r.cell_id,
        r.center_lat,
        r.center_lon,
        r.species,
        r.catch_per_hour_kg,
        r.real_trips || 0,
        r.real_devices || 0,
        r.synthetic_weight || 0,
        r.satellite_flag ? 1 : 0,
        r.data_window_start || null,
        r.data_window_end || null,
        r.confidence || 'limited',
        r.border_suppressed ? 1 : 0,
        r.border_distance_km ?? null,
        r.computed_at || null,
      ]
    );
  }
};

export const getCachedRecommendations = () => {
  const db = getDatabase();
  const rows = db.getAllSync(`SELECT * FROM recommendations_cache ORDER BY catch_per_hour_kg DESC`);
  return rows.map((r) => ({
    ...r,
    satellite_flag: r.satellite_flag === 1,
    border_suppressed: r.border_suppressed === 1,
  }));
};


// ─── Daily FMPIS Harbour Prices Cache ────────────────────────────────────────

export const cacheHarbourPrices = (market, rows = []) => {
  const db = getDatabase();
  db.runSync(`DELETE FROM harbour_prices_cache WHERE market = ?`, [market]);
  for (const r of rows) {
    db.runSync(
      `INSERT INTO harbour_prices_cache
        (state, market, species, small, medium, large, updated_on, retrieved_at, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        r.state || 'Tamil Nadu',
        r.market || market,
        r.species,
        r.small ?? null,
        r.medium ?? null,
        r.large ?? null,
        r.updatedOn || null,
        r.retrievedAt || null,
        r.source || 'FMPIS scrape',
      ]
    );
  }
};

export const getCachedHarbourPrices = (market) => {
  const db = getDatabase();
  const rows = db.getAllSync(
    `SELECT * FROM harbour_prices_cache WHERE market = ? ORDER BY species ASC`,
    [market]
  );
  return rows.map((r) => ({
    state: r.state,
    market: r.market,
    species: r.species,
    small: r.small,
    medium: r.medium,
    large: r.large,
    updatedOn: r.updated_on,
    retrievedAt: r.retrieved_at,
    source: r.source,
  }));
};
