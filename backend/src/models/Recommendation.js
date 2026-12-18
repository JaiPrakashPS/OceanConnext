const mongoose = require('mongoose');

const recommendationSchema = new mongoose.Schema(
  {
    cell_id: {
      type: String,
      required: true,
    },
    center_lat: {
      type: Number,
      required: true,
    },
    center_lon: {
      type: Number,
      required: true,
    },
    species: {
      type: String,
      required: true,
      trim: true,
    },
    catch_per_hour_kg: {
      type: Number,
      required: true,
      default: 0,
    },
    real_trips: {
      type: Number,
      default: 0,
    },
    real_devices: {
      type: Number,
      default: 0,
    },
    synthetic_trips: {
      type: Number,
      default: 0,
    },
    synthetic_weight: {
      type: Number,
      default: 0,
    },
    satellite_flag: {
      type: Boolean,
      default: false,
    },
    data_window_start: {
      type: Date,
      required: true,
    },
    data_window_end: {
      type: Date,
      required: true,
    },
    confidence: {
      type: String,
      enum: ['limited', 'community'],
      default: 'limited',
    },
    border_suppressed: {
      type: Boolean,
      default: false,
    },
    border_distance_km: {
      type: Number,
      default: null,
    },
    computed_at: {
      type: Date,
      default: Date.now,
    },
    job_version: {
      type: String,
      default: 'v1.0',
    },
  },
  { timestamps: true }
);

recommendationSchema.index({ cell_id: 1, species: 1 }, { unique: true });
recommendationSchema.index({ center_lat: 1, center_lon: 1 });

module.exports = mongoose.model('Recommendation', recommendationSchema);
