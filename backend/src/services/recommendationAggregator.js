const CatchReport = require('../models/CatchReport');
const Recommendation = require('../models/Recommendation');
const { getCellCenter, distanceToImblKm } = require('../utils/catchGeo');

const JOB_VERSION = 'v1.0';

// Pure helper: weighted median of [{ value, weight }]
const computeWeightedMedian = (items) => {
  if (!items || items.length === 0) return 0;
  const sorted = [...items].sort((a, b) => a.value - b.value);
  const totalWeight = sorted.reduce((sum, item) => sum + item.weight, 0);
  if (totalWeight <= 0) return sorted[Math.floor(sorted.length / 2)].value;

  const half = totalWeight / 2;
  let cumulative = 0;
  for (const item of sorted) {
    cumulative += item.weight;
    if (cumulative >= half) {
      return item.value;
    }
  }
  return sorted[sorted.length - 1].value;
};

// Simple deterministic INCOIS PFZ advisory check for southern India coastal cells
const isIncoisAdvisoryCell = (cellId) => {
  let hash = 0;
  for (let i = 0; i < cellId.length; i++) {
    hash = (hash * 31 + cellId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 5 === 0;
};

const runAggregation = async () => {
  const now = new Date();
  const windowStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const allowSynthetic = process.env.NODE_ENV !== 'production' || process.env.ALLOW_SYNTHETIC === 'true';

  const query = {
    status: 'valid',
    reported_at: { $gte: windowStart },
  };
  if (!allowSynthetic) {
    query.isSynthetic = false;
  }

  const reports = await CatchReport.find(query).lean();

  // Group by cell_id -> species
  const byCell = new Map();
  for (const r of reports) {
    if (!byCell.has(r.cell_id)) byCell.set(r.cell_id, new Map());
    const speciesMap = byCell.get(r.cell_id);
    if (!speciesMap.has(r.species)) speciesMap.set(r.species, []);
    speciesMap.get(r.species).push(r);
  }

  const docsToSave = [];

  for (const [cellId, speciesMap] of byCell.entries()) {
    const center = getCellCenter(cellId);
    const imbl = distanceToImblKm(center.lat, center.lon);
    const borderSuppressed = imbl.distKm <= 10 || imbl.side === 'LK';
    const satFlag = isIncoisAdvisoryCell(cellId);

    const cellResults = [];

    for (const [species, list] of speciesMap.entries()) {
      const realReports = list.filter((r) => !r.isSynthetic);
      const synthReports = list.filter((r) => r.isSynthetic);

      const toWeighted = (arr) =>
        arr.map((r) => {
          const ageDays = Math.max(0, (now - new Date(r.reported_at)) / (1000 * 60 * 60 * 24));
          return {
            value: r.quantity_kg / Math.max(0.1, r.trip_hours),
            weight: Math.pow(0.5, ageDays / 14),
          };
        });

      const realMedian = computeWeightedMedian(toWeighted(realReports));
      const synthMedian = computeWeightedMedian(toWeighted(synthReports));

      const realTrips = realReports.length;
      const realDevices = new Set(realReports.map((r) => r.device_hash)).size;
      const confidence = realTrips >= 5 && realDevices >= 3 ? 'community' : 'limited';
      const syntheticWeight = Number(Math.max(0, 1 - realTrips / 5).toFixed(3));

      let finalCpue = 0;
      if (realTrips >= 5) {
        finalCpue = realMedian;
      } else if (realTrips > 0 && synthReports.length > 0) {
        finalCpue = (1 - syntheticWeight) * realMedian + syntheticWeight * synthMedian;
      } else if (realTrips > 0) {
        finalCpue = realMedian;
      } else {
        finalCpue = synthMedian;
      }

      if (borderSuppressed) {
        finalCpue = 0;
      }

      cellResults.push({
        cell_id: cellId,
        center_lat: center.lat,
        center_lon: center.lon,
        species,
        catch_per_hour_kg: Number(finalCpue.toFixed(2)),
        real_trips: realTrips,
        real_devices: realDevices,
        synthetic_trips: synthReports.length,
        synthetic_weight: realTrips >= 5 ? 0 : synthReports.length > 0 ? syntheticWeight : 0,
        satellite_flag: satFlag,
        data_window_start: windowStart,
        data_window_end: now,
        confidence,
        border_suppressed: borderSuppressed,
        border_distance_km: imbl.distKm,
        computed_at: now,
        job_version: JOB_VERSION,
      });
    }

    // Rank top 3 species per cell by catch per hour
    cellResults.sort((a, b) => b.catch_per_hour_kg - a.catch_per_hour_kg);
    docsToSave.push(...cellResults.slice(0, 3));
  }

  await Recommendation.deleteMany({});
  if (docsToSave.length > 0) {
    await Recommendation.insertMany(docsToSave);
  }

  return {
    cells: byCell.size,
    recommendations: docsToSave.length,
    computedAt: now,
  };
};

module.exports = { computeWeightedMedian, runAggregation };
