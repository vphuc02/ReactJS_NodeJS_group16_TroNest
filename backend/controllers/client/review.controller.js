const PlatformReview = require('../../models/platform-review.model');
const { ROLES, REVIEW_STATUS } = require('../../configs/system.config');
const { AppError } = require('../../helpers/error.helper');
const { queryPage, pagination } = require('../../helpers/query.helper');

const getApprovedStats = async () => {
  const [agg] = await PlatformReview.aggregate([
    { $match: { status: REVIEW_STATUS.APPROVED } },
    {
      $group: {
        _id: null,
        averageRating: { $avg: '$rating' },
        totalCount: { $sum: 1 }
      }
    }
  ]);

  if (!agg || !agg.totalCount) {
    return { averageRating: 0, totalCount: 0 };
  }

  return {
    averageRating: Math.round(agg.averageRating * 10) / 10,
    totalCount: agg.totalCount
  };
};

// [GET] /reviews
const index = async (req, res) => {
  const filter = { status: REVIEW_STATUS.APPROVED };
  const roleParam = typeof req.query.role === 'string' ? req.query.role.trim().toUpperCase() : '';
  if (roleParam) {
    if (roleParam !== ROLES.CUSTOMER && roleParam !== ROLES.LANDLORD) {
      throw new AppError(400, 'Vai trò lọc không hợp lệ!');
    }
    filter.userRole = roleParam;
  }

  let limit = 6;
  if (req.query.limit !== undefined && req.query.limit !== '') {
    const parsedLimit = Number(req.query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1) {
      throw new AppError(400, 'Giới hạn số lượng phải là số nguyên dương!');
    }
    limit = Math.min(parsedLimit, 30);
  }

  const page = queryPage(req.query.page);
  const total = await PlatformReview.countDocuments(filter);
  const paging = pagination(total, page, limit);

  const [reviews, stats] = await Promise.all([
    PlatformReview.find(filter)
      .sort({ isFeatured: -1, createdAt: -1 })
      .skip(paging.skip)
      .limit(paging.limit)
      .populate('userId', 'fullName avatar role')
      .lean(),
    getApprovedStats()
  ]);

  return res.json({
    code: 200,
    data: {
      reviews,
      stats,
      paging
    }
  });
};

// [GET] /reviews/me
const getMine = async (req, res) => {
  const review = await PlatformReview.findOne({ userId: req.user._id })
    .populate('userId', 'fullName avatar role')
    .lean();

  return res.json({
    code: 200,
    data: {
      review: review || null
    }
  });
};

// [POST] /reviews & [PUT] /reviews/me
const upsertMine = async (req, res) => {
  const rating = Number(req.body.rating);
  const content = req.body.content.trim();
  const authorLabel = typeof req.body.authorLabel === 'string' ? req.body.authorLabel.trim() : '';

  let review = await PlatformReview.findOne({ userId: req.user._id });
  const isNew = !review;

  if (!review) {
    review = new PlatformReview({
      userId: req.user._id,
      userRole: req.user.role,
      rating,
      content,
      authorLabel,
      status: REVIEW_STATUS.PENDING,
      rejectReason: '',
      isFeatured: false,
      reviewedBy: null,
      reviewedAt: null
    });
  } else {
    review.userRole = req.user.role;
    review.rating = rating;
    review.content = content;
    review.authorLabel = authorLabel;
    review.status = REVIEW_STATUS.PENDING;
    review.rejectReason = '';
    review.isFeatured = false;
    review.reviewedBy = null;
    review.reviewedAt = null;
  }

  await review.save();
  await review.populate('userId', 'fullName avatar role');

  return res.json({
    code: 200,
    message: isNew
      ? 'Cảm ơn bạn đã gửi đánh giá! Đánh giá đang chờ Quản trị viên duyệt.'
      : 'Đã cập nhật đánh giá và gửi lại cho Quản trị viên duyệt.',
    data: {
      review
    }
  });
};

// [DELETE] /reviews/me
const deleteMine = async (req, res) => {
  const deleted = await PlatformReview.findOneAndDelete({ userId: req.user._id });
  if (!deleted) {
    throw new AppError(404, 'Bạn chưa có đánh giá nào để xóa!');
  }

  return res.json({
    code: 200,
    message: 'Đã xóa đánh giá của bạn!'
  });
};

module.exports = {
  getApprovedStats,
  index,
  getMine,
  upsertMine,
  deleteMine
};

