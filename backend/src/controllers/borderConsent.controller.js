const BorderConsent = require('../models/BorderConsent');
const User = require('../models/User');
const asyncHandler = require('../middleware/asyncHandler');

// GET /api/v1/consent/fisherman/:id
const getConsent = asyncHandler(async (req, res) => {
  const targetId = req.params.id;
  if (req.user.role === 'fisherman' && req.user._id.toString() !== targetId) {
    return res.status(403).json({
      success: false,
      error: 'Not authorized to view another fisherman consent.',
      message: 'Not authorized to view another fisherman consent.',
    });
  }

  let consent = await BorderConsent.findOne({ fishermanId: targetId });
  if (!consent) {
    consent = {
      fishermanId: targetId,
      enabled: false,
      consentGivenAt: null,
      consentWithdrawnAt: null,
      consentTextVersion: 'v1.0',
    };
  }

  res.json({ success: true, data: consent });
});

// POST /api/v1/consent/fisherman/:id
const recordConsent = asyncHandler(async (req, res) => {
  const targetId = req.params.id;
  if (req.user._id.toString() !== targetId) {
    return res.status(403).json({
      success: false,
      error: 'You can only update your own consent.',
      message: 'You can only update your own consent.',
    });
  }

  const { action = 'grant', consentTextVersion = 'v1.0' } = req.body;
  const now = new Date();

  const update =
    action === 'withdraw'
      ? {
          consentWithdrawnAt: now,
          consentTextVersion,
        }
      : {
          enabled: true,
          consentGivenAt: now,
          consentWithdrawnAt: null,
          consentTextVersion,
        };

  const consent = await BorderConsent.findOneAndUpdate(
    { fishermanId: targetId },
    { $set: update, $setOnInsert: { fishermanId: targetId } },
    { upsert: true, new: true }
  );

  res.json({
    success: true,
    message: action === 'withdraw' ? 'Consent withdrawn.' : 'Consent recorded.',
    data: consent,
  });
});

// PUT /api/v1/consent/fisherman/:id/enable
const enableBorderAlert = asyncHandler(async (req, res) => {
  const targetId = req.params.id;
  const targetUser = await User.findById(targetId);
  if (!targetUser || targetUser.role !== 'fisherman') {
    return res.status(404).json({
      success: false,
      error: 'Fisherman not found.',
      message: 'Fisherman not found.',
    });
  }

  const enabled = Boolean(req.body.enabled);
  const consent = await BorderConsent.findOneAndUpdate(
    { fishermanId: targetId },
    {
      $set: {
        enabled,
        inchargerId: req.user._id,
      },
      $setOnInsert: { fishermanId: targetId },
    },
    { upsert: true, new: true }
  );

  res.json({
    success: true,
    message: `Border alert ${enabled ? 'enabled' : 'disabled'} for ${targetUser.name}.`,
    data: consent,
  });
});

module.exports = { getConsent, recordConsent, enableBorderAlert };
