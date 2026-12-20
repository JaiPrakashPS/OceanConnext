const mongoose = require('mongoose');

const sosRequestSchema = new mongoose.Schema(
  {
    fishermenId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Fisherman ID is required'],
    },
    messageId: { type: String, unique: true, sparse: true, trim: true },
    boatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Boat',
      default: null,
    },
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
      accuracy: Number,
    },
    message: {
      type: String,
      default: 'Emergency! Need immediate assistance.',
      maxlength: 500,
    },
    emergencyType: {
      type: String,
      enum: ['medical', 'boat_breakdown', 'weather', 'capsized', 'fire', 'lost', 'other'],
      default: 'other',
    },
    status: {
      type: String,
      enum: ['pending', 'acknowledged', 'dispatched', 'resolved', 'false_alarm'],
      default: 'pending',
    },
    respondedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    respondedAt: Date,
    resolvedAt: Date,
    officerNotes: { type: String, maxlength: 1000 },
    syncSource: {
      type: String,
      enum: ['local', 'server'],
      default: 'server',
    },
    localId: { type: String },
    loRaDelivery: {
      status: {
        type: String,
        enum: ['not_queued', 'pending', 'sending', 'radio_received', 'failed'],
        default: 'pending',
      },
      attempts: { type: Number, default: 0 },
      sentAt: { type: Date, default: null },
      receivedAt: { type: Date, default: null },
      lastError: { type: String, default: null },
      claimedAt: { type: Date, default: null },
    },
    gatewayDelivery: {
      received: { type: Boolean, default: false },
      receivedAt: { type: Date, default: null },
      rssi: { type: Number, default: null },
      gatewayId: { type: String, default: null },
    },
  },
  { timestamps: true }
);

sosRequestSchema.index({ status: 1, createdAt: -1 });
sosRequestSchema.index({ fishermenId: 1 });
sosRequestSchema.index({ 'loRaDelivery.status': 1, 'loRaDelivery.claimedAt': 1, createdAt: 1 });

module.exports = mongoose.model('SosRequest', sosRequestSchema);
