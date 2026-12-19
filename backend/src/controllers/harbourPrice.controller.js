const HarbourPrice = require('../models/HarbourPrice');
const PriceRun = require('../models/PriceRun');
const { PRICE_MARKETS, FMPIS_COMPLIANCE } = require('../config/priceMarkets');
const { parsePriceNumber, parseUpdateDate, upsertParsedRows } = require('../services/fmpisScraper.service');
const asyncHandler = require('../middleware/asyncHandler');

// GET /api/v1/harbour-prices/markets
const getMarkets = asyncHandler(async (req, res) => {
  const results = await Promise.all(
    PRICE_MARKETS.map(async (m) => {
      const latest = await HarbourPrice.findOne({ market: m.market })
        .sort({ updatedOn: -1, retrievedAt: -1 })
        .lean();
      return {
        state: m.state,
        market: m.market,
        confirmed: m.confirmed,
        latestUpdatedOn: latest?.updatedOn || null,
        latestRetrievedAt: latest?.retrievedAt || null,
      };
    })
  );

  res.json({ success: true, data: results });
});

// GET /api/v1/harbour-prices/latest?market=...
const getLatestPrices = asyncHandler(async (req, res) => {
  const market = (req.query.market || PRICE_MARKETS[0].market).trim();

  // Group by species + sizeGrade, picking newest updatedOn
  const docs = await HarbourPrice.aggregate([
    { $match: { market } },
    { $sort: { updatedOn: -1, retrievedAt: -1 } },
    {
      $group: {
        _id: { species: '$species', sizeGrade: '$sizeGrade' },
        doc: { $first: '$$ROOT' },
      },
    },
    { $replaceRoot: { newRoot: '$doc' } },
    { $sort: { species: 1, sizeGrade: 1 } },
  ]);

  // Also group into species rows { species, small, medium, large, updatedOn, retrievedAt, source }
  const bySpecies = new Map();
  let newestUpdatedOn = null;
  let newestRetrievedAt = null;

  for (const d of docs) {
    if (!bySpecies.has(d.species)) {
      bySpecies.set(d.species, {
        species: d.species,
        market: d.market,
        state: d.state,
        small: null,
        medium: null,
        large: null,
        updatedOn: d.updatedOn,
        retrievedAt: d.retrievedAt,
        source: d.source,
      });
    }
    const entry = bySpecies.get(d.species);
    entry[d.sizeGrade] = d.price;
    if (new Date(d.updatedOn) > new Date(entry.updatedOn)) entry.updatedOn = d.updatedOn;
    if (new Date(d.retrievedAt) > new Date(entry.retrievedAt)) entry.retrievedAt = d.retrievedAt;

    if (!newestUpdatedOn || new Date(d.updatedOn) > new Date(newestUpdatedOn)) newestUpdatedOn = d.updatedOn;
    if (!newestRetrievedAt || new Date(d.retrievedAt) > new Date(newestRetrievedAt)) newestRetrievedAt = d.retrievedAt;
  }

  const ageDays = newestUpdatedOn
    ? (Date.now() - new Date(newestUpdatedOn).getTime()) / (1000 * 60 * 60 * 24)
    : null;

  res.json({
    success: true,
    market,
    state: 'Tamil Nadu',
    newestUpdatedOn,
    newestRetrievedAt,
    isStale: ageDays !== null && ageDays > 2,
    data: Array.from(bySpecies.values()),
    raw: docs,
  });
});

// GET /api/v1/admin/price-runs?limit=30
const getPriceRuns = asyncHandler(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 30, 100);
  const runs = await PriceRun.find().sort({ startedAt: -1 }).limit(limit).lean();
  res.json({ success: true, data: runs });
});

// GET /api/v1/admin/price-status
const getPriceStatus = asyncHandler(async (req, res) => {
  const [lastSuccess, lastRun, markets] = await Promise.all([
    PriceRun.findOne({ status: { $in: ['ok', 'partial'] } }).sort({ startedAt: -1 }).lean(),
    PriceRun.findOne().sort({ startedAt: -1 }).lean(),
    Promise.all(
      PRICE_MARKETS.map(async (m) => {
        const latest = await HarbourPrice.findOne({ market: m.market }).sort({ updatedOn: -1 }).lean();
        const count = await HarbourPrice.countDocuments({ market: m.market });
        const ageDays = latest?.updatedOn
          ? Number(((Date.now() - new Date(latest.updatedOn).getTime()) / (1000 * 60 * 60 * 24)).toFixed(1))
          : null;
        return {
          state: m.state,
          market: m.market,
          confirmed: m.confirmed,
          rowCount: count,
          newestUpdatedOn: latest?.updatedOn || null,
          ageDays,
        };
      })
    ),
  ]);

  res.json({
    success: true,
    data: {
      compliance: FMPIS_COMPLIANCE,
      lastSuccess,
      lastRun,
      markets,
    },
  });
});

// POST /api/v1/admin/harbour-prices (Manual CSV import fallback)
const importManualCsv = asyncHandler(async (req, res) => {
  const { market, csvText } = req.body;
  if (!market || !csvText) {
    return res.status(400).json({
      success: false,
      message: 'market and csvText are required.',
    });
  }

  const lines = String(csvText)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsedRows = [];
  let skipped = 0;

  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (i === 0 && cols[0]?.toLowerCase().includes('species')) continue;
    if (cols.length < 5) {
      skipped++;
      continue;
    }

    const [species, smallRaw, mediumRaw, largeRaw, dateRaw] = cols;
    const updatedOn = parseUpdateDate(dateRaw);
    if (!species || !updatedOn) {
      skipped++;
      continue;
    }

    const grades = [
      { sizeGrade: 'small', price: parsePriceNumber(smallRaw) },
      { sizeGrade: 'medium', price: parsePriceNumber(mediumRaw) },
      { sizeGrade: 'large', price: parsePriceNumber(largeRaw) },
    ];

    for (const g of grades) {
      if (g.price > 0) {
        parsedRows.push({
          state: 'Tamil Nadu',
          market: market.trim(),
          species,
          sizeGrade: g.sizeGrade,
          price: g.price,
          updatedOn,
        });
      } else {
        skipped++;
      }
    }
  }

  const saved = await upsertParsedRows(parsedRows, {
    source: 'manual',
    runObjectId: null,
    retrievedAt: new Date(),
  });

  res.status(201).json({
    success: true,
    message: `Imported ${saved} price record(s) for ${market}. Skipped ${skipped} empty/invalid cell(s).`,
    data: { saved, skipped },
  });
});

module.exports = {
  getMarkets,
  getLatestPrices,
  getPriceRuns,
  getPriceStatus,
  importManualCsv,
};
