const axios = require('axios');
const cheerio = require('cheerio');
const crypto = require('crypto');
const HarbourPrice = require('../models/HarbourPrice');
const PriceRun = require('../models/PriceRun');
const { PRICE_MARKETS, FMPIS_COMPLIANCE } = require('../config/priceMarkets');

const REQUIRED_HEADERS = [
  'name of species',
  'small',
  'medium',
  'large',
  'price updated on',
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const parsePriceNumber = (raw) => {
  if (raw == null) return 0;
  const cleaned = String(raw).replace(/[₹$,\s]/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned.toLowerCase() === 'na') return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : 0;
};

const parseUpdateDate = (raw) => {
  if (!raw) return null;
  const s = String(raw).trim();
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, dd, mm, yyyy] = dmy;
    const d = new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd)));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  // YYYY-MM-DD
  const ymd = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymd) {
    const [, yyyy, mm, dd] = ymd;
    const d = new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd)));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

/**
 * Pure unit-testable HTML parser for FMPIS price tables (Section 9.4)
 */
const parseFmpisHtml = (html, { market, state = 'Tamil Nadu' }) => {
  const $ = cheerio.load(html);
  const tables = $('table');
  if (!tables.length) {
    throw new Error('No table found on FMPIS page.');
  }

  let targetTable = null;
  let foundHeaders = [];

  tables.each((_, tbl) => {
    const ths = $(tbl)
      .find('tr')
      .first()
      .find('th, td')
      .map((__, el) => $(el).text().trim().toLowerCase())
      .get();

    const hasAll = REQUIRED_HEADERS.every((reqH) => ths.some((h) => h.includes(reqH)));
    if (hasAll) {
      targetTable = $(tbl);
      foundHeaders = ths;
      return false;
    }
    if (ths.length > foundHeaders.length) foundHeaders = ths;
  });

  if (!targetTable) {
    throw new Error(`Table header mismatch. Found headers: [${foundHeaders.join(', ')}]`);
  }

  const colIdx = {
    species: foundHeaders.findIndex((h) => h.includes('name of species')),
    small: foundHeaders.findIndex((h) => h.includes('small')),
    medium: foundHeaders.findIndex((h) => h.includes('medium')),
    large: foundHeaders.findIndex((h) => h.includes('large')),
    updatedOn: foundHeaders.findIndex((h) => h.includes('price updated on')),
  };

  const rows = [];
  let rowsSkipped = 0;

  targetTable.find('tr').slice(1).each((_, tr) => {
    const textAll = $(tr).text().trim();
    if (!textAll || textAll.toLowerCase().includes('no records found')) {
      return;
    }

    const cells = $(tr)
      .find('td')
      .map((__, td) => $(td).text().trim())
      .get();

    if (cells.length < 5) {
      rowsSkipped++;
      return;
    }

    const species = cells[colIdx.species];
    const updatedOn = parseUpdateDate(cells[colIdx.updatedOn]);
    if (!species || !updatedOn) {
      rowsSkipped++;
      return;
    }

    const grades = [
      { sizeGrade: 'small', price: parsePriceNumber(cells[colIdx.small]) },
      { sizeGrade: 'medium', price: parsePriceNumber(cells[colIdx.medium]) },
      { sizeGrade: 'large', price: parsePriceNumber(cells[colIdx.large]) },
    ];

    let anyPositive = false;
    for (const g of grades) {
      if (g.price > 0) {
        anyPositive = true;
        rows.push({
          state,
          market,
          species,
          sizeGrade: g.sizeGrade,
          price: g.price,
          updatedOn,
        });
      } else {
        rowsSkipped++;
      }
    }

    if (!anyPositive) {
      // already counted in rowsSkipped
    }
  });

  return { rows, rowsSkipped };
};

const upsertParsedRows = async (rows, { source = 'FMPIS scrape', runObjectId = null, retrievedAt = new Date() }) => {
  let saved = 0;
  for (const row of rows) {
    await HarbourPrice.findOneAndUpdate(
      {
        market: row.market,
        species: row.species,
        sizeGrade: row.sizeGrade,
        updatedOn: row.updatedOn,
      },
      {
        $set: {
          state: row.state || 'Tamil Nadu',
          price: row.price,
          source,
          runId: runObjectId,
          retrievedAt,
        },
      },
      { upsert: true, new: true }
    );
    saved++;
  }
  return saved;
};

/**
 * Scheduled Daily Scraper Job (Section 9.3)
 */
const runFmpisScraper = async ({ force = false, delayMs = 5000 } = {}) => {
  const runIdStr = `run-${crypto.randomUUID().slice(0, 8)}`;
  const startedAt = new Date();

  const allApproved =
    FMPIS_COMPLIANCE.scraperEnabled &&
    FMPIS_COMPLIANCE.facultyApproved &&
    FMPIS_COMPLIANCE.robotsChecked &&
    FMPIS_COMPLIANCE.termsChecked &&
    FMPIS_COMPLIANCE.requestMethodRecorded;

  if (!force && !allApproved) {
    const runDoc = await PriceRun.create({
      runId: runIdStr,
      startedAt,
      finishedAt: new Date(),
      status: 'skipped',
      marketsAttempted: 0,
      rowsSaved: 0,
      rowsSkipped: 0,
      lastError: 'Scraper disabled: Section 6 compliance/market confirmation items are still Pending.',
    });
    return runDoc;
  }

  const runDoc = await PriceRun.create({
    runId: runIdStr,
    startedAt,
    status: 'ok',
  });

  let marketsAttempted = 0;
  let rowsSaved = 0;
  let rowsSkipped = 0;
  let consecutiveFailures = 0;
  let lastError = null;
  let lastHttpStatus = null;
  let stoppedEarly = false;

  for (let i = 0; i < PRICE_MARKETS.length; i++) {
    const cfg = PRICE_MARKETS[i];
    if (i > 0) {
      await sleep(delayMs); // S7: >= 5 seconds between markets
    }

    marketsAttempted++;
    try {
      const response = await axios.get(FMPIS_COMPLIANCE.baseUrl, {
        params: { state: cfg.state, market: cfg.market },
        timeout: 15000,
        headers: {
          'User-Agent': `OceanConnect-StudentProject/1.0 (+mailto:${FMPIS_COMPLIANCE.contactEmail})`,
          Accept: 'text/html,application/xhtml+xml',
        },
        validateStatus: () => true,
      });

      lastHttpStatus = response.status;
      if (response.status === 403 || response.status === 429) {
        lastError = `HTTP ${response.status} received for ${cfg.market}. Stopping job for the day.`;
        stoppedEarly = true;
        break;
      }
      if (response.status >= 400) {
        throw new Error(`HTTP ${response.status} for ${cfg.market}`);
      }

      const parsed = parseFmpisHtml(response.data, { market: cfg.market, state: cfg.state });
      const retrievedAt = new Date();
      if (parsed.rows.length > 0) {
        rowsSaved += await upsertParsedRows(parsed.rows, {
          source: 'FMPIS scrape',
          runObjectId: runDoc._id,
          retrievedAt,
        });
      }
      rowsSkipped += parsed.rowsSkipped;
      consecutiveFailures = 0;
    } catch (err) {
      consecutiveFailures++;
      lastError = err.message;
      if (consecutiveFailures >= 3) {
        lastError = `3 consecutive market failures. Last error: ${err.message}`;
        stoppedEarly = true;
        break;
      }
    }
  }

  let finalStatus = 'ok';
  if (stoppedEarly) {
    finalStatus = rowsSaved > 0 ? 'partial' : 'skipped';
  } else if (lastError && rowsSaved === 0) {
    finalStatus = 'failed';
  } else if (lastError) {
    finalStatus = 'partial';
  }

  runDoc.finishedAt = new Date();
  runDoc.status = finalStatus;
  runDoc.marketsAttempted = marketsAttempted;
  runDoc.rowsSaved = rowsSaved;
  runDoc.rowsSkipped = rowsSkipped;
  runDoc.lastError = lastError;
  runDoc.httpStatus = lastHttpStatus;
  await runDoc.save();

  // Section 9.6: Alert developer if failed/skipped 2 days in a row
  const lastTwo = await PriceRun.find().sort({ startedAt: -1 }).limit(2).lean();
  if (lastTwo.length === 2 && lastTwo.every((r) => r.status === 'failed' || r.status === 'skipped')) {
    console.warn('⚠️ [FMPIS Alert] Two consecutive FMPIS runs failed or were skipped. Notify developer:', lastError);
  }

  return runDoc;
};

module.exports = {
  parsePriceNumber,
  parseUpdateDate,
  parseFmpisHtml,
  upsertParsedRows,
  runFmpisScraper,
};
