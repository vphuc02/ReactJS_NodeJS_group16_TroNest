const mongoose = require('mongoose');
const PlatformReview = require('../../models/platform-review.model');
const User = require('../../models/user.model');
const { getApprovedStats } = require('../client/review.controller');
const { ROLES, REVIEW_STATUS } = require('../../configs/system.config');
const { AppError } = require('../../helpers/error.helper');
const { escapeRegex } = require('../../helpers/security.helper');
const { queryText, queryPage, pagination } = require('../../helpers/query.helper');

const validateReviewId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Đánh giá không tồn tại!');
  }
};

// [GET] /admin/reviews
module.exports.index = async (req, res) => {
  const filter = {};

  const statusParam = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
  if (statusParam && statusParam !== 'ALL') {
    if (!Object.values(REVIEW_STATUS).includes(statusParam)) {
      throw new AppError(400, 'Trạng thái lọc không hợp lệ!');
    }
    filter.status = statusParam;
  }

  const roleParam = typeof req.query.role === 'string' ? req.query.role.trim().toUpperCase() : '';
  if (roleParam && roleParam !== 'ALL') {
    if (roleParam !== ROLES.CUSTOMER && roleParam !== ROLES.LANDLORD) {
      throw new AppError(400, 'Vai trò lọc không hợp lệ!');
    }
    filter.userRole = roleParam;
  }

  const keyword = queryText(req.query.keyword);
  if (keyword) {
    const regex = new RegExp(escapeRegex(keyword), 'i');
    const matchedUsers = await User.find({
      $or: [{ fullName: regex }, { email: regex }]
    })
      .select('_id')
      .lean();
    const matchedUserIds = matchedUsers.map((u) => u._id);

    filter.$or = [
      { content: regex },
      { authorLabel: regex },
      ...(matchedUserIds.length > 0 ? [{ userId: { $in: matchedUserIds } }] : [])
    ];
  }

  const page = queryPage(req.query.page);
  const totalFiltered = await PlatformReview.countDocuments(filter);
  const paging = pagination(totalFiltered, page, 12);

  const [reviews, total, pending, approved, rejected, approvedStats] = await Promise.all([
    PlatformReview.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(paging.skip)
      .limit(paging.limit)
      .populate('userId', 'fullName email avatar role')
      .populate('reviewedBy', 'fullName')
      .lean(),
    PlatformReview.countDocuments(),
    PlatformReview.countDocuments({ status: REVIEW_STATUS.PENDING }),
    PlatformReview.countDocuments({ status: REVIEW_STATUS.APPROVED }),
    PlatformReview.countDocuments({ status: REVIEW_STATUS.REJECTED }),
    getApprovedStats()
  ]);

  return res.json({
    code: 200,
    data: {
      reviews,
      counts: {
        total,
        pending,
        approved,
        rejected,
        averageRating: approvedStats.averageRating
      },
      paging
    }
  });
};

// [POST] /admin/reviews/approve/:id
module.exports.approvePost = async (req, res) => {
  const { id } = req.params;
  validateReviewId(id);

  const review = await PlatformReview.findById(id);
  if (!review) {
    throw new AppError(404, 'Đánh giá không tồn tại!');
  }

  review.status = REVIEW_STATUS.APPROVED;
  review.rejectReason = '';
  review.reviewedBy = req.admin._id;
  review.reviewedAt = new Date();
  await review.save();

  await review.populate('userId', 'fullName email avatar role');
  await review.populate('reviewedBy', 'fullName');

  return res.json({
    code: 200,
    message: 'Đã phê duyệt đánh giá!',
    data: { review }
  });
};

// [POST] /admin/reviews/reject/:id
module.exports.rejectPost = async (req, res) => {
  const { id } = req.params;
  validateReviewId(id);

  const review = await PlatformReview.findById(id);
  if (!review) {
    throw new AppError(404, 'Đánh giá không tồn tại!');
  }

  review.status = REVIEW_STATUS.REJECTED;
  review.isFeatured = false;
  review.rejectReason = req.body.reason.trim();
  review.reviewedBy = req.admin._id;
  review.reviewedAt = new Date();
  await review.save();

  await review.populate('userId', 'fullName email avatar role');
  await review.populate('reviewedBy', 'fullName');

  return res.json({
    code: 200,
    message: 'Đã từ chối đánh giá!',
    data: { review }
  });
};

// [PATCH] /admin/reviews/feature/:id
module.exports.toggleFeature = async (req, res) => {
  const { id } = req.params;
  validateReviewId(id);

  const review = await PlatformReview.findById(id);
  if (!review) {
    throw new AppError(404, 'Đánh giá không tồn tại!');
  }

  if (review.status !== REVIEW_STATUS.APPROVED) {
    throw new AppError(400, 'Chỉ có thể ghim nổi bật đánh giá đã được duyệt!');
  }

  review.isFeatured =
    typeof req.body?.isFeatured === 'boolean' ? req.body.isFeatured : !review.isFeatured;
  await review.save();

  await review.populate('userId', 'fullName email avatar role');
  await review.populate('reviewedBy', 'fullName');

  return res.json({
    code: 200,
    message: review.isFeatured
      ? 'Đã ghim đánh giá nổi bật lên trang chủ!'
      : 'Đã bỏ ghim đánh giá nổi bật!',
    data: { review }
  });
};

// [DELETE] /admin/reviews/delete/:id
module.exports.deletePost = async (req, res) => {
  const { id } = req.params;
  validateReviewId(id);

  const deleted = await PlatformReview.findByIdAndDelete(id);
  if (!deleted) {
    throw new AppError(404, 'Đánh giá không tồn tại!');
  }

  return res.json({
    code: 200,
    message: 'Đã xóa đánh giá thành công!'
  });
};

