const Joi = require('joi');
const {
  ROOMMATE_STATUS,
  ROOMMATE_POST_TYPES,
  LIFESTYLE_ENUMS
} = require('../../configs/system.config');

const posterInfoSchema = Joi.object({
  gender: Joi.string().valid(...LIFESTYLE_ENUMS.GENDER).optional(),
  birthYear: Joi.number().integer().min(1950).max(2012).allow(null, '').optional(),
  occupation: Joi.string().valid(...LIFESTYLE_ENUMS.OCCUPATION).optional(),
  workplaceOrSchool: Joi.string().max(150).allow('', null).optional(),
  hometown: Joi.string().max(100).allow('', null).optional(),
  bio: Joi.string().max(800).allow('', null).optional()
}).optional();

const lifestyleSchema = Joi.object({
  preferredGender: Joi.string().valid(...LIFESTYLE_ENUMS.PREFERRED_GENDER).optional(),
  preferredOccupation: Joi.string().valid(...LIFESTYLE_ENUMS.PREFERRED_OCCUPATION).optional(),
  sleepSchedule: Joi.string().valid(...LIFESTYLE_ENUMS.SLEEP_SCHEDULE).optional(),
  curfewNote: Joi.string().max(120).allow('', null).optional(),
  cookingHabit: Joi.string().valid(...LIFESTYLE_ENUMS.COOKING_HABIT).optional(),
  smoking: Joi.string().valid(...LIFESTYLE_ENUMS.SMOKING).optional(),
  drinking: Joi.string().valid(...LIFESTYLE_ENUMS.DRINKING).optional(),
  pets: Joi.string().valid(...LIFESTYLE_ENUMS.PETS).optional(),
  cleanliness: Joi.string().valid(...LIFESTYLE_ENUMS.CLEANLINESS).optional(),
  guestPolicy: Joi.string().valid(...LIFESTYLE_ENUMS.GUEST_POLICY).optional(),
  noiseLevel: Joi.string().valid(...LIFESTYLE_ENUMS.NOISE_LEVEL).optional(),
  extraNotes: Joi.string().max(800).allow('', null).optional()
}).optional();

module.exports.upsertPost = async (req, res, next) => {
  const schema = Joi.object({
    title: Joi.string().min(5).max(200).required().messages({
      'string.empty': 'Tiêu đề bài tìm bạn ghép không được để trống!',
      'string.min': 'Tiêu đề bài đăng phải từ 5 ký tự trở lên!',
      'string.max': 'Tiêu đề bài đăng không được vượt quá 200 ký tự!',
      'any.required': 'Vui lòng nhập tiêu đề bài tìm bạn ghép!'
    }),
    postType: Joi.string()
      .valid(...Object.values(ROOMMATE_POST_TYPES))
      .optional(),
    linkedRoomId: Joi.string().hex().length(24).allow('', null).optional(),
    province: Joi.string().max(100).allow('', null).optional(),
    district: Joi.string().max(100).allow('', null).optional(),
    ward: Joi.string().max(100).allow('', null).optional(),
    address: Joi.string().min(3).max(250).required().messages({
      'string.empty': 'Địa chỉ phòng trọ không được để trống!',
      'string.min': 'Địa chỉ cần tối thiểu 3 ký tự!',
      'any.required': 'Vui lòng nhập địa chỉ phòng trọ!'
    }),
    thumbnail: Joi.string().allow('', null).optional(),
    images: Joi.alternatives()
      .try(
        Joi.array().items(Joi.string()).max(6).messages({
          'array.max': 'Chỉ được chọn tối đa 6 hình ảnh!'
        }),
        Joi.string().allow('', null)
      )
      .optional(),
    area: Joi.number().min(1).max(1000).allow(null, '').optional().messages({
      'number.base': 'Diện tích phải là số hợp lệ!',
      'number.min': 'Diện tích phải lớn hơn 0 m²!'
    }),
    totalCapacity: Joi.number().integer().min(1).max(20).allow(null, '').optional(),
    neededSlots: Joi.number().integer().min(1).max(10).allow(null, '').optional(),
    rentPerPerson: Joi.number().min(0).required().messages({
      'number.base': 'Chi phí dự kiến mỗi người phải là số hợp lệ!',
      'number.min': 'Chi phí không thể nhỏ hơn 0!',
      'any.required': 'Vui lòng nhập chi phí thuê dự kiến mỗi người!'
    }),
    depositPerPerson: Joi.number().min(0).allow(null, '').optional(),
    electricityPrice: Joi.string().max(100).allow('', null).optional(),
    waterPrice: Joi.string().max(100).allow('', null).optional(),
    servicePrice: Joi.string().max(100).allow('', null).optional(),
    amenities: Joi.alternatives().try(Joi.array().items(Joi.string()), Joi.string()).optional(),
    roomDescription: Joi.string().max(4000).allow('', null).optional(),
    moveInDate: Joi.string().max(100).allow('', null).optional(),
    posterInfo: posterInfoSchema,
    lifestyle: lifestyleSchema,
    showPhonePublicly: Joi.boolean().optional(),
    actionStatus: Joi.string().valid(ROOMMATE_STATUS.DRAFT, ROOMMATE_STATUS.PENDING).optional()
  });

  const { error, value } = schema.validate(req.body || {}, {
    abortEarly: true,
    allowUnknown: true
  });

  if (error) {
    return res.status(400).json({
      code: 400,
      message: error.details[0].message
    });
  }

  req.body = value;
  next();
};
