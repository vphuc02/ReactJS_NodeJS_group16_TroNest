const mongoose = require('mongoose');
const RoommatePost = require('../../models/roommate-post.model');
const Room = require('../../models/room.model');
const User = require('../../models/user.model');
const {
  ROOM_DEFAULTS,
  ROOM_STATUS,
  ROOMMATE_STATUS,
  ROOMMATE_POST_TYPES,
  ROLES
} = require('../../configs/system.config');
const { escapeRegex, isSafeStoredImagePath } = require('../../helpers/security.helper');
const { AppError } = require('../../helpers/error.helper');
const { removeUnreferencedImages } = require('../../helpers/room.helper');
const { queryText, queryPage, pagination } = require('../../helpers/query.helper');
const { geocodeAddress } = require('../../helpers/geocode.helper');

function scheduleGeocodeRoommatePost(post) {
  const addressFull = [post.address, post.district, post.ward, post.province]
    .filter(Boolean)
    .join(', ');
  geocodeAddress(addressFull, post.province)
    .then(async (coords) => {
      if (!coords) return;
      await RoommatePost.updateOne(
        { _id: post._id },
        {
          $set: {
            'location.type': 'Point',
            'location.coordinates': [coords.lng, coords.lat]
          }
        }
      );
    })
    .catch(() => {});
}

const parseArrayField = (value) => {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value === 'string' && value.trim() !== '') return [value.trim()];
  return [];
};

const parseImages = ({ images, thumbnail, fallbackThumbnail }) => {
  let parsedImages = parseArrayField(images).filter(isSafeStoredImagePath).slice(0, 6);

  let chosenThumb =
    typeof thumbnail === 'string' && isSafeStoredImagePath(thumbnail.trim())
      ? thumbnail.trim()
      : parsedImages[0] || fallbackThumbnail || ROOM_DEFAULTS.thumbnail;

  if (!isSafeStoredImagePath(chosenThumb)) {
    chosenThumb = ROOM_DEFAULTS.thumbnail;
  }

  if (parsedImages.length === 0) {
    parsedImages = [chosenThumb];
  } else if (!parsedImages.includes(chosenThumb)) {
    parsedImages.unshift(chosenThumb);
    parsedImages = parsedImages.slice(0, 6);
  }

  return { parsedImages, chosenThumb };
};

const sanitizePostForPublicViewer = (post, viewer = null) => {
  if (!post) return post;
  const obj = typeof post.toObject === 'function' ? post.toObject() : { ...post };
  const isOwnerOrAdmin =
    viewer &&
    (viewer.role === ROLES.ADMIN || String(obj.authorId?._id || obj.authorId) === String(viewer._id));

  if (!obj.showPhonePublicly && !isOwnerOrAdmin && obj.authorId && typeof obj.authorId === 'object') {
    obj.authorId = { ...obj.authorId, phone: '' };
  }
  return obj;
};

const buildRoommatePayload = (body, currentPost = null) => {
  const { parsedImages, chosenThumb } = parseImages({
    images: body.images,
    thumbnail: body.thumbnail,
    fallbackThumbnail: currentPost?.thumbnail
  });

  const poster = body.posterInfo || {};
  const lifestyle = body.lifestyle || {};

  return {
    title: body.title.trim(),
    postType: body.postType || currentPost?.postType || ROOMMATE_POST_TYPES.HAVE_ROOM,
    linkedRoomId: body.linkedRoomId ? body.linkedRoomId : null,
    province: body.province || currentPost?.province || ROOM_DEFAULTS.province,
    district: body.district || '',
    ward: body.ward || '',
    address: body.address.trim(),
    thumbnail: chosenThumb,
    images: parsedImages,
    area: body.area ? Number(body.area) : currentPost?.area || 20,
    totalCapacity: body.totalCapacity ? Number(body.totalCapacity) : currentPost?.totalCapacity || 2,
    neededSlots: body.neededSlots ? Number(body.neededSlots) : currentPost?.neededSlots || 1,
    rentPerPerson: Number(body.rentPerPerson) || 0,
    depositPerPerson: Number(body.depositPerPerson) || 0,
    electricityPrice:
      body.electricityPrice || currentPost?.electricityPrice || ROOM_DEFAULTS.electricityPrice,
    waterPrice: body.waterPrice || currentPost?.waterPrice || ROOM_DEFAULTS.waterPrice,
    servicePrice: body.servicePrice || currentPost?.servicePrice || ROOM_DEFAULTS.servicePrice,
    amenities: parseArrayField(body.amenities),
    roomDescription: body.roomDescription || '',
    moveInDate: (body.moveInDate || '').trim() || 'Ở ngay',
    posterInfo: {
      gender: poster.gender || currentPost?.posterInfo?.gender || 'other',
      birthYear: poster.birthYear ? Number(poster.birthYear) : null,
      occupation: poster.occupation || currentPost?.posterInfo?.occupation || 'student',
      workplaceOrSchool: (poster.workplaceOrSchool || '').trim(),
      hometown: (poster.hometown || '').trim(),
      bio: (poster.bio || '').trim()
    },
    lifestyle: {
      preferredGender: lifestyle.preferredGender || 'any',
      preferredOccupation: lifestyle.preferredOccupation || 'any',
      sleepSchedule: lifestyle.sleepSchedule || 'flexible',
      curfewNote: (lifestyle.curfewNote || '').trim() || 'Giờ giấc tự do',
      cookingHabit: lifestyle.cookingHabit || 'cook_separately',
      smoking: lifestyle.smoking || 'no',
      drinking: lifestyle.drinking || 'occasionally',
      pets: lifestyle.pets || 'no',
      cleanliness: lifestyle.cleanliness || 'very_clean',
      guestPolicy: lifestyle.guestPolicy || 'ask_first',
      noiseLevel: lifestyle.noiseLevel || 'quiet',
      extraNotes: (lifestyle.extraNotes || '').trim()
    },
    showPhonePublicly: body.showPhonePublicly !== undefined ? Boolean(body.showPhonePublicly) : true
  };
};

// [GET] /roommates — Danh sách công khai bài tìm bạn ghép trọ đã được Admin duyệt
module.exports.index = async (req, res) => {
  const keyword = queryText(req.query.keyword);
  const province = queryText(req.query.province);
  const district = queryText(req.query.district);
  const preferredGender = queryText(req.query.preferredGender);
  const sleepSchedule = queryText(req.query.sleepSchedule);
  const cookingHabit = queryText(req.query.cookingHabit);
  const smoking = queryText(req.query.smoking);
  const pets = queryText(req.query.pets);
  const occupation = queryText(req.query.occupation);
  const postType = queryText(req.query.postType);
  const maxPriceRaw = queryText(req.query.maxPrice);
  const sort = queryText(req.query.sort) || 'newest';
  const page = queryPage(req.query.page);

  const blockedUsers = await User.find({ isBlocked: true }).select('_id').lean();
  const blockedIds = blockedUsers.map((u) => u._id);

  const filter = {
    status: ROOMMATE_STATUS.APPROVED,
    ...(blockedIds.length > 0 ? { authorId: { $nin: blockedIds } } : {})
  };

  if (keyword) {
    const safe = escapeRegex(keyword);
    filter.$or = [
      { title: { $regex: safe, $options: 'i' } },
      { address: { $regex: safe, $options: 'i' } },
      { ward: { $regex: safe, $options: 'i' } },
      { district: { $regex: safe, $options: 'i' } },
      { 'posterInfo.workplaceOrSchool': { $regex: safe, $options: 'i' } }
    ];
  }

  if (province) {
    const cleanProv = province.replace(/^(Thành phố|Tỉnh|TP\.?)\s+/i, '').trim();
    if (cleanProv) filter.province = { $regex: escapeRegex(cleanProv), $options: 'i' };
  }

  if (district) {
    const cleanDist = district.replace(/^(Quận|Huyện|Thị xã|Phường|Xã|TP\.?)\s+/i, '').trim();
    if (cleanDist) {
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          { district: { $regex: escapeRegex(cleanDist), $options: 'i' } },
          { ward: { $regex: escapeRegex(cleanDist), $options: 'i' } },
          { address: { $regex: escapeRegex(cleanDist), $options: 'i' } }
        ]
      });
    }
  }

  if (maxPriceRaw && /^\d+$/.test(maxPriceRaw)) {
    filter.rentPerPerson = { $lte: Number(maxPriceRaw) };
  }

  if (preferredGender && ['male', 'female', 'any'].includes(preferredGender)) {
    filter['lifestyle.preferredGender'] = preferredGender;
  }
  if (sleepSchedule) filter['lifestyle.sleepSchedule'] = sleepSchedule;
  if (cookingHabit) filter['lifestyle.cookingHabit'] = cookingHabit;
  if (smoking) filter['lifestyle.smoking'] = smoking;
  if (pets) filter['lifestyle.pets'] = pets;
  if (occupation) filter['posterInfo.occupation'] = occupation;
  if (postType && Object.values(ROOMMATE_POST_TYPES).includes(postType)) {
    filter.postType = postType;
  }

  let sortOption = { createdAt: -1, _id: -1 };
  if (sort === 'price-asc') sortOption = { rentPerPerson: 1, _id: -1 };
  else if (sort === 'price-desc') sortOption = { rentPerPerson: -1, _id: -1 };
  else if (sort === 'views-desc') sortOption = { views: -1, _id: -1 };

  const limit = 9;
  const total = await RoommatePost.countDocuments(filter);
  const paging = pagination(total, page, limit);

  const posts = await RoommatePost.find(filter)
    .sort(sortOption)
    .skip(paging.skip)
    .limit(paging.limit)
    .populate('authorId', 'fullName avatar phone role identity.isVerified facebook createdAt')
    .populate('linkedRoomId', '_id title price area thumbnail address status')
    .lean();

  return res.json({
    code: 200,
    data: {
      posts: posts.map((p) => sanitizePostForPublicViewer(p, req.user)),
      paging
    }
  });
};

// [GET] /roommates/detail/:id
module.exports.detail = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Bài tìm bạn ghép trọ không tồn tại hoặc chưa được phê duyệt!');
  }

  const post = await RoommatePost.findById(id)
    .populate('authorId', 'fullName avatar phone email role facebook address identity.isVerified isBlocked createdAt')
    .populate('linkedRoomId', '_id title price area thumbnail images address ward district province status');

  if (!post || !post.authorId || post.authorId.isBlocked) {
    throw new AppError(404, 'Bài tìm bạn ghép trọ không tồn tại hoặc chưa được phê duyệt!');
  }

  const isOwnerOrAdmin =
    req.user &&
    (req.user.role === ROLES.ADMIN || String(post.authorId._id) === String(req.user._id));

  if (post.status !== ROOMMATE_STATUS.APPROVED && !isOwnerOrAdmin) {
    throw new AppError(404, 'Bài tìm bạn ghép trọ không tồn tại hoặc chưa được phê duyệt!');
  }

  if (post.status === ROOMMATE_STATUS.APPROVED && !isOwnerOrAdmin) {
    await RoommatePost.updateOne({ _id: post._id }, { $inc: { views: 1 } });
    post.views = (post.views || 0) + 1;
  }

  const cleanProv = (post.province || '').replace(/^(Thành phố|Tỉnh|TP\.?)\s+/i, '').trim();
  const relatedPosts = await RoommatePost.find({
    _id: { $ne: post._id },
    status: ROOMMATE_STATUS.APPROVED,
    ...(cleanProv ? { province: { $regex: escapeRegex(cleanProv), $options: 'i' } } : {})
  })
    .sort({ createdAt: -1 })
    .limit(4)
    .populate('authorId', 'fullName avatar role identity.isVerified')
    .lean();

  return res.json({
    code: 200,
    data: {
      post: sanitizePostForPublicViewer(post, req.user),
      relatedPosts: relatedPosts.map((p) => sanitizePostForPublicViewer(p, req.user))
    }
  });
};

// [GET] /roommates/form-options — Danh sách phòng của chủ trọ/hệ thống để đính kèm nhanh khi đăng bài ghép
module.exports.formOptions = async (req, res) => {
  let myRooms = [];
  if (req.user.role === ROLES.LANDLORD) {
    myRooms = await Room.find({
      landlordId: req.user._id,
      status: ROOM_STATUS.APPROVED
    })
      .select('title price deposit area capacity province district ward address thumbnail images amenities electricityPrice waterPrice servicePrice description')
      .sort({ updatedAt: -1 })
      .lean();
  }

  return res.json({
    code: 200,
    data: {
      myRooms
    }
  });
};

// [GET] /roommates/my-posts — Danh sách bài đăng tìm ghép của người dùng hiện tại
module.exports.myPosts = async (req, res) => {
  const status = queryText(req.query.status);
  const keyword = queryText(req.query.keyword);
  const page = queryPage(req.query.page);

  const filter = { authorId: req.user._id };
  if (status && Object.values(ROOMMATE_STATUS).includes(status)) {
    filter.status = status;
  }
  if (keyword) {
    const safe = escapeRegex(keyword);
    filter.$or = [
      { title: { $regex: safe, $options: 'i' } },
      { address: { $regex: safe, $options: 'i' } }
    ];
  }

  const [total, counts] = await Promise.all([
    RoommatePost.countDocuments(filter),
    Promise.all([
      RoommatePost.countDocuments({ authorId: req.user._id }),
      RoommatePost.countDocuments({ authorId: req.user._id, status: ROOMMATE_STATUS.APPROVED }),
      RoommatePost.countDocuments({ authorId: req.user._id, status: ROOMMATE_STATUS.PENDING }),
      RoommatePost.countDocuments({ authorId: req.user._id, status: ROOMMATE_STATUS.REJECTED }),
      RoommatePost.countDocuments({ authorId: req.user._id, status: ROOMMATE_STATUS.DRAFT }),
      RoommatePost.countDocuments({ authorId: req.user._id, status: ROOMMATE_STATUS.CLOSED })
    ]).then(([all, approved, pending, rejected, draft, closed]) => ({
      all,
      approved,
      pending,
      rejected,
      draft,
      closed
    }))
  ]);

  const paging = pagination(total, page, 12);
  const posts = await RoommatePost.find(filter)
    .sort({ updatedAt: -1, _id: -1 })
    .skip(paging.skip)
    .limit(paging.limit)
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

// [POST] /roommates/create
module.exports.createPost = async (req, res) => {
  if (req.body.linkedRoomId) {
    const linked = await Room.findOne({
      _id: req.body.linkedRoomId,
      status: ROOM_STATUS.APPROVED
    }).lean();
    if (!linked) {
      throw new AppError(400, 'Phòng trọ liên kết không tồn tại hoặc chưa được duyệt!');
    }
  }

  const chosenStatus =
    req.body.actionStatus === ROOMMATE_STATUS.DRAFT
      ? ROOMMATE_STATUS.DRAFT
      : ROOMMATE_STATUS.PENDING;

  const newPost = new RoommatePost({
    ...buildRoommatePayload(req.body),
    authorId: req.user._id,
    authorRole: req.user.role,
    status: chosenStatus
  });

  await newPost.save();
  scheduleGeocodeRoommatePost(newPost);

  return res.json({
    code: 200,
    message:
      chosenStatus === ROOMMATE_STATUS.PENDING
        ? 'Đã gửi bài tìm bạn ghép trọ! Bài đăng đang chờ Admin phê duyệt.'
        : 'Đã lưu nháp bài tìm bạn ghép trọ!',
    postId: newPost._id,
    data: { post: newPost }
  });
};

// [GET] /roommates/edit/:id
module.exports.editGet = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Bài đăng không tồn tại!');
  }

  const post = await RoommatePost.findOne({ _id: id, authorId: req.user._id }).lean();
  if (!post) {
    throw new AppError(404, 'Bài đăng không tồn tại hoặc bạn không có quyền chỉnh sửa!');
  }

  let myRooms = [];
  if (req.user.role === ROLES.LANDLORD) {
    myRooms = await Room.find({ landlordId: req.user._id, status: ROOM_STATUS.APPROVED })
      .select('title price deposit area capacity province district ward address thumbnail images amenities electricityPrice waterPrice servicePrice description')
      .lean();
  }

  return res.json({
    code: 200,
    data: { post, myRooms }
  });
};

// [PUT / POST] /roommates/edit/:id
module.exports.editPost = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Bài đăng không tồn tại!');
  }

  const currentPost = await RoommatePost.findOne({ _id: id, authorId: req.user._id });
  if (!currentPost) {
    throw new AppError(404, 'Bài đăng không tồn tại hoặc bạn không có quyền chỉnh sửa!');
  }

  if (req.body.linkedRoomId) {
    const linked = await Room.findOne({
      _id: req.body.linkedRoomId,
      status: ROOM_STATUS.APPROVED
    }).lean();
    if (!linked) {
      throw new AppError(400, 'Phòng trọ liên kết không tồn tại hoặc chưa được duyệt!');
    }
  }

  const oldImages = [...(currentPost.images || []), currentPost.thumbnail];
  const payload = buildRoommatePayload(req.body, currentPost);

  let nextStatus = currentPost.status;
  if (req.body.actionStatus === ROOMMATE_STATUS.DRAFT) {
    nextStatus = ROOMMATE_STATUS.DRAFT;
  } else if (req.body.actionStatus === ROOMMATE_STATUS.PENDING) {
    nextStatus = ROOMMATE_STATUS.PENDING;
  } else if (currentPost.status === ROOMMATE_STATUS.REJECTED) {
    nextStatus = ROOMMATE_STATUS.PENDING;
  }

  Object.assign(currentPost, payload, {
    status: nextStatus,
    ...(nextStatus === ROOMMATE_STATUS.PENDING ? { rejectReason: '' } : {})
  });

  await currentPost.save();
  scheduleGeocodeRoommatePost(currentPost);

  const newImages = new Set([...(currentPost.images || []), currentPost.thumbnail]);
  const removedImages = oldImages.filter((img) => img && !newImages.has(img));
  await removeUnreferencedImages(removedImages);

  return res.json({
    code: 200,
    message:
      nextStatus === ROOMMATE_STATUS.PENDING
        ? 'Đã cập nhật và gửi bài đăng chờ Admin duyệt!'
        : 'Đã cập nhật bài đăng tìm bạn ghép trọ!',
    data: { post: currentPost }
  });
};

// [POST] /roommates/submit/:id — Gửi duyệt lại
module.exports.submitPost = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Bài đăng không tồn tại!');
  }

  const post = await RoommatePost.findOne({ _id: id, authorId: req.user._id });
  if (!post) {
    throw new AppError(404, 'Bài đăng không tồn tại hoặc bạn không có quyền thao tác!');
  }

  post.status = ROOMMATE_STATUS.PENDING;
  post.rejectReason = '';
  await post.save();

  return res.json({
    code: 200,
    message: 'Đã gửi bài đăng lên Admin để chờ kiểm duyệt!'
  });
};

// [PATCH] /roommates/close/:id — Đánh dấu đã tìm đủ bạn ghép trọ
module.exports.closePost = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Bài đăng không tồn tại!');
  }

  const post = await RoommatePost.findOne({ _id: id, authorId: req.user._id });
  if (!post) {
    throw new AppError(404, 'Bài đăng không tồn tại hoặc bạn không có quyền thao tác!');
  }

  post.status = ROOMMATE_STATUS.CLOSED;
  await post.save();

  return res.json({
    code: 200,
    message: 'Đã đóng bài đăng (đánh dấu đã tìm đủ bạn ghép trọ)!'
  });
};

// [DELETE] /roommates/delete/:id
module.exports.deletePost = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Bài đăng không tồn tại!');
  }

  const post = await RoommatePost.findOneAndDelete({ _id: id, authorId: req.user._id });
  if (!post) {
    throw new AppError(404, 'Bài đăng không tồn tại hoặc bạn không có quyền xóa!');
  }

  await removeUnreferencedImages([...(post.images || []), post.thumbnail]);

  return res.json({
    code: 200,
    message: 'Đã xóa bài đăng tìm bạn ghép trọ thành công!'
  });
};

// [POST] /roommates/upload-images — Trả về URL ảnh đã nén
module.exports.uploadImages = async (req, res) => {
  const files = req.files || [];
  const imageUrls = files.map((file) => file.path);

  return res.json({
    code: 200,
    message: 'Tải lên hình ảnh thành công!',
    images: imageUrls
  });
};
