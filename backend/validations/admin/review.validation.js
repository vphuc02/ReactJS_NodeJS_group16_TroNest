const Joi = require('joi');

module.exports.rejectReview = (req, res, next) => {
  const schema = Joi.object({
    reason: Joi.string().trim().min(3).max(300).required().messages({
      'string.empty': 'Vui lòng nhập lý do từ chối đánh giá!',
      'string.min': 'Lý do từ chối phải có ít nhất 3 ký tự!',
      'string.max': 'Lý do từ chối không được vượt quá 300 ký tự!',
      'any.required': 'Vui lòng nhập lý do từ chối đánh giá!'
    })
  });

  const { error } = schema.validate(req.body, { abortEarly: true, allowUnknown: true });
  if (error) {
    return res.status(400).json({
      code: 400,
      message: error.details[0].message
    });
  }

  next();
};

module.exports.toggleFeature = (req, res, next) => {
  const schema = Joi.object({
    isFeatured: Joi.boolean().optional()
  });

  const { error } = schema.validate(req.body || {}, { abortEarly: true, allowUnknown: true });
  if (error) {
    return res.status(400).json({
      code: 400,
      message: error.details[0].message
    });
  }

  next();
};

