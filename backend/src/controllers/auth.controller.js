const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const User = require('../models/User');
const FishermenProfile = require('../models/FishermenProfile');
const FisheriesOfficer = require('../models/FisheriesOfficer');
const Boat = require('../models/Boat');
const { generateTokens, verifyRefreshToken } = require('../utils/jwt');
const asyncHandler = require('../middleware/asyncHandler');

// POST /api/v1/auth/register
const register = asyncHandler(async (req, res) => {
  const { name, email, password, phone, role, preferredLanguage, district, boat } = req.body;

  // Only allow fisherman self-registration; officers created by admin
  const allowedRoles = ['fisherman'];
  const userRole = allowedRoles.includes(role) ? role : 'fisherman';
  if (userRole === 'fisherman' && (boat?.name || boat?.registrationNo) && (!boat.name || !boat.registrationNo)) {
    return res.status(400).json({ success: false, message: 'Boat name and registration number are both required.' });
  }

  const normalizedDistrict = district ? String(district).trim() : '';

  const user = await User.create({
    name,
    email,
    passwordHash: password,
    phone,
    role: userRole,
    preferredLanguage: preferredLanguage || 'ta',
    district: normalizedDistrict,
  });

  // Create profile for fisherman
  if (userRole === 'fisherman') {
    await FishermenProfile.create({ userId: user._id, district: normalizedDistrict });
    if (boat?.name || boat?.registrationNo) {
      await Boat.create({
        ownerId: user._id,
        name: boat.name.trim(),
        registrationNo: boat.registrationNo.trim(),
        type: boat.type || 'motorized',
        capacity: Number(boat.capacity) || 1,
        engineNo: boat.engineNo?.trim() || undefined,
      });
    }
  }

  const tokens = generateTokens({ id: user._id, role: user.role });

  res.status(201).json({
    success: true,
    message: 'Registration successful.',
    data: {
      user: { id: user._id, name: user.name, email: user.email, role: user.role, district: user.district },
      ...tokens,
    },
  });
});

// POST /api/v1/auth/login
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+passwordHash');

  if (!user) {
    return res.status(401).json({ success: false, message: 'No account found with this email address.' });
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    return res.status(401).json({ success: false, message: 'Incorrect password. Please check your password and try again.' });
  }

  if (!user.isActive) {
    return res.status(403).json({ success: false, message: 'Account is deactivated. Contact support.' });
  }

  user.lastLogin = new Date();
  await user.save({ validateBeforeSave: false });

  const tokens = generateTokens({ id: user._id, role: user.role });

  res.json({
    success: true,
    message: 'Login successful.',
    data: {
      user: { id: user._id, name: user.name, email: user.email, role: user.role, preferredLanguage: user.preferredLanguage, district: user.district || '' },
      ...tokens,
    },
  });
});

// POST /api/v1/auth/refresh
const refreshToken = asyncHandler(async (req, res) => {
  const { refreshToken: token } = req.body;

  if (!token) {
    return res.status(400).json({ success: false, message: 'Refresh token required.' });
  }

  const decoded = verifyRefreshToken(token);
  const user = await User.findById(decoded.id);

  if (!user || !user.isActive) {
    return res.status(401).json({ success: false, message: 'Invalid refresh token.' });
  }

  const tokens = generateTokens({ id: user._id, role: user.role });

  res.json({ success: true, data: tokens });
});

// POST /api/v1/auth/forgot-password
const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });

  // Always return success to prevent email enumeration
  if (!user) {
    return res.json({ success: true, message: 'If this email exists, a reset link will be sent.' });
  }

  const resetToken = crypto.randomBytes(32).toString('hex');
  user.passwordResetToken = crypto.createHash('sha256').update(resetToken).digest('hex');
  user.passwordResetExpires = Date.now() + 10 * 60 * 1000; // 10 minutes
  await user.save({ validateBeforeSave: false });

  // TODO: Send email with resetToken (Email service not configured)
  console.log(`🔐 Password reset token for ${email}: ${resetToken}`);

  res.json({ success: true, message: 'If this email exists, a reset link will be sent.', devToken: process.env.NODE_ENV === 'development' ? resetToken : undefined });
});

// POST /api/v1/auth/reset-password
const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;

  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
  const user = await User.findOne({
    passwordResetToken: hashedToken,
    passwordResetExpires: { $gt: Date.now() },
  });

  if (!user) {
    return res.status(400).json({ success: false, message: 'Invalid or expired reset token.' });
  }

  user.passwordHash = password;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  await user.save();

  res.json({ success: true, message: 'Password reset successful. Please login.' });
});

module.exports = { register, login, refreshToken, forgotPassword, resetPassword };
