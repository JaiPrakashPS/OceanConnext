const mongoose = require('mongoose');

const priceRunSchema = new mongoose.Schema(
  {
    runId: {
      type: String,
      required: true,
      unique: true,
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    finishedAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['ok', 'partial', 'skipped', 'failed'],
      required: true,
      default: 'ok',
    },
    marketsAttempted: {
      type: Number,
      default: 0,
    },
    rowsSaved: {
      type: Number,
      default: 0,
    },
    rowsSkipped: {
      type: Number,
      default: 0,
    },
    lastError: {
      type: String,
      default: null,
    },
    httpStatus: {
      type: Number,
      default: null,
    },
  },
  { timestamps: true }
);

priceRunSchema.index({ startedAt: -1 });

module.exports = mongoose.model('PriceRun', priceRunSchema);
