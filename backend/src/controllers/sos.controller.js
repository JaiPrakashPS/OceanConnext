const mongoose = require('mongoose');
const SosRequest = require('../models/SosRequest');
const Boat = require('../models/Boat');
const Notification = require('../models/Notification');
const asyncHandler = require('../middleware/asyncHandler');
const { paginate, paginateMeta } = require('../utils/paginate');
const { sendTopicNotification } = require('../services/notification.stub');
const { getDistrictFishermanIds } = require('../utils/officerScope');

const resolveValidBoatId = async (rawBoatId, userId) => {
  if (rawBoatId && mongoose.Types.ObjectId.isValid(String(rawBoatId))) {
    return rawBoatId;
  }
  if (userId) {
    const boat = await Boat.findOne({ ownerId: userId, isActive: true }).select('_id');
    if (boat) return boat._id;
  }
  return null;
};

const createSOS = asyncHandler(async (req, res) => {
  let { location, message, emergencyType, emergency_type, latitude, longitude, boatId, localId, messageId } = req.body;

  // Map flat latitude/longitude to nested location object
  if (!location && (latitude !== undefined || longitude !== undefined)) {
    location = {
      lat: latitude !== undefined ? Number(latitude) : 0,
      lng: longitude !== undefined ? Number(longitude) : 0
    };
  }

  // Map emergencyType format
  let finalEmergencyType = emergencyType || emergency_type || 'other';
  if (finalEmergencyType === 'breakdown') {
    finalEmergencyType = 'boat_breakdown';
  }

  const lookupId = messageId || localId;
  if (lookupId) {
    const existing = await SosRequest.findOne({ messageId: lookupId });
    if (existing) {
      return res.status(200).json({
        success: true,
        duplicate: true,
        message: 'SOS already recorded.',
        data: existing,
      });
    }
  }

  // Prevent creating another SOS while an earlier one is still unresolved
  const activeExisting = await SosRequest.findOne({
    fishermenId: req.user._id,
    status: { $in: ['pending', 'acknowledged', 'dispatched'] },
  }).sort({ createdAt: -1 });
  if (activeExisting) {
    return res.status(409).json({
      success: false,
      message: 'You already have an active SOS alert. Wait until an officer resolves it.',
      data: activeExisting,
    });
  }

  const validBoatId = await resolveValidBoatId(boatId, req.user._id);

  const sos = await SosRequest.create({
    fishermenId: req.user._id,
    messageId: lookupId,
    boatId: validBoatId,
    location,
    message: message || 'Emergency! Need immediate assistance.',
    emergencyType: finalEmergencyType,
    localId,
    syncSource: localId ? 'local' : 'server',
    loRaDelivery: { status: 'pending', attempts: 0 },
  });

  // Stub FCM notification to officers
  await sendTopicNotification({ topic: 'officers', title: '🆘 SOS ALERT', body: `Emergency from ${req.user.name}. Location: ${location.lat}, ${location.lng}` });

  // Store notification record
  await Notification.create({
    title: '🆘 SOS Alert',
    body: `Emergency from fisherman ${req.user.name}`,
    type: 'emergency',
    targetRole: 'officer',
    sentBy: req.user._id,
    priority: 'high',
  });

  res.status(201).json({ success: true, message: 'SOS sent. Help is on the way.', data: sos });
});

const syncSOS = asyncHandler(async (req, res) => {
  const { records } = req.body;
  if (!Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ success: false, message: 'No SOS records to sync.' });
  }

  const results = [];
  for (const record of records) {
    try {
      let { location, latitude, longitude, emergencyType, emergency_type } = record;

      // Map flat latitude/longitude to nested location object
      if (!location && (latitude !== undefined || longitude !== undefined)) {
        location = {
          lat: latitude !== undefined ? Number(latitude) : 0,
          lng: longitude !== undefined ? Number(longitude) : 0
        };
      }

      // Map emergencyType format
      let finalEmergencyType = emergencyType || emergency_type || 'other';
      if (finalEmergencyType === 'breakdown') {
        finalEmergencyType = 'boat_breakdown';
      }

      const validBoatId = await resolveValidBoatId(record.boatId || record.boat_id, req.user._id);
      const { boat_id: _ignoredBoatId, ...restRecord } = record;
      const msgId = record.messageId || record.localId || null;
      let existing = msgId ? await SosRequest.findOne({ messageId: msgId }) : null;
      if (!existing && record.localId) {
        existing = await SosRequest.findOne({ fishermenId: req.user._id, localId: record.localId });
      }
      if (!existing) {
        existing = await SosRequest.findOne({
          fishermenId: req.user._id,
          status: { $in: ['pending', 'acknowledged', 'dispatched'] },
        }).sort({ createdAt: -1 });
      }
      const saved = existing || await SosRequest.create({
          ...restRecord,
          messageId: msgId || undefined,
          boatId: validBoatId,
          location,
          emergencyType: finalEmergencyType,
          fishermenId: req.user._id,
          syncSource: 'local',
          loRaDelivery: { status: 'pending', attempts: 0 },
        });
      results.push({ localId: record.localId, serverId: saved._id, success: true });
    } catch (err) {
      results.push({ localId: record.localId, success: false, error: err.message });
    }
  }
  res.json({ success: true, data: results });
});

const getSOSRequests = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  // Fishermen see only their own SOS records
  if (req.user.role === 'fisherman') {
    filter.fishermenId = req.user._id;
  } else if (req.user.role === 'officer') {
    const ids = await getDistrictFishermanIds(req.user);
    if (ids !== null) filter.fishermenId = { $in: ids };
  }

  const [requests, total] = await Promise.all([
    SosRequest.find(filter)
      .populate('fishermenId', 'name phone district')
      .populate('boatId', 'name registrationNo')
      .skip(skip).limit(limit).sort({ createdAt: -1 }),
    SosRequest.countDocuments(filter),
  ]);

  // Normalize: add userId alias for admin dashboard compatibility
  const data = requests.map(r => {
    const obj = r.toObject({ virtuals: true });
    obj.userId = obj.fishermenId;
    return obj;
  });

  res.json({ success: true, data, pagination: paginateMeta(total, page, limit) });
});

const updateSOSStatus = asyncHandler(async (req, res) => {
  const { status, officerNotes } = req.body;
  const sos = await SosRequest.findById(req.params.id);
  if (!sos) return res.status(404).json({ success: false, message: 'SOS not found.' });

  sos.status = status;
  sos.officerNotes = officerNotes;
  sos.respondedBy = req.user._id;
  if (!sos.respondedAt) sos.respondedAt = new Date();
  if (status === 'resolved') sos.resolvedAt = new Date();
  await sos.save();

  res.json({ success: true, message: 'SOS status updated.', data: sos });
});

const LORA_CLAIM_TIMEOUT_MS = 30000;
const LORA_MAX_ATTEMPTS = 5;

const findSosByMessageId = async (messageId) => {
  if (!messageId) return null;
  let sos = await SosRequest.findOne({ messageId: String(messageId) });
  if (!sos && mongoose.Types.ObjectId.isValid(String(messageId))) {
    sos = await SosRequest.findById(String(messageId));
  }
  return sos;
};

// GET /api/v1/sos/lora/pending (ESP32-1 sender polls for queued SOS)
const getPendingLoRaMessages = asyncHandler(async (req, res) => {
  const staleCutoff = new Date(Date.now() - LORA_CLAIM_TIMEOUT_MS);

  const sos = await SosRequest.findOneAndUpdate(
    {
      $or: [
        { 'loRaDelivery.status': 'pending' },
        { 'loRaDelivery.status': { $exists: false } },
        {
          'loRaDelivery.status': 'sending',
          'loRaDelivery.claimedAt': { $lt: staleCutoff },
          'loRaDelivery.attempts': { $lt: LORA_MAX_ATTEMPTS },
        },
        {
          'loRaDelivery.status': 'failed',
          'loRaDelivery.claimedAt': { $lt: staleCutoff },
          'loRaDelivery.attempts': { $lt: LORA_MAX_ATTEMPTS },
        },
      ],
    },
    {
      $set: {
        'loRaDelivery.status': 'sending',
        'loRaDelivery.claimedAt': new Date(),
        'loRaDelivery.sentAt': new Date(),
      },
      $inc: { 'loRaDelivery.attempts': 1 },
    },
    { sort: { createdAt: 1 }, new: true }
  );

  if (!sos) {
    return res.json({ messages: [] });
  }

  res.json({
    messages: [
      {
        messageId: sos.messageId || String(sos._id),
        message: String(sos.message || 'Emergency! Need immediate assistance.').slice(0, 100),
        emergencyType: sos.emergencyType || 'other',
        lat: sos.location?.lat ?? 0,
        lng: sos.location?.lng ?? 0,
      },
    ],
  });
});

// POST /api/v1/sos/lora/result (ESP32-1 reports radio ACK result)
const reportLoRaResult = asyncHandler(async (req, res) => {
  const { messageId, acknowledged, error } = req.body;
  if (!messageId) {
    return res.status(400).json({ success: false, message: 'messageId is required.' });
  }

  const sos = await findSosByMessageId(messageId);
  if (!sos) {
    return res.status(404).json({ success: false, message: 'SOS record not found.' });
  }

  sos.loRaDelivery = sos.loRaDelivery || {};
  if (acknowledged === true) {
    sos.loRaDelivery.status = 'radio_received';
    sos.loRaDelivery.receivedAt = new Date();
    sos.loRaDelivery.lastError = null;
  } else {
    sos.loRaDelivery.status = 'failed';
    sos.loRaDelivery.lastError = error
      ? String(error).slice(0, 300)
      : 'No acknowledgement from LoRa receiver';
  }
  await sos.save();

  res.json({ success: true, data: sos });
});

// POST /api/v1/sos/lora/gateway (Laptop USB serial gateway submits ESP32-2 packet)
const receiveGatewayPacket = asyncHandler(async (req, res) => {
  const { messageId, rssi, gatewayId } = req.body;
  if (!messageId) {
    return res.status(400).json({ success: false, message: 'messageId is required.' });
  }

  const sos = await findSosByMessageId(messageId);
  if (!sos) {
    return res.status(404).json({ success: false, message: 'SOS record not found for messageId.' });
  }

  if (sos.gatewayDelivery?.received) {
    return res.status(200).json({
      success: true,
      duplicate: true,
      message: 'Gateway receipt already recorded.',
      data: sos,
    });
  }

  sos.gatewayDelivery = {
    received: true,
    receivedAt: new Date(),
    rssi: rssi !== undefined && rssi !== null ? Number(rssi) : null,
    gatewayId: gatewayId || 'laptop-usb-gateway',
  };
  await sos.save();

  res.status(200).json({ success: true, data: sos });
});

// GET /api/v1/sos/status/:messageId (Mobile app refreshes LoRa + gateway status)
const getSOSStatusByMessageId = asyncHandler(async (req, res) => {
  const sos = await findSosByMessageId(req.params.messageId);
  if (!sos) {
    return res.status(404).json({ success: false, message: 'SOS record not found.' });
  }
  if (req.user.role === 'fisherman' && sos.fishermenId.toString() !== req.user._id.toString()) {
    return res.status(403).json({ success: false, message: 'Not authorized to view this SOS.' });
  }

  res.json({
    success: true,
    data: {
      _id: sos._id,
      messageId: sos.messageId || String(sos._id),
      status: sos.status,
      loRaDelivery: sos.loRaDelivery || { status: 'not_queued', attempts: 0 },
      gatewayDelivery: sos.gatewayDelivery || { received: false },
    },
  });
});

// GET /api/v1/sos/active (Fisherman checks if they have an unresolved SOS)
const getActiveSOS = asyncHandler(async (req, res) => {
  const active = await SosRequest.findOne({
    fishermenId: req.user._id,
    status: { $in: ['pending', 'acknowledged', 'dispatched'] },
  }).sort({ createdAt: -1 });

  res.json({ success: true, data: active || null });
});

module.exports = {
  createSOS,
  syncSOS,
  getSOSRequests,
  updateSOSStatus,
  getPendingLoRaMessages,
  reportLoRaResult,
  receiveGatewayPacket,
  getSOSStatusByMessageId,
  getActiveSOS,
};
