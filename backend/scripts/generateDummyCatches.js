require('dotenv').config();
const crypto = require('crypto');
const connectDB = require('../src/config/db');
const CatchReport = require('../src/models/CatchReport');
const { getCellId, distanceToImblKm } = require('../src/utils/catchGeo');
const { runAggregation } = require('../src/services/recommendationAggregator');

// Coastal water zones along Southern India (at least 15km away from IMBL)
const COASTAL_BOXES = [
  { name: 'Chennai Offshore', latMin: 12.85, latMax: 13.25, lonMin: 80.32, lonMax: 80.55 },
  { name: 'Cuddalore Offshore', latMin: 11.65, latMax: 11.95, lonMin: 79.82, lonMax: 80.10 },
  { name: 'Nagapattinam North', latMin: 10.65, latMax: 11.05, lonMin: 79.92, lonMax: 80.15 },
  { name: 'Thoothukudi Offshore', latMin: 8.65, latMax: 8.95, lonMin: 78.22, lonMax: 78.52 },
  { name: 'Kanyakumari West', latMin: 8.02, latMax: 8.22, lonMin: 77.20, lonMax: 77.52 },
  { name: 'Vizhinjam / Kollam', latMin: 8.32, latMax: 8.85, lonMin: 76.62, lonMax: 76.95 },
  { name: 'Kochi Offshore', latMin: 9.85, latMax: 10.15, lonMin: 75.95, lonMax: 76.22 },
];

const SPECIES = ['Mackerel', 'Sardine', 'Tuna', 'Pomfret', 'Seer Fish', 'Prawn', 'Squid'];
const GEARS = ['gill_net', 'trawl', 'hook_line', 'ring_seine'];

const generate = async () => {
  await connectDB();

  await CatchReport.deleteMany({ isSynthetic: true });

  const reports = [];
  let attempts = 0;
  const now = Date.now();

  while (reports.length < 150 && attempts < 1000) {
    attempts++;
    const box = COASTAL_BOXES[attempts % COASTAL_BOXES.length];
    const lat = Number((box.latMin + Math.random() * (box.latMax - box.latMin)).toFixed(5));
    const lon = Number((box.lonMin + Math.random() * (box.lonMax - box.lonMin)).toFixed(5));

    // Rule 9.4: Check >= 10 km from IMBL and on Indian side
    const imbl = distanceToImblKm(lat, lon);
    if (imbl.side !== 'IN' || imbl.distKm < 10) continue;

    const species = SPECIES[Math.floor(Math.random() * SPECIES.length)];
    const gear = GEARS[Math.floor(Math.random() * GEARS.length)];
    const trip_hours = Number((2 + Math.random() * 10).toFixed(1));
    const quantity_kg = Number((15 + Math.random() * 185).toFixed(1));
    const ageDays = Math.random() * 25;
    const reported_at = new Date(now - ageDays * 24 * 60 * 60 * 1000);

    reports.push({
      uuid: crypto.randomUUID(),
      device_hash: `dummy-device-${(attempts % 12) + 1}`,
      species,
      quantity_kg,
      gear,
      trip_hours,
      lat,
      lon,
      gps_accuracy_m: 12,
      reported_at,
      synced_at: new Date(),
      cell_id: getCellId(lat, lon),
      isSynthetic: true,
      source: 'dummy-v1',
      status: 'valid',
    });
  }

  await CatchReport.insertMany(reports);
  const agg = await runAggregation();

  console.log(`✅ Generated ${reports.length} synthetic catch reports. Aggregated:`, agg);
  process.exit(0);
};

generate().catch((err) => {
  console.error('❌ Synthetic generator failed:', err);
  process.exit(1);
});
