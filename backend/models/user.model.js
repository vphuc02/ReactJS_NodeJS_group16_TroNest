const mongoose = require('mongoose');
const { Schema } = mongoose;
const { ROLES, USER_STATUS, LANDLORD_OWNER_TYPES } = require('../configs/system.config');

const userSchema = new Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true
    },
    password: {
      type: String,
      required: true
    },
    phone: {
      type: String,
      trim: true,
      default: ''
    },
    avatar: {
      type: String,
      default: '/admin/assets/images/avatar.jpg'
    },
    address: {
      type: String,
      default: ''
    },
    facebook: {
      type: String,
      trim: true,
      default: ''
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.CUSTOMER
    },
    // LANDLORD: PENDING -> APPROVED | REJECTED
    // CUSTOMER: ACTIVE | INACTIVE
    // ADMIN: ACTIVE
    status: {
      type: String,
      enum: Object.values(USER_STATUS),
      default: USER_STATUS.ACTIVE
    },
    isBlocked: {
      type: Boolean,
      default: false
    },
    rejectReason: {
      type: String,
      default: ''
    },
    authProvider: {
      type: String,
      enum: ['local', 'google'],
      default: 'local'
    },
    googleId: {
      type: String,
      default: '',
      index: true
    },
    verificationLevel: {
      type: Number,
      enum: [0, 1, 2, 3],
      default: 0
    },
    ownerType: {
      type: String,
      enum: ['', ...Object.values(LANDLORD_OWNER_TYPES)],
      default: ''
    },
    phoneVerifiedAt: {
      type: Date,
      default: null
    },
    identity: {
      cccdNumber: { type: String, trim: true, default: '' },
      fullNameOnCard: { type: String, trim: true, default: '' },
      dateOfBirth: { type: String, trim: true, default: '' },
      gender: { type: String, enum: ['Nam', 'Nữ', ''], default: '' },
      nationality: { type: String, trim: true, default: '' },
      placeOfOrigin: { type: String, trim: true, default: '' },
      placeOfResidence: { type: String, trim: true, default: '' },
      issueDate: { type: String, trim: true, default: '' },
      expiryDate: { type: String, trim: true, default: '' },
      scanMethod: { type: String, enum: ['ai', 'ocr', 'qr', 'manual', ''], default: '' },
      isVerified: { type: Boolean, default: false },
      verifiedAt: { type: Date, default: null }
    }
  },
  {
    timestamps: true
  }
);

const User = mongoose.model('User', userSchema, 'users');

module.exports = User;
