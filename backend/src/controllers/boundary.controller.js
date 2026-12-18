const fs = require('fs');
const path = require('path');
const BoundaryVersion = require('../models/BoundaryVersion');
const asyncHandler = require('../middleware/asyncHandler');

const STORAGE_ROOT = path.resolve(__dirname, '../../storage/boundary');

const sanitizeSegment = (seg) => {
  if (!seg || typeof seg !== 'string') return null;
  if (seg.includes('..') || seg.includes('/') || seg.includes('\\')) return null;
  return seg.trim();
};

const ensureDefaultSeeded = async (region = 'IN-LK') => {
  const existing = await BoundaryVersion.findOne({ region, status: 'published' }).sort({ createdAt: -1 });
  if (existing) return existing;

  const defaultManifestPath = path.join(STORAGE_ROOT, '2026.12.1', 'manifest.json');
  if (fs.existsSync(defaultManifestPath)) {
    const raw = JSON.parse(fs.readFileSync(defaultManifestPath, 'utf8'));
    const created = await BoundaryVersion.findOneAndUpdate(
      { version: raw.version },
      {
        $setOnInsert: {
          version: raw.version,
          region: raw.region || 'IN-LK',
          source_name: raw.source_name,
          source_date: raw.source_date,
          approved_by: raw.approved_by || 'PENDING',
          alert_thresholds_km: raw.alert_thresholds_km || { caution: 2, danger: 0.5 },
          files: raw.files || [],
          status: 'published',
        },
      },
      { upsert: true, new: true }
    );
    return created;
  }
  return null;
};

// GET /api/v1/boundary/manifest?region=IN-LK
const getManifest = asyncHandler(async (req, res) => {
  const region = (req.query.region || 'IN-LK').trim();
  let versionDoc = await BoundaryVersion.findOne({ region, status: 'published' }).sort({ createdAt: -1 });

  if (!versionDoc) {
    versionDoc = await ensureDefaultSeeded(region);
  }

  if (!versionDoc) {
    return res.status(404).json({
      success: false,
      error: 'No published boundary dataset found for this region.',
      message: 'No published boundary dataset found for this region.',
    });
  }

  const files = (versionDoc.files || []).map((f) => ({
    type: f.type,
    name: f.name,
    size_bytes: f.size_bytes,
    sha256: f.sha256,
    url: f.url || `/api/v1/boundary/files/${versionDoc.version}/${f.name}`,
  }));

  res.json({
    success: true,
    data: {
      id: versionDoc._id,
      version: versionDoc.version,
      region: versionDoc.region,
      source_name: versionDoc.source_name,
      source_date: versionDoc.source_date,
      approved_by: versionDoc.approved_by,
      alert_thresholds_km: versionDoc.alert_thresholds_km,
      status: versionDoc.status,
      files,
    },
  });
});

// GET /api/v1/boundary/files/:version/:name (supports HTTP Range requests)
const downloadBoundaryFile = asyncHandler(async (req, res) => {
  const version = sanitizeSegment(req.params.version);
  const name = sanitizeSegment(req.params.name);

  if (!version || !name) {
    return res.status(400).json({ success: false, error: 'Invalid file path.', message: 'Invalid file path.' });
  }

  const filePath = path.join(STORAGE_ROOT, version, name);
  if (!filePath.startsWith(STORAGE_ROOT) || !fs.existsSync(filePath)) {
    return res.status(404).json({ success: false, error: 'Boundary file not found.', message: 'Boundary file not found.' });
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const contentType = name.endsWith('.geojson') ? 'application/geo+json' : 'application/octet-stream';

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);

  const range = req.headers.range;
  if (range) {
    const match = range.match(/bytes=(\d+)-(\d*)/);
    if (!match) {
      return res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
    }
    const start = parseInt(match[1], 10);
    const end = match[2] ? Math.min(parseInt(match[2], 10), fileSize - 1) : fileSize - 1;

    if (start >= fileSize || start > end) {
      return res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
    }

    const chunkSize = end - start + 1;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', chunkSize);
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.status(200);
    res.setHeader('Content-Length', fileSize);
    fs.createReadStream(filePath).pipe(res);
  }
});

// GET /api/v1/admin/boundary-versions
const listBoundaryVersions = asyncHandler(async (req, res) => {
  await ensureDefaultSeeded('IN-LK');
  const versions = await BoundaryVersion.find().sort({ createdAt: -1 });
  res.json({ success: true, data: versions });
});

// POST /api/v1/admin/boundary-versions
const createBoundaryVersion = asyncHandler(async (req, res) => {
  const { version, region, source_name, source_date, approved_by, files, alert_thresholds_km, status } = req.body;
  if (!version || !source_name || !source_date) {
    return res.status(400).json({
      success: false,
      error: 'version, source_name, and source_date are required.',
      message: 'version, source_name, and source_date are required.',
    });
  }

  const created = await BoundaryVersion.create({
    version: version.trim(),
    region: region || 'IN-LK',
    source_name,
    source_date,
    approved_by: approved_by || 'PENDING',
    files: files || [],
    alert_thresholds_km: alert_thresholds_km || { caution: 2, danger: 0.5 },
    status: status || 'draft',
  });

  res.status(201).json({ success: true, data: created });
});

// PATCH /api/v1/admin/boundary-versions/:id
const updateBoundaryVersionStatus = asyncHandler(async (req, res) => {
  const { status, approved_by } = req.body;
  if (status && !['draft', 'published', 'retired'].includes(status)) {
    return res.status(400).json({ success: false, error: 'Invalid status.', message: 'Invalid status.' });
  }

  const doc = await BoundaryVersion.findById(req.params.id);
  if (!doc) {
    return res.status(404).json({ success: false, error: 'Boundary version not found.', message: 'Boundary version not found.' });
  }

  if (status) doc.status = status;
  if (approved_by) doc.approved_by = approved_by;
  await doc.save();

  res.json({ success: true, data: doc });
});

module.exports = {
  getManifest,
  downloadBoundaryFile,
  listBoundaryVersions,
  createBoundaryVersion,
  updateBoundaryVersionStatus,
};
