const mongoose = require('mongoose');
const { Schema } = mongoose;
const {
  LANDLORD_OWNER_TYPES,
  VERIFICATION_DECISIONS
} = require('../configs/system.config');

const privateFileSchema = new Schema(
  {
    key: { type: String, default: '' },
    provider: { type: String, enum: ['local-private', 'cloudinary-auth', ''], default: '' },
    mimeType: { type: String, default: 'image/webp' },
    size: { type: Number, default: 0 },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    sharpness: { type: Number, default: 0 },
    uploadedAt: { type: Date, default: null }
  },
  { _id: false }
);

const checkItemSchema = new Schema(
  {
    code: { type: String, required: true },
    passed: { type: Boolean, required: true },
    severity: { type: String, enum: ['info', 'low', 'medium', 'high'], default: 'info' },
    score: { type: Number, default: 0 },
    message: { type: String, default: '' }
  },
  { _id: false }
);

const accessLogSchema = new Schema(
  {
    adminId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    adminName: { type: String, default: '' },
    action: { type: String, required: true },
    fileKey: { type: String, default: '' },
    ip: { type: String, default: '' },
    at: { type: Date, default: Date.now }
  },
  { _id: false }
);

const landlordVerificationSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },
    ownerType: {
      type: String,
      enum: Object.values(LANDLORD_OWNER_TYPES),
      default: LANDLORD_OWNER_TYPES.INDIVIDUAL_OWNER
    },
    level: {
      type: Number,
      enum: [0, 1, 2, 3],
      default: 0
    },
    phone: {
      number: { type: String, trim: true, default: '' },
      numberHash: { type: String, default: '', index: true },
      verifiedAt: { type: Date, default: null },
      otpHash: { type: String, default: '' },
      otpExpireAt: { type: Date, default: null },
      otpAttempts: { type: Number, default: 0 },
      otpSentAt: { type: Date, default: null }
    },
    emailVerifiedAt: {
      type: Date,
      default: null
    },
    idCard: {
      numberEnc: { type: String, default: '' },
      numberHash: { type: String, default: '', index: true },
      numberMasked: { type: String, default: '' },
      fullName: { type: String, trim: true, default: '' },
      dob: { type: Date, default: null },
      address: { type: String, trim: true, default: '' },
      issueDate: { type: Date, default: null },
      expiryDate: { type: Date, default: null },
      frontFile: { type: privateFileSchema, default: () => ({}) },
      backFile: { type: privateFileSchema, default: () => ({}) },
      selfieFile: { type: privateFileSchema, default: () => ({}) }
    },
    bankAccount: {
      bankName: { type: String, trim: true, default: '' },
      accountNumberEnc: { type: String, default: '' },
      accountNumberMasked: { type: String, default: '' },
      accountHolderName: { type: String, trim: true, default: '' }
    },
    businessLicense: {
      taxCode: { type: String, trim: true, default: '' },
      companyName: { type: String, trim: true, default: '' },
      representativeName: { type: String, trim: true, default: '' },
      docFile: { type: privateFileSchema, default: () => ({}) }
    },
    ekyc: {
      provider: {
        type: String,
        enum: ['', 'gemini-vision', 'heuristic-local', 'manual'],
        default: ''
      },
      ocrFullName: { type: String, default: '' },
      ocrIdNumberMasked: { type: String, default: '' },
      ocrDob: { type: String, default: '' },
      ocrExpiryDate: { type: String, default: '' },
      faceMatchScore: { type: Number, default: 0 },
      livenessScore: { type: Number, default: 0 },
      nameMatchScore: { type: Number, default: 0 },
      tamperFlags: { type: [String], default: [] },
      summary: { type: String, default: '' },
      checkedAt: { type: Date, default: null }
    },
    hardChecks: {
      type: [checkItemSchema],
      default: []
    },
    fraudSignals: {
      type: [checkItemSchema],
      default: []
    },
    riskScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    },
    riskReasons: {
      type: [String],
      default: []
    },
    decision: {
      type: String,
      enum: Object.values(VERIFICATION_DECISIONS),
      default: VERIFICATION_DECISIONS.UNSUBMITTED,
      index: true
    },
    autoApprovedAt: {
      type: Date,
      default: null
    },
    probationEndsAt: {
      type: Date,
      default: null
    },
    submittedAt: {
      type: Date,
      default: null
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    reviewedAt: {
      type: Date,
      default: null
    },
    rejectReason: {
      type: String,
      default: ''
    },
    consentAt: {
      type: Date,
      default: null
    },
    consentIp: {
      type: String,
      default: ''
    },
    deviceFingerprint: {
      type: String,
      default: '',
      index: true
    },
    submittedIp: {
      type: String,
      default: ''
    },
    accessLogs: {
      type: [accessLogSchema],
      default: []
    }
  },
  {
    timestamps: true
  }
);

landlordVerificationSchema.index({ decision: 1, riskScore: -1 });

const LandlordVerification = mongoose.model(
  'LandlordVerification',
  landlordVerificationSchema,
  'landlord_verifications'
);

module.exports = LandlordVerification;
