const mongoose = require('mongoose');

const borderConsentSchema = new mongoose.Schema(
  {
    fishermanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    inchargerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    enabled: {
      type: Boolean,
      default: false,
    },
    consentGivenAt: {
      type: Date,
      default: null,
    },
    consentWithdrawnAt: {
      type: Date,
      default: null,
    },
    consentTextVersion: {
      type: String,
      default: 'v1.0',
    },
  },
  { timestamps: true }
);

borderConsentSchema.index({ fishermanId: 1 }, { unique: true });

module.exports = mongoose.model('BorderConsent', borderConsentSchema);
