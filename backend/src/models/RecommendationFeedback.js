const mongoose = require('mongoose');

const recommendationFeedbackSchema = new mongoose.Schema(
  {
    cell_id: {
      type: String,
      required: true,
      index: true,
    },
    species: {
      type: String,
      required: true,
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
    vote: {
      type: String,
      enum: ['accurate', 'not_accurate'],
      required: true,
    },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);

recommendationFeedbackSchema.index({ cell_id: 1, species: 1, created_at: -1 });

module.exports = mongoose.model('RecommendationFeedback', recommendationFeedbackSchema);
