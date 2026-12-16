const Joi = require('joi');

const updateProfileSchema = Joi.object({
  fullName: Joi.string().min(2).max(100).required().messages({
    'string.empty': 'Vui lòng nhập họ tên!',
    'string.min': 'Họ tên phải có ít nhất 2 ký tự!',
    'string.max': 'Họ tên không được vượt quá 100 ký tự!',
    'any.required': 'Vui lòng nhập họ tên!'
  }),
  phone: Joi.string()
    .pattern(/^[0-9]{9,11}$/)
    .allow('', null)
    .optional()
    .messages({
      'string.pattern.base': 'Số điện thoại không hợp lệ (phải gồm 9-11 chữ số)!'
    }),
  address: Joi.string().allow('', null).optional(),
  facebook: Joi.string().allow('', null).optional(),
  avatar: Joi.string().allow('', null).optional()
});

const changePasswordSchema = Joi.object({
  oldPassword: Joi.string().required().messages({
    'string.empty': 'Vui lòng nhập mật khẩu hiện tại!',
    'any.required': 'Mật khẩu hiện tại là bắt buộc!'
  }),
  newPassword: Joi.string().min(6).required().messages({
    'string.empty': 'Vui lòng nhập mật khẩu mới!',
    'string.min': 'Mật khẩu mới phải có ít nhất 6 ký tự!',
    'any.required': 'Mật khẩu mới là bắt buộc!'
  }),
  confirmPassword: Joi.string()
    .valid(Joi.ref('newPassword'))
    .required()
    .messages({
      'any.only': 'Mật khẩu xác nhận không khớp với mật khẩu mới!',
      'string.empty': 'Vui lòng xác nhận lại mật khẩu mới!',
      'any.required': 'Vui lòng xác nhận lại mật khẩu mới!'
    })
});

const validateJson = (schema) => {
  return (req, res, next) => {
    const { error, value } = schema.required().validate(req.body, { abortEarly: true, allowUnknown: true });

    if (error) {
      return res.status(400).json({
        code: 400,
        message: error.details[0].message
      });
    }

    req.body = value;
    next();
  };
};

const datePattern = /^(\d{2}\/\d{2}\/\d{4})?$/;

const saveCccdSchema = Joi.object({
  cccdNumber: Joi.string()
    .trim()
    .pattern(/^(\d{9}|\d{12})$/)
    .required()
    .messages({
      'string.empty': 'Vui lòng nhập số CCCD/CMND!',
      'string.pattern.base': 'Số CCCD phải gồm 12 chữ số (hoặc 9 chữ số đối với CMND cũ)!',
      'any.required': 'Vui lòng nhập số CCCD/CMND!'
    }),
  fullNameOnCard: Joi.string().trim().min(2).max(100).required().messages({
    'string.empty': 'Vui lòng nhập họ và tên trên CCCD!',
    'string.min': 'Họ và tên phải có ít nhất 2 ký tự!',
    'any.required': 'Vui lòng nhập họ và tên trên CCCD!'
  }),
  dateOfBirth: Joi.string().trim().pattern(datePattern).allow('', null).optional().messages({
    'string.pattern.base': 'Ngày sinh phải theo định dạng DD/MM/YYYY!'
  }),
  gender: Joi.string().trim().valid('Nam', 'Nữ', '').allow('', null).optional().messages({
    'any.only': 'Giới tính chỉ chấp nhận Nam hoặc Nữ!'
  }),
  nationality: Joi.string().trim().max(60).allow('', null).optional(),
  placeOfOrigin: Joi.string().trim().max(255).allow('', null).optional(),
  placeOfResidence: Joi.string().trim().max(255).allow('', null).optional(),
  issueDate: Joi.string().trim().pattern(datePattern).allow('', null).optional().messages({
    'string.pattern.base': 'Ngày cấp phải theo định dạng DD/MM/YYYY!'
  }),
  expiryDate: Joi.string().trim().pattern(datePattern).allow('', null).optional().messages({
    'string.pattern.base': 'Ngày hết hạn phải theo định dạng DD/MM/YYYY!'
  }),
  scanMethod: Joi.string().valid('ai', 'ocr', 'qr', 'manual', '').optional(),
  syncToProfile: Joi.boolean().optional()
});

module.exports = {
  updateProfile: validateJson(updateProfileSchema),
  changePassword: validateJson(changePasswordSchema),
  saveCccd: validateJson(saveCccdSchema),
  updateProfileSchema,
  changePasswordSchema,
  saveCccdSchema
};
