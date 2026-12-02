const mongoose = require('mongoose');
const Room = require('../../models/room.model');
const Category = require('../../models/category.model');
const LandlordVerification = require('../../models/landlord-verification.model');
const {
  ROOM_DEFAULTS,
  ROOM_STATUS,
  USER_STATUS,
  MODERATION_DECISIONS
} = require('../../configs/system.config');
const { escapeRegex, isSafeStoredImagePath } = require('../../helpers/security.helper');
const { AppError } = require('../../helpers/error.helper');
const { removeUnreferencedImages } = require('../../helpers/room.helper');
const { queryText, queryPage, pagination } = require('../../helpers/query.helper');
const Favorite = require('../../models/favorite.model');
const { geocodeAddress } = require('../../helpers/geocode.helper');
const { getLandlordRoomQuota } = require('../../services/verification/landlord-scoring.service');
const { evaluateRoomModeration } = require('../../services/verification/room-moderation.service');

/**
 * Tự động geocode địa chỉ phòng và cập nhật trường location vào DB.
 * Chạy ngầm (không await) để không làm chậm phản hồi cho người dùng.
 */
function scheduleGeocodeRoom(room) {
  const addressFull = [room.address, room.district, room.ward, room.province]
    .filter(Boolean)
    .join(', ');
  geocodeAddress(addressFull, room.province)
    .then(async (coords) => {
      if (!coords) return;
      await Room.updateOne(
        { _id: room._id },
        {
          $set: {
            'location.type': 'Point',
            'location.coordinates': [coords.lng, coords.lat]
          }
        }
      );
    })
    .catch(() => {
      // Geocode thất bại không gây lỗi cho user — sẽ retry lần sau
    });
}

const DEFAULT_ROOM_VALUES = {
  ...ROOM_DEFAULTS
};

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
      : parsedImages[0] || fallbackThumbnail || DEFAULT_ROOM_VALUES.thumbnail;

  if (!isSafeStoredImagePath(chosenThumb)) {
    chosenThumb = DEFAULT_ROOM_VALUES.thumbnail;
  }

  if (parsedImages.length === 0) {
    parsedImages = [chosenThumb];
  } else if (!parsedImages.includes(chosenThumb)) {
    parsedImages.unshift(chosenThumb);
    parsedImages = parsedImages.slice(0, 6);
  }

  return { parsedImages, chosenThumb };
};

const buildRoomPayload = (body, currentRoom = null) => {
  const { parsedImages, chosenThumb } = parseImages({
    images: body.images,
    thumbnail: body.thumbnail,
    fallbackThumbnail: currentRoom?.thumbnail
  });

  return {
    title: body.title.trim(),
    categoryId: body.categoryId,
    price: Number(body.price),
    deposit: Number(body.deposit) || 0,
    area: Number(body.area),
    capacity: Number(body.capacity) || 2,
    province: body.province || currentRoom?.province || DEFAULT_ROOM_VALUES.province,
    district: body.district || currentRoom?.district || '',
    ward: body.ward || currentRoom?.ward || DEFAULT_ROOM_VALUES.ward,
    address: body.address.trim(),
    thumbnail: chosenThumb,
    images: parsedImages,
    description: body.description || '',
    amenities: parseArrayField(body.amenities),
    electricityPrice:
      body.electricityPrice ||
      currentRoom?.electricityPrice ||
      DEFAULT_ROOM_VALUES.electricityPrice,
    waterPrice: body.waterPrice || currentRoom?.waterPrice || DEFAULT_ROOM_VALUES.waterPrice,
    servicePrice: body.servicePrice || currentRoom?.servicePrice || DEFAULT_ROOM_VALUES.servicePrice
  };
};

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

// [GET] /landlord/rooms
module.exports.index = async (req, res) => {
  const landlordId = req.user._id;
  const status = queryText(req.query.status);
  const keyword = queryText(req.query.keyword);
  const page = queryPage(req.query.page);

  const filter = { landlordId };
  if (status && Object.values(ROOM_STATUS).includes(status)) {
    filter.status = status;
  }
  if (keyword && keyword.trim() !== '') {
    const safeKeyword = escapeRegex(keyword.trim());
    filter.$or = [
      { title: { $regex: safeKeyword, $options: 'i' } },
      { address: { $regex: safeKeyword, $options: 'i' } },
      { ward: { $regex: safeKeyword, $options: 'i' } },
      { district: { $regex: safeKeyword, $options: 'i' } },
      { province: { $regex: safeKeyword, $options: 'i' } }
    ];
  }

  const paging = pagination(await Room.countDocuments(filter), page);
  const rooms = await Room.find(filter)
    .sort({ updatedAt: -1, _id: -1 }).skip(paging.skip).limit(paging.limit)
    .populate('categoryId', 'title')
    .lean();

  return res.json({
    code: 200,
    data: {
      rooms,
      paging,
      query: { status, keyword },
      statusFilter: status || '',
      keyword: keyword || '',
      landlordStatus: req.user.status
    }
  });
};

// [GET] /landlord/rooms/create
module.exports.createGet = async (req, res) => {
  const categories = await Category.find({ status: USER_STATUS.ACTIVE }).lean();

  return res.json({
    code: 200,
    title: 'Đăng tin phòng trọ mới - TroNest',
    data: { categories }
  });
};

// [POST] /landlord/rooms/create
module.exports.createPost = async (req, res) => {
  const { title, categoryId, price, area, address, actionStatus } = req.body;

  if (!title || !categoryId || price == null || !area || !address) {
    return res.status(400).json({
      code: 400,
      message: 'Vui lòng điền đầy đủ các thông tin bắt buộc!'
    });
  }

  const chosenStatus =
    actionStatus === ROOM_STATUS.PENDING ? ROOM_STATUS.PENDING : ROOM_STATUS.DRAFT;

  const verification = await LandlordVerification.findOne({ userId: req.user._id }).lean();
  const quota = getLandlordRoomQuota(req.user, verification);
  if (verification) {
    const activeCount = await Room.countDocuments({
      landlordId: req.user._id,
      status: { $in: [ROOM_STATUS.APPROVED, ROOM_STATUS.PENDING] }
    });
    if (chosenStatus === ROOM_STATUS.PENDING && activeCount >= quota.maxRooms) {
      return res.status(403).json({
        code: 403,
        message: quota.inProbation
          ? `Tài khoản duyệt tự động đang trong giai đoạn hậu kiểm 30 ngày (tối đa ${quota.maxRooms} tin hoạt động). Nộp giấy tờ quyền cho thuê (L2) để mở rộng hạn mức!`
          : `Bạn đã đạt giới hạn ${quota.maxRooms} tin đăng ở cấp xác minh L${quota.effectiveLevel}. Vui lòng nâng cấp xác minh để đăng thêm!`
      });
    }
  }

  const newRoom = new Room({
    ...buildRoomPayload(req.body),
    landlordId: req.user._id,
    status: chosenStatus
  });

  let autoApproved = false;
  if (chosenStatus === ROOM_STATUS.PENDING) {
    const modResult = await evaluateRoomModeration({
      room: newRoom,
      landlord: req.user,
      verification
    });
    newRoom.imageHashes = modResult.imageHashes;
    newRoom.moderation = modResult.moderation;
    if (modResult.moderation.autoDecision === MODERATION_DECISIONS.AUTO_APPROVED) {
      newRoom.status = ROOM_STATUS.APPROVED;
      autoApproved = true;
    }
  }

  await newRoom.save();

  // Tự động geocode địa chỉ → lưu tọa độ GPS (chạy ngầm, không chờ)
  scheduleGeocodeRoom(newRoom);

  return res.json({
    code: 200,
    message: autoApproved
      ? 'Bài đăng đã vượt qua kiểm duyệt tự động (Chủ trọ L2+) và được xuất bản công khai ngay!'
      : chosenStatus === ROOM_STATUS.PENDING
        ? 'Bài đăng đã được gửi đi và đang chờ Admin phê duyệt!'
        : 'Bài đăng đã được lưu vào bản nháp (DRAFT)!',
    roomId: newRoom._id,
    status: newRoom.status,
    autoApproved,
    moderation: newRoom.moderation || null
  });
};

// [GET] /landlord/rooms/edit/:id
module.exports.editGet = async (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) {
    throw new AppError(404, 'Bài đăng không tồn tại hoặc bạn không có quyền chỉnh sửa!');
  }

  const room = await Room.findOne({
    _id: id,
    landlordId: req.user._id
  }).lean();

  if (!room) {
    throw new AppError(404, 'Bài đăng không tồn tại hoặc bạn không có quyền chỉnh sửa!');
  }

  const categories = await Category.find({ status: USER_STATUS.ACTIVE }).lean();

  return res.json({
    code: 200,
    data: { room, categories }
  });
};

// [POST] /landlord/rooms/edit/:id
module.exports.editPost = async (req, res) => {
  const { id } = req.params;
  const { actionStatus } = req.body;

  if (!isValidId(id)) {
    throw new AppError(404, 'Bài đăng không tồn tại hoặc bạn không có quyền sửa!');
  }

  const room = await Room.findOne({
    _id: id,
    landlordId: req.user._id
  });

  if (!room) {
    throw new AppError(404, 'Bài đăng không tồn tại hoặc bạn không có quyền sửa!');
  }

  const previousImages = [...(room.images || []), room.thumbnail];
  Object.assign(room, buildRoomPayload(req.body, room));

  if (actionStatus === ROOM_STATUS.PENDING) {
    room.status = ROOM_STATUS.PENDING;
    room.rejectReason = '';
  } else if (actionStatus === ROOM_STATUS.DRAFT) {
    room.status = ROOM_STATUS.DRAFT;
  } else if (room.status === ROOM_STATUS.APPROVED) {
    room.status = ROOM_STATUS.PENDING;
    room.rejectReason = '';
  }

  let autoApproved = false;
  if (room.status === ROOM_STATUS.PENDING) {
    const verification = await LandlordVerification.findOne({ userId: req.user._id }).lean();
    const modResult = await evaluateRoomModeration({
      room,
      landlord: req.user,
      verification
    });
    room.imageHashes = modResult.imageHashes;
    room.moderation = modResult.moderation;
    if (modResult.moderation.autoDecision === MODERATION_DECISIONS.AUTO_APPROVED) {
      room.status = ROOM_STATUS.APPROVED;
      autoApproved = true;
    }
  }

  await room.save();

  // Re-geocode nếu địa chỉ thay đổi (chạy ngầm)
  scheduleGeocodeRoom(room);

  const currentImages = new Set([room.thumbnail, ...(room.images || [])]);
  const removedImages = previousImages.filter((img) => img && !currentImages.has(img));

  if (removedImages.length > 0) {
    await removeUnreferencedImages(removedImages);
  }

  return res.json({
    code: 200,
    status: room.status,
    autoApproved,
    moderation: room.moderation || null,
    message: autoApproved
      ? 'Bài đăng đã cập nhật và được hệ thống tự động phê duyệt xuất bản!'
      : room.status === ROOM_STATUS.PENDING
        ? 'Bài đăng đã được cập nhật và gửi Admin phê duyệt!'
        : 'Cập nhật bài đăng thành công!'
  });
};

// [POST] /landlord/rooms/delete/:id
module.exports.deletePost = async (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) {
    throw new AppError(404, 'Bài đăng không tồn tại hoặc bạn không có quyền xóa!');
  }

  const room = await Room.findOneAndDelete({
    _id: id,
    landlordId: req.user._id
  });

  if (!room) {
    throw new AppError(404, 'Bài đăng không tồn tại hoặc bạn không có quyền xóa!');
  }

  await Favorite.deleteMany({ roomId: room._id });
  await removeUnreferencedImages([...(room.images || []), room.thumbnail]);

  return res.json({
    code: 200,
    message: 'Đã xóa bài đăng thành công!'
  });
};

// [POST] /landlord/rooms/submit/:id hoặc [PATCH] /landlord/rooms/status/:id
module.exports.submitPost = async (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) {
    throw new AppError(404, 'Bài đăng không tồn tại!');
  }

  const room = await Room.findOne({
    _id: id,
    landlordId: req.user._id
  });

  if (!room) {
    throw new AppError(404, 'Bài đăng không tồn tại!');
  }

  const targetStatus = req.body?.status === ROOM_STATUS.DRAFT ? ROOM_STATUS.DRAFT : ROOM_STATUS.PENDING;
  room.status = targetStatus;
  room.rejectReason = '';

  let autoApproved = false;
  if (targetStatus === ROOM_STATUS.PENDING) {
    const verification = await LandlordVerification.findOne({ userId: req.user._id }).lean();
    const modResult = await evaluateRoomModeration({
      room,
      landlord: req.user,
      verification
    });
    room.imageHashes = modResult.imageHashes;
    room.moderation = modResult.moderation;
    if (modResult.moderation.autoDecision === MODERATION_DECISIONS.AUTO_APPROVED) {
      room.status = ROOM_STATUS.APPROVED;
      autoApproved = true;
    }
  }

  await room.save();

  return res.json({
    code: 200,
    status: room.status,
    autoApproved,
    moderation: room.moderation || null,
    message: autoApproved
      ? 'Bài đăng đạt chuẩn kiểm duyệt tự động và đã được xuất bản công khai!'
      : targetStatus === ROOM_STATUS.DRAFT
        ? 'Đã chuyển bài đăng về trạng thái Bản nháp (DRAFT)!'
        : 'Bài đăng đã được gửi tới Admin để phê duyệt!'
  });
};

module.exports.changeStatus = module.exports.submitPost;

// [POST] /landlord/rooms/upload-images
module.exports.uploadImages = async (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({
      code: 400,
      message: 'Vui lòng chọn ít nhất một hình ảnh để tải lên!'
    });
  }

  const fileUrls = req.files.map((file) => file.url || file.path || `/uploads/rooms/${file.filename}`);
  return res.json({
    code: 200,
    message: `Đã tải lên thành công ${fileUrls.length} ảnh!`,
    urls: fileUrls,
    images: fileUrls
  });
};
