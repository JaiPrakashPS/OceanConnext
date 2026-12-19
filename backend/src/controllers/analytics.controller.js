const asyncHandler = require('../middleware/asyncHandler');
const { getDistrictFishermanIds } = require('../utils/officerScope');

const safeCount = async (model, filter = {}) => {
  try { return await model.countDocuments(filter); } catch { return 0; }
};

const getOverview = asyncHandler(async (req, res) => {
  const User       = require('../models/User');
  const Catch      = require('../models/Catch');
  const SosRequest = require('../models/SosRequest');
  const Boat       = require('../models/Boat');
  const FishingZone = require('../models/FishingZone');
  const Complaint  = require('../models/Complaint');

  const ids = await getDistrictFishermanIds(req.user);
  const fFilter = ids !== null ? { _id: { $in: ids }, role: 'fisherman' } : { role: 'fisherman' };
  const cFilter = ids !== null ? { fishermenId: { $in: ids } } : {};
  const bFilter = ids !== null ? { ownerId: { $in: ids } } : {};
  const sPendingFilter = ids !== null ? { status: 'pending', fishermenId: { $in: ids } } : { status: 'pending' };
  const sTotalFilter = ids !== null ? { fishermenId: { $in: ids } } : {};

  const [fishermen, officers, catches, sosPending, sosTotal, boats, zones, complaintOpen] = await Promise.all([
    safeCount(User, fFilter),
    safeCount(User, { role: 'officer' }),
    safeCount(Catch, cFilter),
    safeCount(SosRequest, sPendingFilter),
    safeCount(SosRequest, sTotalFilter),
    safeCount(Boat, bFilter),
    safeCount(FishingZone, { isActive: true }),
    safeCount(Complaint, { status: { $in: ['open', 'under_review'] } }),
  ]);

  res.json({
    success: true,
    data: {
      fishermen:  { total: fishermen },
      officers:   { total: officers },
      catches:    { total: catches },
      boats:      { total: boats },
      zones:      { total: zones },
      sos:        { total: sosTotal, pending: sosPending },
      complaints: { open: complaintOpen },
    },
  });
});

const getCatchAnalytics = asyncHandler(async (req, res) => {
  const Catch = require('../models/Catch');
  const year = parseInt(req.query.year) || new Date().getFullYear();
  const [monthlyStats, topSpecies] = await Promise.all([
    Catch.aggregate([
      { $match: { catchDate: { $gte: new Date(year, 0, 1), $lte: new Date(year, 11, 31, 23, 59, 59) } } },
      { $group: { _id: { month: { $month: '$catchDate' } }, totalWeight: { $sum: '$weight' }, totalEarnings: { $sum: '$earnings' }, catchCount: { $sum: 1 } } },
      { $sort: { '_id.month': 1 } },
    ]),
    Catch.aggregate([
      { $group: { _id: '$species', totalWeight: { $sum: '$weight' }, count: { $sum: 1 } } },
      { $sort: { totalWeight: -1 } },
      { $limit: 10 },
    ]),
  ]);
  res.json({ success: true, data: { monthlyStats, topSpecies } });
});

const getSOSAnalytics = asyncHandler(async (req, res) => {
  const SosRequest = require('../models/SosRequest');
  const [byStatus, byType] = await Promise.all([
    SosRequest.aggregate([{ $group: { _id: '$status',        count: { $sum: 1 } } }]),
    SosRequest.aggregate([{ $group: { _id: '$emergencyType', count: { $sum: 1 } } }]),
  ]);
  res.json({ success: true, data: { byStatus, byType } });
});
module.exports = { getOverview, getCatchAnalytics, getSOSAnalytics };
