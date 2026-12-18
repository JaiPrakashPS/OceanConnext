const mongoose = require('mongoose');

const catchReportSchema = new mongoose.Schema(
  {
    uuid: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    device_hash: {
      type: String,
      required: true,
      trim: true,
    },
    fisherman_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    boat_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Boat',
      default: null,
    },
    species: {
      type: String,
      required: true,
      trim: true,
    },
    quantity_kg: {
      type: Number,
      required: true,
      min: 0.1,
    },
    gear: {
      type: String,
      enum: ['gill_net', 'trawl', 'hook_line', 'ring_seine', 'trap', 'other'],
      default: 'gill_net',
    },
    trip_hours: {
      type: Number,
      required: true,
      min: 0.1,
    },
    lat: {
      type: Number,
      required: true,
    },
    lon: {
      type: Number,
      required: true,
    },
    gps_accuracy_m: {
      type: Number,
      default: null,
    },
    reported_at: {
      type: Date,
      required: true,
      default: Date.now,
    },
    synced_at: {
      type: Date,
      default: Date.now,
    },
    cell_id: {
      type: String,
      required: true,
      index: true,
    },
    isSynthetic: {
      type: Boolean,
      default: false,
      index: true,
    },
    source: {
      type: String,
      enum: ['app', 'dummy-v1'],
      default: 'app',
    },
    status: {
      type: String,
      enum: ['valid', 'rejected', 'flagged'],
      default: 'valid',
      index: true,
    },
    rejection_reason: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

catchReportSchema.index({ uuid: 1 }, { unique: true });
catchReportSchema.index({ cell_id: 1, reported_at: -1 });
catchReportSchema.index({ device_hash: 1, reported_at: -1 });

module.exports = mongoose.model('CatchReport', catchReportSchema);
