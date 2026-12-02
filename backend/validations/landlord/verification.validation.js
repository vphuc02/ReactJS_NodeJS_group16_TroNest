const Joi = require('joi');
const { LANDLORD_OWNER_TYPES, PROPERTY_DOC_TYPES } = require('../../configs/system.config');

const formatValidationError = (error) => {
  const firstDetail = error?.details?.[0];
  return firstDetail ? firstDetail.message : 'Dữ liệu đầu vào không hợp lệ!';
};

const sendOtpSchema = Joi.object({
  phone: Joi.string()
    .trim()
    .pattern(/^0(3|5|7|8|9)\d{8}$/)
    .required()
    .messages({
      'string.empty': 'Vui lòng nhập số điện thoại!',
      'string.pattern.base': 'Số điện thoại phải gồm 10 chữ số di động Việt Nam (03/05/07/08/09).'
    })
});

const verifyOtpSchema = Joi.object({
  phone: Joi.string()
    .trim()
    .pattern(/^0(3|5|7|8|9)\d{8}$/)
    .required()
    .messages({
      'string.pattern.base': 'Số điện thoại không hợp lệ!'
    }),
  otp: Joi.string()
    .trim()
    .pattern(/^\d{6}$/)
    .required()
    .messages({
      'string.empty': 'Vui lòng nhập mã OTP 6 chữ số!',
      'string.pattern.base': 'Mã OTP phải gồm đúng 6 chữ số!'
    })
});

const submitVerificationSchema = Joi.object({
  ownerType: Joi.string()
    .valid(...Object.values(LANDLORD_OWNER_TYPES))
    .required()
    .messages({
      'any.only': 'Loại hình chủ thể cho thuê không hợp lệ!'
    }),
  fullName: Joi.string().trim().min(2).max(120).required().messages({
    'string.empty': 'Vui lòng nhập họ và tên đúng theo CCCD!',
    'string.min': 'Họ và tên phải có ít nhất 2 ký tự!'
  }),
  idNumber: Joi.string()
    .trim()
    .pattern(/^\d{12}$/)
    .required()
    .messages({
      'string.empty': 'Vui lòng nhập số CCCD 12 chữ số!',
      'string.pattern.base': 'Số CCCD gắn chip phải gồm đúng 12 chữ số!'
    }),
  dob: Joi.date().iso().required().messages({
    'date.base': 'Ngày sinh không hợp lệ (định dạng YYYY-MM-DD)!',
    'any.required': 'Vui lòng nhập ngày sinh theo CCCD!'
  }),
  address: Joi.string().trim().min(5).max(300).required().messages({
    'string.empty': 'Vui lòng nhập địa chỉ thường trú theo CCCD!',
    'string.min': 'Địa chỉ thường trú phải có ít nhất 5 ký tự!'
  }),
  issueDate: Joi.date().iso().allow('', null).optional(),
  expiryDate: Joi.date().iso().required().messages({
    'date.base': 'Ngày hết hạn CCCD không hợp lệ!',
    'any.required': 'Vui lòng nhập ngày hết hạn CCCD!'
  }),
  bankName: Joi.string().trim().max(120).allow('', null).optional(),
  accountNumber: Joi.string().trim().max(40).allow('', null).optional(),
  accountHolderName: Joi.string().trim().max(120).allow('', null).optional(),
  taxCode: Joi.string().trim().max(40).allow('', null).optional(),
  companyName: Joi.string().trim().max(160).allow('', null).optional(),
  representativeName: Joi.string().trim().max(120).allow('', null).optional(),
  consentAccepted: Joi.boolean().valid(true).required().messages({
    'any.only': 'Bạn cần đồng ý điều khoản cam kết và bảo vệ dữ liệu cá nhân (NĐ 13/2023)!'
  }),
  deviceFingerprint: Joi.string().trim().max(128).allow('', null).optional()
});

const propertyProofSchema = Joi.object({
  province: Joi.string().trim().min(2).max(100).required().messages({
    'string.empty': 'Vui lòng chọn Tỉnh/Thành phố!'
  }),
  district: Joi.string().trim().max(100).allow('', null).optional(),
  ward: Joi.string().trim().max(100).allow('', null).optional(),
  address: Joi.string().trim().min(5).max(300).required().messages({
    'string.empty': 'Vui lòng nhập địa chỉ cụ thể của tòa nhà/nhà trọ!'
  }),
  docType: Joi.string()
    .valid(...Object.values(PROPERTY_DOC_TYPES))
    .required()
    .messages({
      'any.only': 'Loại giấy tờ chứng minh quyền cho thuê không hợp lệ!'
    }),
  declaredOwnerName: Joi.string().trim().min(2).max(120).required().messages({
    'string.empty': 'Vui lòng nhập tên người đứng tên trên giấy tờ!'
  })
});

const validateBody = (schema) => (req, res, next) => {
  const { error, value } = schema.validate(req.body, {
    abortEarly: true,
    stripUnknown: true
  });
  if (error) {
    return res.status(400).json({
      code: 400,
      message: formatValidationError(error)
    });
  }
  req.body = value;
  return next();
};

module.exports = {
  sendOtp: validateBody(sendOtpSchema),
  verifyOtp: validateBody(verifyOtpSchema),
  submitVerification: validateBody(submitVerificationSchema),
  createPropertyProof: validateBody(propertyProofSchema)
};
