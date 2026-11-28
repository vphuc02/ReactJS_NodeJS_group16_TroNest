const mongoose = require('mongoose');
const { Schema } = mongoose;
const { PROPERTY_DOC_TYPES, PROPERTY_PROOF_STATUS } = require('../configs/system.config');

const propertyDocFileSchema = new Schema(
  {
    key: { type: String, required: true },
    provider: { type: String, enum: ['local-private', 'cloudinary-auth'], default: 'local-private' },
    originalName: { type: String, default: '' },
    mimeType: { type: String, default: 'image/webp' },
    size: { type: Number, default: 0 },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    sharpness: { type: Number, default: 0 },
    uploadedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const propertyProofSchema = new Schema(
  {
    landlordId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    verificationId: {
      type: Schema.Types.ObjectId,
      ref: 'LandlordVerification',
      default: null
    },
    province: {
      type: String,
      trim: true,
      required: true
    },
    district: {
      type: String,
      trim: true,
      default: ''
    },
    ward: {
      type: String,
      trim: true,
      default: ''
    },
    address: {
      type: String,
      trim: true,
      required: true
    },
    docType: {
      type: String,
      enum: Object.values(PROPERTY_DOC_TYPES),
      required: true
    },
    declaredOwnerName: {
      type: String,
      trim: true,
      required: true
    },
    docFiles: {
      type: [propertyDocFileSchema],
      default: []
    },
    ocr: {
      provider: { type: String, default: '' },
      ownerName: { type: String, default: '' },
      address: { type: String, default: '' },
      summary: { type: String, default: '' },
      checkedAt: { type: Date, default: null }
    },
    nameMatch: {
      type: Boolean,
      default: false
    },
    nameMatchScore: {
      type: Number,
      default: 0
    },
    addressMatch: {
      type: Boolean,
      default: false
    },
    aiNote: {
      type: String,
      default: ''
    },
    status: {
      type: String,
      enum: Object.values(PROPERTY_PROOF_STATUS),
      default: PROPERTY_PROOF_STATUS.PENDING,
      index: true
    },
    reviewNote: {
      type: String,
      default: ''
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    reviewedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

const PropertyProof = mongoose.model('PropertyProof', propertyProofSchema, 'property_proofs');

module.exports = PropertyProof;
