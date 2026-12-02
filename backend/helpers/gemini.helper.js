const { GoogleGenAI, Type } = require('@google/genai');
const sharp = require('sharp');
const { AppError } = require('./error.helper');

const DEFAULT_MODEL = 'gemini-3.1-flash-lite';
const FALLBACK_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'];

const CCCD_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    isValidCccd: {
      type: Type.BOOLEAN,
      description: 'true nếu ảnh là thẻ Căn cước công dân / Chứng minh nhân dân / Thẻ căn cước Việt Nam rõ nét, false nếu không phải hoặc quá mờ không đọc được'
    },
    rejectReason: {
      type: Type.STRING,
      description: 'Lý do từ chối ngắn gọn bằng tiếng Việt nếu isValidCccd là false, để trống nếu hợp lệ'
    },
    cccdNumber: {
      type: Type.STRING,
      description: 'Số CCCD (12 chữ số) hoặc số CMND cũ'
    },
    fullName: {
      type: Type.STRING,
      description: 'Họ và tên đầy đủ trên thẻ (có dấu tiếng Việt chuẩn)'
    },
    dateOfBirth: {
      type: Type.STRING,
      description: 'Ngày sinh theo định dạng DD/MM/YYYY'
    },
    gender: {
      type: Type.STRING,
      description: 'Giới tính: Nam hoặc Nữ (để trống nếu không thấy)'
    },
    nationality: {
      type: Type.STRING,
      description: 'Quốc tịch (ví dụ: Việt Nam)'
    },
    placeOfOrigin: {
      type: Type.STRING,
      description: 'Quê quán trên thẻ'
    },
    placeOfResidence: {
      type: Type.STRING,
      description: 'Nơi thường trú / Nơi cư trú trên thẻ'
    },
    issueDate: {
      type: Type.STRING,
      description: 'Ngày cấp theo định dạng DD/MM/YYYY (nếu có trong ảnh, để trống nếu không thấy)'
    },
    expiryDate: {
      type: Type.STRING,
      description: 'Có giá trị đến theo định dạng DD/MM/YYYY (nếu có trong ảnh, để trống nếu không thấy)'
    }
  },
  required: [
    'isValidCccd',
    'rejectReason',
    'cccdNumber',
    'fullName',
    'dateOfBirth',
    'gender',
    'nationality',
    'placeOfOrigin',
    'placeOfResidence',
    'issueDate',
    'expiryDate'
  ]
};

const CCCD_PROMPT = [
  'Bạn là hệ thống trích xuất thông tin Căn cước công dân (CCCD) / Thẻ căn cước Việt Nam.',
  'Hãy kiểm tra ảnh được cung cấp:',
  '- Nếu ảnh KHÔNG phải thẻ CCCD/CMND Việt Nam hoặc quá mờ/lóa không thể đọc được số và họ tên: đặt isValidCccd = false và giải thích ngắn gọn ở rejectReason bằng tiếng Việt.',
  '- Nếu ảnh hợp lệ: đặt isValidCccd = true, rejectReason = "" và trích xuất chính xác các trường thông tin có dấu tiếng Việt.',
  '- Không tự bịa thông tin; trường nào không có trên mặt thẻ được chụp thì trả về chuỗi rỗng "".'
].join('\n');

const isModelNotFoundError = (error) => {
  const status = error?.status || error?.code;
  const msg = String(error?.message || '').toLowerCase();
  return status === 404 || msg.includes('not found') || msg.includes('is not supported');
};

const isRateLimitError = (error) => {
  const status = error?.status || error?.code;
  const msg = String(error?.message || '').toLowerCase();
  return status === 429 || msg.includes('quota') || msg.includes('rate limit') || msg.includes('resource_exhausted');
};

const normalizeCccdImage = async (buffer) => {
  try {
    return await sharp(buffer, { limitInputPixels: 25000000, failOn: 'warning' })
      .rotate()
      .resize(1280, 1280, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch {
    throw new AppError(400, 'Tệp ảnh CCCD bị hỏng hoặc không đúng định dạng ảnh hợp lệ!');
  }
};

/**
 * Trích xuất thông tin CCCD từ buffer ảnh bằng Google Gemini API.
 * Không lưu ảnh hoặc dữ liệu xuống database.
 */
module.exports.scanCccdWithGemini = async (imageBuffer) => {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new AppError(
      503,
      'Chưa cấu hình GEMINI_API_KEY trong file .env của server. Vui lòng thêm API key từ Google AI Studio (https://aistudio.google.com/apikey).'
    );
  }

  const normalizedBuffer = await normalizeCccdImage(imageBuffer);
  const base64Image = normalizedBuffer.toString('base64');

  const preferredModel = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
  const candidateModels = [
    preferredModel,
    ...FALLBACK_MODELS.filter((m) => m !== preferredModel)
  ];

  const ai = new GoogleGenAI({ apiKey });
  let lastError = null;

  for (const modelName of candidateModels) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: [
          {
            role: 'user',
            parts: [
              { text: CCCD_PROMPT },
              {
                inlineData: {
                  mimeType: 'image/jpeg',
                  data: base64Image
                }
              }
            ]
          }
        ],
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: CCCD_RESPONSE_SCHEMA
        }
      });

      const rawText = response?.text;
      if (!rawText) {
        throw new AppError(502, 'Gemini AI không trả về dữ liệu. Vui lòng thử lại!');
      }

      const parsed = JSON.parse(rawText);
      return {
        modelUsed: modelName,
        data: {
          isValidCccd: Boolean(parsed.isValidCccd),
          rejectReason: String(parsed.rejectReason || '').trim(),
          cccdNumber: String(parsed.cccdNumber || '').replace(/\s+/g, '').trim(),
          fullName: String(parsed.fullName || '').trim(),
          dateOfBirth: String(parsed.dateOfBirth || '').trim(),
          gender: String(parsed.gender || '').trim(),
          nationality: String(parsed.nationality || '').trim(),
          placeOfOrigin: String(parsed.placeOfOrigin || '').trim(),
          placeOfResidence: String(parsed.placeOfResidence || '').trim(),
          issueDate: String(parsed.issueDate || '').trim(),
          expiryDate: String(parsed.expiryDate || '').trim()
        }
      };
    } catch (error) {
      lastError = error;
      if (isModelNotFoundError(error)) {
        continue;
      }
      if (isRateLimitError(error)) {
        throw new AppError(
          429,
          'Gemini API đang vượt giới hạn lượt gọi (Free Tier). Vui lòng đợi vài chục giây rồi thử lại!'
        );
      }
      if (error instanceof AppError) {
        throw error;
      }
      const status = error?.status || error?.code;
      if (status === 400 || status === 401 || status === 403) {
        throw new AppError(
          502,
          'GEMINI_API_KEY không hợp lệ hoặc không có quyền truy cập Gemini API. Vui lòng kiểm tra lại key trong file .env!'
        );
      }
      throw new AppError(502, 'Không thể kết nối tới Gemini AI để quét CCCD. Vui lòng thử lại sau!');
    }
  }

  throw new AppError(
    502,
    `Không tìm thấy model Gemini khả dụng (${candidateModels.join(', ')}). Chi tiết: ${lastError?.message || 'Unknown error'}`
  );
};
