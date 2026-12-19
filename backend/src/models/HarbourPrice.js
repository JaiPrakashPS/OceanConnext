const mongoose = require('mongoose');

const harbourPriceSchema = new mongoose.Schema(
  {
    state: {
      type: String,
      required: true,
      default: 'Tamil Nadu',
      trim: true,
    },
    market: {
      type: String,
      required: true,
      trim: true,
    },
    species: {
      type: String,
      required: true,
      trim: true,
    },
    sizeGrade: {
      type: String,
      enum: ['small', 'medium', 'large'],
      required: true,
    },
    price: {
      type: Number,
      required: true,
      min: [0.01, 'Price must be greater than 0'],
    },
    updatedOn: {
      type: Date,
      required: true,
    },
    source: {
      type: String,
      enum: ['FMPIS scrape', 'manual'],
      default: 'FMPIS scrape',
    },
    runId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PriceRun',
      default: null,
    },
    retrievedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { timestamps: true }
);

harbourPriceSchema.index({ market: 1, species: 1, sizeGrade: 1, updatedOn: 1 }, { unique: true });
harbourPriceSchema.index({ market: 1, updatedOn: -1 });

module.exports = mongoose.model('HarbourPrice', harbourPriceSchema);
