const mongoose = require('mongoose');

const boundaryFileSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['mbtiles', 'geojson'], required: true },
    name: { type: String, required: true },
    url: { type: String },
    size_bytes: { type: Number, required: true },
    sha256: { type: String, required: true },
  },
  { _id: false }
);

const boundaryVersionSchema = new mongoose.Schema(
  {
    version: { type: String, required: true, unique: true, trim: true },
    region: { type: String, required: true, default: 'IN-LK', trim: true },
    source_name: { type: String, required: true },
    source_date: { type: String, required: true },
    approved_by: { type: String, default: 'PENDING' },
    files: [boundaryFileSchema],
    alert_thresholds_km: {
      caution: { type: Number, default: 2 },
      danger: { type: Number, default: 0.5 },
    },
    status: {
      type: String,
      enum: ['draft', 'published', 'retired'],
      default: 'draft',
    },
  },
  { timestamps: true }
);

boundaryVersionSchema.index({ region: 1, status: 1 });

module.exports = mongoose.model('BoundaryVersion', boundaryVersionSchema);
