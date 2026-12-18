const Recommendation = require('../models/Recommendation');
const RecommendationFeedback = require('../models/RecommendationFeedback');
const { runAggregation } = require('../services/recommendationAggregator');
const asyncHandler = require('../middleware/asyncHandler');

// GET /api/v1/recommendations?bbox=minLon,minLat,maxLon,maxLat&species=...
const getRecommendations = asyncHandler(async (req, res) => {
  const count = await Recommendation.countDocuments();
  if (count === 0) {
    await runAggregation();
  }

  const filter = {};
  if (req.query.species && req.query.species !== 'All') {
    filter.species = new RegExp(`^${req.query.species.trim()}$`, 'i');
  }

  if (req.query.bbox) {
    const parts = req.query.bbox.split(',').map(Number);
    if (parts.length === 4 && parts.every((n) => !Number.isNaN(n))) {
      const [minLon, minLat, maxLon, maxLat] = parts;
      filter.center_lat = { $gte: minLat, $lte: maxLat };
      filter.center_lon = { $gte: minLon, $lte: maxLon };
    }
  }

  const recs = await Recommendation.find(filter).sort({ catch_per_hour_kg: -1 }).limit(300).lean();
  const hasSynthetic = recs.some((r) => r.synthetic_weight > 0);

  res.json({
    success: true,
    hasSynthetic,
    data: recs,
  });
});

// GET /api/v1/recommendations/file
const getRecommendationFile = asyncHandler(async (req, res) => {
  const count = await Recommendation.countDocuments();
  if (count === 0) {
    await runAggregation();
  }

  const recs = await Recommendation.find().sort({ catch_per_hour_kg: -1 }).lean();
  const hasSynthetic = recs.some((r) => r.synthetic_weight > 0);

  res.json({
    success: true,
    generatedAt: new Date().toISOString(),
    hasSynthetic,
    data: recs,
  });
});

// POST /api/v1/feedback
const submitFeedback = asyncHandler(async (req, res) => {
  const { cell_id, species, device_hash, vote } = req.body;
  if (!cell_id || !species || !['accurate', 'not_accurate'].includes(vote)) {
    return res.status(400).json({
      success: false,
      error: 'cell_id, species, and vote ("accurate" | "not_accurate") are required.',
      message: 'cell_id, species, and vote ("accurate" | "not_accurate") are required.',
    });
  }

  const fb = await RecommendationFeedback.create({
    cell_id: String(cell_id),
    species: String(species),
    device_hash: device_hash || `user-${req.user._id}`,
    fisherman_id: req.user._id,
    vote,
  });

  res.status(201).json({
    success: true,
    message: 'Feedback recorded.',
    data: fb,
  });
});

module.exports = { getRecommendations, getRecommendationFile, submitFeedback };
