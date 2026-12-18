const mongoose = require('mongoose');

const tripPositionSchema = new mongoose.Schema(
  {
    t: { type: Date, required: true },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    acc: { type: Number, default: null },
    side: { type: String, enum: ['IN', 'LK', 'UNKNOWN'], default: 'IN' },
    dist_km: { type: Number, default: null },
    low_accuracy: { type: Boolean, default: false },
  },
  { _id: false }
);

const tripAlertSchema = new mongoose.Schema(
  {
    t: { type: Date, required: true },
    level: { type: String, enum: ['safe', 'caution', 'danger', 'crossed'], required: true },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
  },
  { _id: false }
);

const tripSchema = new mongoose.Schema(
  {
    _id: {
      type: String, // Client-generated UUID for idempotent sync
      required: true,
    },
    fishermanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    boatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Boat',
      default: null,
    },
    inchargerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    startedAt: {
      type: Date,
      required: true,
    },
    endedAt: {
      type: Date,
      default: null,
    },
    boundaryVersion: {
      type: String,
      required: true,
    },
    positions: [tripPositionSchema],
    alerts: [tripAlertSchema],
    lastSyncedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

tripSchema.index({ fishermanId: 1, startedAt: -1 });
tripSchema.index({ inchargerId: 1, startedAt: -1 });
tripSchema.index({ boatId: 1, startedAt: -1 });

module.exports = mongoose.model('Trip', tripSchema);
