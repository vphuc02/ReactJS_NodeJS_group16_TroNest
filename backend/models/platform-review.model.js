const mongoose = require('mongoose');
const { ROLES, REVIEW_STATUS } = require('../configs/system.config');

const platformReviewSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true
    },
    userRole: {
      type: String,
      enum: [ROLES.CUSTOMER, ROLES.LANDLORD],
      required: true
    },
    authorLabel: {
      type: String,
      trim: true,
      maxlength: 80,
      default: ''
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5
    },
    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 600
    },
    status: {
      type: String,
      enum: [REVIEW_STATUS.PENDING, REVIEW_STATUS.APPROVED, REVIEW_STATUS.REJECTED],
      default: REVIEW_STATUS.PENDING
    },
    rejectReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ''
    },
    isFeatured: {
      type: Boolean,
      default: false
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    reviewedAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

platformReviewSchema.index({ status: 1, isFeatured: -1, createdAt: -1 });

module.exports = mongoose.model('PlatformReview', platformReviewSchema, 'platform_reviews');

