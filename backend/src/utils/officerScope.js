const User = require('../models/User');
const FisheriesOfficer = require('../models/FisheriesOfficer');

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getOfficerDistrict = async (user) => {
  if (!user || user.role !== 'officer') return '';
  if (user.district && user.district.trim()) return user.district.trim();
  try {
    const prof = await FisheriesOfficer.findOne({ userId: user._id }).lean();
    return prof?.district?.trim() || '';
  } catch {
    return '';
  }
};

/**
 * Returns an array of fisherman ObjectIds in the officer's assigned district,
 * or null if the user is admin / has no district restriction.
 */
const getDistrictFishermanIds = async (user) => {
  if (!user || user.role !== 'officer') return null;
  const district = await getOfficerDistrict(user);
  if (!district) return null;
  return User.find({
    role: 'fisherman',
    district: new RegExp(`^${escapeRegex(district)}$`, 'i'),
  }).distinct('_id');
};

module.exports = { getOfficerDistrict, getDistrictFishermanIds };
