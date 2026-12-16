const Joi = require('joi');

module.exports.upsertReview = (req, res, next) => {
  const schema = Joi.object({
    rating: Joi.number().integer().min(1).max(5).required().messages({
      'number.base': 'Số sao đánh giá phải là số nguyên từ 1 đến 5!',
      'number.integer': 'Số sao đánh giá phải là số nguyên từ 1 đến 5!',
      'number.min': 'Số sao đánh giá tối thiểu là 1!',
      'number.max': 'Số sao đánh giá tối đa là 5!',
      'any.required': 'Vui lòng chọn số sao đánh giá!'
    }),
    content: Joi.string().trim().min(10).max(600).required().messages({
      'string.empty': 'Nội dung đánh giá không được để trống!',
      'string.min': 'Nội dung đánh giá phải có ít nhất 10 ký tự!',
      'string.max': 'Nội dung đánh giá không được vượt quá 600 ký tự!',
      'any.required': 'Nội dung đánh giá không được để trống!'
    }),
    authorLabel: Joi.string().trim().max(80).allow('', null).optional().messages({
      'string.max': 'Mô tả ngắn không được vượt quá 80 ký tự!'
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

