const mongoose = require('mongoose');
const Catch = require('../models/Catch');
const CatchReport = require('../models/CatchReport');
const Boat = require('../models/Boat');
const asyncHandler = require('../middleware/asyncHandler');
const { paginate, paginateMeta } = require('../utils/paginate');
const { getDistrictFishermanIds } = require('../utils/officerScope');
const {
  SPECIES_CONFIG,
  haversineKm,
  getCellId,
  isWithinIndiaCoastalBox,
} = require('../utils/catchGeo');
const { runAggregation } = require('../services/recommendationAggregator');

const MAX_REPORTS_PER_DAY = 20;
const MAX_BOAT_SPEED_KMH = 92; // ~50 knots
const MAX_GPS_ACCURACY_M = 150;

// Resolve a valid Mongo ObjectId for boat_id/boatId; ignores local-boat-* SQLite IDs
const resolveValidBoatId = async (rawBoatId, userId) => {
  if (rawBoatId && mongoose.Types.ObjectId.isValid(String(rawBoatId))) {
    return rawBoatId;
  }
  if (userId) {
    const boat = await Boat.findOne({ ownerId: userId, isActive: true }).select('_id');
    if (boat) return boat._id;
  }
  return null;
};

// Map offline SQLite field names to MongoDB field names (legacy Catch)
const mapOfflineRecord = (record) => ({
  species: record.species || record.fish_species || 'Unknown',
  speciesTamil: record.speciesTamil || record.species_tamil || null,
  quantity: parseFloat(record.quantity) || 0,
  weight: parseFloat(record.weight) || 0,
  weightUnit: record.weightUnit || record.weight_unit || 'kg',
  earnings: parseFloat(record.earnings) || 0,
  location: record.location
    ? {
        lat: record.location.lat ?? null,
        lng: record.location.lng ?? null,
        name: record.location.name || null,
      }
    : {
        lat: record.catch_lat ?? null,
        lng: record.catch_lng ?? null,
        name: record.catch_location_name || null,
      },
  catchDate: record.catchDate || record.catch_date || new Date(),
  notes: record.notes || null,
  boatId: record.boat_id || record.boatId || null,
  localId: String(record.local_id || record.localId || ''),
});

const validateCatchReport = async (report, userId) => {
  const species = String(report.species || '').trim();
  const limits = SPECIES_CONFIG[species] || { maxKg: 2000, maxHours: 72 };
  const qty = Number(report.quantity_kg ?? report.weight ?? 0);
  const hours = Number(report.trip_hours ?? 0);
  const lat = Number(report.lat ?? report.location?.lat);
  const lon = Number(report.lon ?? report.location?.lng);
  const acc = report.gps_accuracy_m != null ? Number(report.gps_accuracy_m) : null;
  const reportedAt = report.reported_at ? new Date(report.reported_at) : new Date();
  const deviceHash = String(report.device_hash || `user-${userId}`);

  if (!species) return { ok: false, reason: 'Species is required.' };
  if (!(qty > 0 && qty <= limits.maxKg)) {
    return { ok: false, reason: `Quantity must be between 0.1 and ${limits.maxKg} kg for ${species}.` };
  }
  if (!(hours > 0 && hours <= limits.maxHours)) {
    return { ok: false, reason: `Trip hours must be between 0.1 and ${limits.maxHours} hours.` };
  }
  if (acc !== null && acc > MAX_GPS_ACCURACY_M) {
    return { ok: false, reason: `GPS accuracy (${Math.round(acc)}m) exceeds ${MAX_GPS_ACCURACY_M}m limit.` };
  }
  if (!isWithinIndiaCoastalBox(lat, lon)) {
    return { ok: false, reason: 'Location is outside the southern Indian coastal fishing box.' };
  }

  // Anti-spam: daily report limit per device
  const dayAgo = new Date(reportedAt.getTime() - 24 * 60 * 60 * 1000);
  const recentCount = await CatchReport.countDocuments({
    device_hash: deviceHash,
    reported_at: { $gte: dayAgo, $lte: reportedAt },
  });
  if (recentCount >= MAX_REPORTS_PER_DAY) {
    return { ok: false, reason: 'Daily report limit reached for this device.' };
  }

  // Anti-spam: impossible boat speed since previous report
  const prev = await CatchReport.findOne({
    device_hash: deviceHash,
    reported_at: { $lt: reportedAt },
    status: 'valid',
  }).sort({ reported_at: -1 });

  if (prev) {
    const dtHours = (reportedAt.getTime() - new Date(prev.reported_at).getTime()) / (1000 * 60 * 60);
    if (dtHours > 0) {
      const distKm = haversineKm(prev.lat, prev.lon, lat, lon);
      const speedKmh = distKm / dtHours;
      if (speedKmh > MAX_BOAT_SPEED_KMH) {
        return { ok: false, reason: `Impossible travel speed (${Math.round(speedKmh)} km/h) since previous report.` };
      }
    }
  }

  return {
    ok: true,
    doc: {
      uuid: String(report.uuid),
      device_hash: deviceHash,
      fisherman_id: userId,
      boat_id: await resolveValidBoatId(report.boat_id || report.boatId, userId),
      species,
      quantity_kg: qty,
      gear: report.gear || 'gill_net',
      trip_hours: hours,
      lat,
      lon,
      gps_accuracy_m: acc,
      reported_at: reportedAt,
      synced_at: new Date(),
      cell_id: getCellId(lat, lon),
      isSynthetic: false,
      source: 'app',
      status: 'valid',
    },
  };
};

// GET /api/v1/catches
const getCatches = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query);
  const filter = {};

  if (req.user.role === 'fisherman') {
    filter.fishermenId = req.user._id;
  } else if (req.user.role === 'officer') {
    const ids = await getDistrictFishermanIds(req.user);
    if (ids !== null) filter.fishermenId = { $in: ids };
  }
  if (req.query.species) filter.species = new RegExp(req.query.species, 'i');
  if (req.query.from) filter.catchDate = { $gte: new Date(req.query.from) };
  if (req.query.to) filter.catchDate = { ...filter.catchDate, $lte: new Date(req.query.to) };

  const [catches, total] = await Promise.all([
    Catch.find(filter)
      .populate('fishermenId', 'name')
      .populate('boatId', 'name registrationNo')
      .skip(skip).limit(limit).sort({ catchDate: -1 }),
    Catch.countDocuments(filter),
  ]);

  res.json({ success: true, data: catches, pagination: paginateMeta(total, page, limit) });
});

// POST /api/v1/catches
const createCatch = asyncHandler(async (req, res) => {
  const body = req.body;
  const catchData = {
    fishermenId: req.user._id,
    syncSource: 'server',
    species: body.species || body.fish_species,
    speciesTamil: body.speciesTamil || body.species_tamil,
    quantity: parseFloat(body.quantity) || 0,
    weight: parseFloat(body.weight) || 0,
    weightUnit: body.weightUnit || body.weight_unit || 'kg',
    earnings: parseFloat(body.earnings) || 0,
    location: body.location || {
      lat: body.catch_lat || null,
      lng: body.catch_lng || null,
      name: body.catch_location_name || null,
    },
    catchDate: body.catchDate || body.catch_date || new Date(),
    notes: body.notes || null,
    boatId: await resolveValidBoatId(body.boatId || body.boat_id, req.user._id),
  };

  const catchRecord = await Catch.create(catchData);
  res.status(201).json({ success: true, message: 'Catch recorded.', data: catchRecord });
});

// POST /api/v1/catches/sync (handles both new CatchReport `reports` and legacy `records`)
const syncCatches = asyncHandler(async (req, res) => {
  const { records = [], reports = [] } = req.body;
  if ((!Array.isArray(records) || records.length === 0) && (!Array.isArray(reports) || reports.length === 0)) {
    return res.status(400).json({ success: false, message: 'No records or reports to sync.' });
  }

  const results = [];
  for (const record of records) {
    try {
      const mapped = mapOfflineRecord(record);
      mapped.boatId = await resolveValidBoatId(mapped.boatId, req.user._id);
      const existing = mapped.localId
        ? await Catch.findOne({ fishermenId: req.user._id, localId: mapped.localId })
        : null;
      const saved = existing || await Catch.create({ ...mapped, fishermenId: req.user._id, syncSource: 'local' });
      results.push({ localId: record.local_id || record.localId, serverId: saved._id, success: true });
    } catch (err) {
      results.push({ localId: record.local_id || record.localId, success: false, error: err.message });
    }
  }

  const reportResults = [];
  let newValidCount = 0;

  for (const rep of reports) {
    try {
      if (!rep.uuid) {
        reportResults.push({ uuid: null, success: false, error: 'uuid is required.' });
        continue;
      }
      const existing = await CatchReport.findOne({ uuid: String(rep.uuid) });
      if (existing) {
        reportResults.push({ uuid: rep.uuid, serverId: existing._id, success: true, duplicate: true });
        continue;
      }

      const check = await validateCatchReport(rep, req.user._id);
      if (!check.ok) {
        reportResults.push({ uuid: rep.uuid, success: false, rejected: true, error: check.reason });
        continue;
      }

      const saved = await CatchReport.create(check.doc);
      newValidCount++;
      reportResults.push({ uuid: rep.uuid, serverId: saved._id, success: true });
    } catch (err) {
      reportResults.push({ uuid: rep.uuid, success: false, error: err.message });
    }
  }

  if (newValidCount > 0) {
    runAggregation().catch((e) => console.warn('Background aggregation error:', e.message));
  }

  res.json({
    success: true,
    message: `Synced ${results.filter((r) => r.success).length + reportResults.filter((r) => r.success).length} item(s).`,
    data: results,
    reportResults,
  });
});

// GET /api/v1/catches/summary/monthly
const getMonthlySummary = asyncHandler(async (req, res) => {
  const { year = new Date().getFullYear(), month } = req.query;
  const matchFilter = { fishermenId: req.user._id };

  if (year && month) {
    matchFilter.catchDate = { $gte: new Date(year, month - 1, 1), $lte: new Date(year, month, 0, 23, 59, 59) };
  } else {
    matchFilter.catchDate = { $gte: new Date(year, 0, 1), $lte: new Date(year, 11, 31, 23, 59, 59) };
  }

  const summary = await Catch.aggregate([
    { $match: matchFilter },
    { $group: { _id: { month: { $month: '$catchDate' }, year: { $year: '$catchDate' } }, totalWeight: { $sum: '$weight' }, totalEarnings: { $sum: '$earnings' }, catchCount: { $sum: 1 }, species: { $addToSet: '$species' } } },
    { $sort: { '_id.year': 1, '_id.month': 1 } },
  ]);

  res.json({ success: true, data: { summary, totalEarnings: summary.reduce((s, m) => s + m.totalEarnings, 0), totalWeight: summary.reduce((s, m) => s + m.totalWeight, 0) } });
});

// GET /api/v1/boat/:boatId/catches (Officer / Incharger review)
const getBoatCatches = asyncHandler(async (req, res) => {
  const { boatId } = req.params;
  const filter = { isSynthetic: false };
  if (boatId && boatId !== 'all') {
    filter.boat_id = boatId;
  }
  if (req.user.role === 'officer') {
    const ids = await getDistrictFishermanIds(req.user);
    if (ids !== null) filter.fisherman_id = { $in: ids };
  }

  const reports = await CatchReport.find(filter)
    .populate('fisherman_id', 'name phone')
    .populate('boat_id', 'name registrationNo')
    .sort({ reported_at: -1 })
    .limit(100);

  res.json({ success: true, data: reports });
});

// PATCH /api/v1/catches/:uuid (Officer marks report as flagged)
const flagCatchReport = asyncHandler(async (req, res) => {
  const { uuid } = req.params;
  const status = req.body.status || 'flagged';
  if (!['valid', 'flagged', 'rejected'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Invalid status.' });
  }

  const report = await CatchReport.findOneAndUpdate(
    { uuid },
    { status },
    { new: true }
  );

  if (!report) {
    return res.status(404).json({ success: false, message: 'Catch report not found.' });
  }

  await runAggregation().catch(() => null);

  res.json({ success: true, message: `Report marked as ${status}.`, data: report });
});

// GET /api/v1/admin/catches/summary (Admin: real vs synthetic counts per cell)
const getCatchReportSummary = asyncHandler(async (req, res) => {
  const rows = await CatchReport.aggregate([
    {
      $group: {
        _id: '$cell_id',
        realCount: { $sum: { $cond: [{ $eq: ['$isSynthetic', false] }, 1, 0] } },
        syntheticCount: { $sum: { $cond: [{ $eq: ['$isSynthetic', true] }, 1, 0] } },
        flaggedCount: { $sum: { $cond: [{ $eq: ['$status', 'flagged'] }, 1, 0] } },
      },
    },
    { $sort: { realCount: -1, syntheticCount: -1 } },
  ]);

  const totals = rows.reduce(
    (acc, r) => {
      acc.real += r.realCount;
      acc.synthetic += r.syntheticCount;
      acc.flagged += r.flaggedCount;
      return acc;
    },
    { real: 0, synthetic: 0, flagged: 0 }
  );

  res.json({ success: true, data: { totals, cells: rows } });
});

// DELETE /api/v1/admin/catches?isSynthetic=true
const deleteSyntheticCatches = asyncHandler(async (req, res) => {
  if (req.query.isSynthetic !== 'true') {
    return res.status(400).json({ success: false, message: 'Pass isSynthetic=true to remove synthetic reports.' });
  }
  const del = await CatchReport.deleteMany({ isSynthetic: true });
  await runAggregation().catch(() => null);
  res.json({
    success: true,
    message: `Removed ${del.deletedCount} synthetic catch reports.`,
    deletedCount: del.deletedCount,
  });
});

// GET /api/v1/admin/catches/reports (Admin: list all catch reports with filters)
const getAllCatchReportsAdmin = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.species && req.query.species !== 'All') filter.species = req.query.species;
  if (req.query.status && req.query.status !== 'All') filter.status = req.query.status;
  if (req.query.source && req.query.source !== 'All') filter.source = req.query.source;
  if (req.query.cell_id) filter.cell_id = req.query.cell_id;

  const reports = await CatchReport.find(filter)
    .populate('fisherman_id', 'name email')
    .populate('boat_id', 'name registrationNo')
    .sort({ reported_at: -1 })
    .limit(500)
    .lean();

  res.json({ success: true, data: reports });
});

// GET /api/v1/admin/catches/feedback/:cellId
const getCellFeedbackAdmin = asyncHandler(async (req, res) => {
  const RecommendationFeedback = require('../models/RecommendationFeedback');
  const votes = await RecommendationFeedback.find({ cell_id: req.params.cellId })
    .sort({ created_at: -1 })
    .limit(50)
    .lean();
  const accurate = votes.filter((v) => v.vote === 'accurate').length;
  const notAccurate = votes.filter((v) => v.vote === 'not_accurate').length;
  res.json({ success: true, data: { accurate, notAccurate, votes } });
});

module.exports = {
  getCatches,
  createCatch,
  syncCatches,
  getMonthlySummary,
  getBoatCatches,
  flagCatchReport,
  getCatchReportSummary,
  deleteSyntheticCatches,
  getAllCatchReportsAdmin,
  getCellFeedbackAdmin,
};
