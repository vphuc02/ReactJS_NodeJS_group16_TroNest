const mongoose = require('mongoose');
const RoommatePost = require('../../models/roommate-post.model');
const User = require('../../models/user.model');
const { ROOMMATE_STATUS, ROLES } = require('../../configs/system.config');
const { escapeRegex } = require('../../helpers/security.helper');
const { AppError } = require('../../helpers/error.helper');
const { removeUnreferencedImages } = require('../../helpers/room.helper');
const { queryText, queryPage, pagination } = require('../../helpers/query.helper');

// [GET] /admin/roommates
module.exports.index = async (req, res) => {
  const status = queryText(req.query.status);
  const authorRole = queryText(req.query.authorRole);
  const keyword = queryText(req.query.keyword);
  const page = queryPage(req.query.page);

  const filter = {};
  if (status && Object.values(ROOMMATE_STATUS).includes(status)) {
    filter.status = status;
  }
  if (authorRole && [ROLES.CUSTOMER, ROLES.LANDLORD].includes(authorRole)) {
    filter.authorRole = authorRole;
  }

  if (keyword) {
    const safeKeyword = escapeRegex(keyword);
    const matchedAuthors = await User.find({
      $or: [
        { fullName: { $regex: safeKeyword, $options: 'i' } },
        { phone: { $regex: safeKeyword, $options: 'i' } },
        { email: { $regex: safeKeyword, $options: 'i' } }
      ]
    })
      .select('_id')
      .lean();
    const authorIds = matchedAuthors.map((u) => u._id);

    filter.$or = [
      { title: { $regex: safeKeyword, $options: 'i' } },
      { address: { $regex: safeKeyword, $options: 'i' } },
      { district: { $regex: safeKeyword, $options: 'i' } },
      { ward: { $regex: safeKeyword, $options: 'i' } }
    ];
    if (authorIds.length > 0) {
      filter.$or.push({ authorId: { $in: authorIds } });
    }
  }

  const [totalFiltered, counts] = await Promise.all([
    RoommatePost.countDocuments(filter),
    Promise.all([
      RoommatePost.countDocuments(),
      RoommatePost.countDocuments({ status: ROOMMATE_STATUS.PENDING }),
      RoommatePost.countDocuments({ status: ROOMMATE_STATUS.APPROVED }),
      RoommatePost.countDocuments({ status: ROOMMATE_STATUS.REJECTED }),
      RoommatePost.countDocuments({ status: ROOMMATE_STATUS.DRAFT }),
      RoommatePost.countDocuments({ status: ROOMMATE_STATUS.CLOSED })
    ]).then(([all, pending, approved, rejected, draft, closed]) => ({
      all,
      pending,
      approved,
      rejected,
      draft,
      closed
    }))
  ]);

  const paging = pagination(totalFiltered, page, 15);
  const posts = await RoommatePost.find(filter)
    .sort({ updatedAt: -1, _id: -1 })
    .skip(paging.skip)
    .limit(paging.limit)
    .populate('authorId', 'fullName phone email avatar role identity.isVerified isBlocked')
    .populate('linkedRoomId', '_id title status')
    .lean();

  return res.json({
    code: 200,
    data: {
      posts,
      paging,
      counts
    }
  });
};

// [GET] /admin/roommates/detail/:id
module.exports.detail = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Bài đăng tìm bạn ghép trọ không tồn tại!');
  }

  const post = await RoommatePost.findById(id)
    .populate('authorId', 'fullName phone email address avatar role facebook identity.isVerified createdAt')
    .populate('linkedRoomId', '_id title price area thumbnail address status')
    .lean();

  if (!post) {
    throw new AppError(404, 'Bài đăng tìm bạn ghép trọ không tồn tại!');
  }

  return res.json({
    code: 200,
    data: { post }
  });
};

// [POST] /admin/roommates/approve/:id
module.exports.approve = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Bài đăng không tồn tại!');
  }

  const post = await RoommatePost.findById(id);
  if (!post) {
    throw new AppError(404, 'Bài đăng không tồn tại!');
  }

  const author = await User.findById(post.authorId);
  if (!author || author.isBlocked) {
    return res.status(400).json({
      code: 400,
      message: 'Không thể duyệt bài đăng do tài khoản người đăng đang bị khóa!'
    });
  }

  post.status = ROOMMATE_STATUS.APPROVED;
  post.rejectReason = '';
  await post.save();

  return res.json({
    code: 200,
    message: `Đã duyệt bài tìm bạn ghép "${post.title}"! Bài đăng đã hiển thị công khai.`
  });
};

// [POST] /admin/roommates/reject/:id
module.exports.reject = async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body || {};

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Bài đăng không tồn tại!');
  }

  if (reason !== undefined && (typeof reason !== 'string' || reason.length > 1000)) {
    throw new AppError(400, 'Lý do từ chối không hợp lệ (tối đa 1000 ký tự)!');
  }

  const post = await RoommatePost.findById(id);
  if (!post) {
    throw new AppError(404, 'Bài đăng không tồn tại!');
  }

  post.status = ROOMMATE_STATUS.REJECTED;
  post.rejectReason =
    (reason || '').trim() ||
    'Thông tin bài đăng tìm bạn ghép chưa đầy đủ hoặc chưa đạt tiêu chuẩn cộng đồng TroNest.';
  await post.save();

  return res.json({
    code: 200,
    message: `Đã từ chối bài đăng "${post.title}"!`
  });
};

// [DELETE / POST] /admin/roommates/delete/:id
module.exports.delete = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Bài đăng không tồn tại!');
  }

  const post = await RoommatePost.findByIdAndDelete(id);
  if (!post) {
    throw new AppError(404, 'Bài đăng không tồn tại!');
  }

  await removeUnreferencedImages([...(post.images || []), post.thumbnail]);

  return res.json({
    code: 200,
    message: 'Đã xóa bài đăng tìm bạn ghép trọ thành công!'
  });
};
