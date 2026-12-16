const Joi = require('joi');

module.exports.startConversation = (req, res, next) => {
  const schema = Joi.object({
    recipientId: Joi.string().hex().length(24).required().messages({
      'string.empty': 'Thiếu thông tin người nhận!',
      'string.length': 'ID người nhận không hợp lệ!',
      'any.required': 'Vui lòng chọn người cần nhắn tin!'
    }),
    roommatePostId: Joi.string().hex().length(24).allow('', null).optional(),
    roomId: Joi.string().hex().length(24).allow('', null).optional()
  });

  const { error, value } = schema.validate(req.body || {}, { abortEarly: true });
  if (error) {
    return res.status(400).json({
      code: 400,
      message: error.details[0].message
    });
  }

  req.body = value;
  next();
};

module.exports.sendMessage = (req, res, next) => {
  const schema = Joi.object({
    content: Joi.string().max(2000).allow('', null).optional(),
    attachments: Joi.array().items(Joi.string()).max(4).optional(),
    type: Joi.string().valid('text', 'image').optional()
  });

  const { error, value } = schema.validate(req.body || {}, { abortEarly: true });
  if (error) {
    return res.status(400).json({
      code: 400,
      message: error.details[0].message
    });
  }

  const trimmed = (value.content || '').trim();
  const hasAttachments = Array.isArray(value.attachments) && value.attachments.length > 0;
  if (!trimmed && !hasAttachments) {
    return res.status(400).json({
      code: 400,
      message: 'Vui lòng nhập nội dung tin nhắn hoặc chọn hình ảnh!'
    });
  }

  req.body = { ...value, content: trimmed };
  next();
};
