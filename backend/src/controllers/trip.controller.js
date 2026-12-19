const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const Boat = require('../models/Boat');
const User = require('../models/User');
const Notification = require('../models/Notification');
const asyncHandler = require('../middleware/asyncHandler');
const { getDistrictFishermanIds } = require('../utils/officerScope');

// POST /api/v1/trips/start
const startTrip = asyncHandler(async (req, res) => {
  const { tripId, boatId, boundaryVersion, startedAt } = req.body;
  if (!tripId || !boundaryVersion) {
    return res.status(400).json({
      success: false,
      error: 'tripId and boundaryVersion are required.',
      message: 'tripId and boundaryVersion are required.',
    });
  }

  let existing = await Trip.findById(tripId);
  if (existing) {
    if (existing.fishermanId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, error: 'Trip belongs to another user.', message: 'Trip belongs to another user.' });
    }
    return res.json({ success: true, data: existing });
  }

  let resolvedBoatId = boatId && mongoose.Types.ObjectId.isValid(String(boatId)) ? boatId : null;
  if (!resolvedBoatId) {
    const boat = await Boat.findOne({ ownerId: req.user._id, isActive: true });
    if (boat) resolvedBoatId = boat._id;
  }

  const trip = await Trip.create({
    _id: tripId,
    fishermanId: req.user._id,
    boatId: resolvedBoatId,
    startedAt: startedAt ? new Date(startedAt) : new Date(),
    boundaryVersion,
    positions: [],
    alerts: [],
    lastSyncedAt: new Date(),
  });

  res.status(201).json({ success: true, data: trip });
});

// POST /api/v1/trips/sync
const syncTrip = asyncHandler(async (req, res) => {
  const { tripId, startedAt, endedAt, boundaryVersion, boatId, positions = [], alerts = [] } = req.body;
  if (!tripId) {
    return res.status(400).json({ success: false, error: 'tripId is required.', message: 'tripId is required.' });
  }

  let trip = await Trip.findById(tripId);
  if (trip && trip.fishermanId.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      error: 'Not authorized to sync this trip.',
      message: 'Not authorized to sync this trip.',
    });
  }

  if (!trip) {
    let resolvedBoatId = boatId || null;
    if (!resolvedBoatId) {
      const boat = await Boat.findOne({ ownerId: req.user._id, isActive: true });
      if (boat) resolvedBoatId = boat._id;
    }
    trip = new Trip({
      _id: tripId,
      fishermanId: req.user._id,
      boatId: resolvedBoatId,
      startedAt: startedAt ? new Date(startedAt) : new Date(),
      boundaryVersion: boundaryVersion || '2026.12.1',
      positions: [],
      alerts: [],
    });
  }

  // Idempotent merge by timestamp
  const existingPosTimes = new Set(trip.positions.map((p) => new Date(p.t).toISOString()));
  for (const pos of positions) {
    const tIso = new Date(pos.t).toISOString();
    if (!existingPosTimes.has(tIso)) {
      existingPosTimes.add(tIso);
      trip.positions.push({
        t: new Date(pos.t),
        lat: pos.lat,
        lng: pos.lng,
        acc: pos.acc ?? null,
        side: pos.side || 'IN',
        dist_km: pos.dist_km ?? null,
        low_accuracy: Boolean(pos.low_accuracy),
      });
    }
  }

  const existingAlertKeys = new Set(trip.alerts.map((a) => `${new Date(a.t).toISOString()}_${a.level}`));
  let newCrossingAlert = null;
  for (const al of alerts) {
    const key = `${new Date(al.t).toISOString()}_${al.level}`;
    if (!existingAlertKeys.has(key)) {
      existingAlertKeys.add(key);
      const alertObj = {
        t: new Date(al.t),
        level: al.level,
        lat: al.lat,
        lng: al.lng,
      };
      trip.alerts.push(alertObj);
      if (al.level === 'crossed') {
        newCrossingAlert = alertObj;
      }
    }
  }

  if (endedAt) {
    trip.endedAt = new Date(endedAt);
  }
  trip.lastSyncedAt = new Date();
  await trip.save();

  // Update boat's last known location if available
  if (trip.boatId && trip.positions.length > 0) {
    const latestPos = trip.positions[trip.positions.length - 1];
    await Boat.findByIdAndUpdate(trip.boatId, {
      lastKnownLocation: {
        lat: latestPos.lat,
        lng: latestPos.lng,
        updatedAt: latestPos.t,
      },
    });
  }

  // Notify officers if a boundary crossing occurred
  if (newCrossingAlert) {
    try {
      await Notification.create({
        title: `IMBL Crossing Alert: ${req.user.name}`,
        body: `Fisherman ${req.user.name} crossed the India-Sri Lanka maritime boundary at (${newCrossingAlert.lat.toFixed(4)}, ${newCrossingAlert.lng.toFixed(4)}).`,
        type: 'emergency',
        targetRole: 'officer',
        sentBy: req.user._id,
        priority: 'high',
      });
    } catch (e) {
      console.warn('Crossing notification failed:', e.message);
    }
  }

  res.json({
    success: true,
    message: 'Trip synced.',
    data: {
      tripId: trip._id,
      positionsCount: trip.positions.length,
      alertsCount: trip.alerts.length,
      lastSyncedAt: trip.lastSyncedAt,
    },
  });
});

// GET /api/v1/trips/my
const getMyTrips = asyncHandler(async (req, res) => {
  const trips = await Trip.find({ fishermanId: req.user._id }).sort({ startedAt: -1 }).limit(25);
  res.json({ success: true, data: trips });
});

// GET /api/v1/trips/boat/:boatId/status
const getBoatCrewStatus = asyncHandler(async (req, res) => {
  const { boatId } = req.params;
  const filter = boatId && boatId !== 'all' ? { boatId } : {};
  if (req.user.role === 'officer') {
    const ids = await getDistrictFishermanIds(req.user);
    if (ids !== null) filter.fishermanId = { $in: ids };
  }

  // Fetch recent trips per fisherman
  const trips = await Trip.find(filter)
    .populate('fishermanId', 'name email phone')
    .populate('boatId', 'name registrationNo')
    .sort({ lastSyncedAt: -1, startedAt: -1 })
    .limit(100);

  const byFisherman = new Map();
  for (const trip of trips) {
    const fId = trip.fishermanId?._id?.toString();
    if (!fId || byFisherman.has(fId)) continue;

    const latestPos = trip.positions?.length ? trip.positions[trip.positions.length - 1] : null;
    const latestAlert = trip.alerts?.length ? trip.alerts[trip.alerts.length - 1] : null;

    byFisherman.set(fId, {
      fishermanId: fId,
      name: trip.fishermanId?.name || 'Fisherman',
      phone: trip.fishermanId?.phone || null,
      boatName: trip.boatId?.name || 'Unassigned',
      boatRegNo: trip.boatId?.registrationNo || null,
      tripId: trip._id,
      startedAt: trip.startedAt,
      endedAt: trip.endedAt,
      isActiveTrip: !trip.endedAt,
      lastSyncedAt: trip.lastSyncedAt,
      lastPosition: latestPos,
      lastAlertLevel: latestAlert?.level || 'safe',
      alertsCount: trip.alerts?.length || 0,
      hasCrossing: (trip.alerts || []).some((a) => a.level === 'crossed'),
    });
  }

  res.json({
    success: true,
    data: Array.from(byFisherman.values()),
  });
});

module.exports = { startTrip, syncTrip, getMyTrips, getBoatCrewStatus };
