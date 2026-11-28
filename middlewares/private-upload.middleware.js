const multer = require('multer');
const path = require('path');
const fs = require('fs/promises');
const { randomUUID } = require('crypto');
const { getImageExtension } = require('../helpers/security.helper');
const { AppError } = require('../helpers/error.helper');
const cloudinaryHelper = require('../helpers/cloudinary.helper');
const { analyzeImageBuffer } = require('../services/verification/image-quality.service');

const PRIVATE_KYC_DIR = path.join(__dirname, '../private_uploads/kyc');
const MAX_KYC_FILE_BYTES = 10 * 1024 * 1024;
const SAFE_KEY_REGEX = /^kyc-[a-f0-9]{24}-[a-z0-9_-]+\.webp$/i;

const isCloudinaryPrivateActive = () => {
  return (
    cloudinaryHelper.isCloudinaryConfigured() &&
    process.env.STORAGE_DRIVER !== 'local' &&
    process.env.NODE_ENV !== 'test'
  );
};

const createPrivateUploader = (fieldConfig) => {
  const uploader = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_KYC_FILE_BYTES, files: 5 },
    fileFilter: (req, file, cb) => {
      if (getImageExtension(file)) return cb(null, true);
      cb(new AppError(400, 'Chỉ chấp nhận tệp ảnh jpg, jpeg, png, webp!'));
    }
  });

  if (fieldConfig.mode === 'single') {
    return uploader.single(fieldConfig.name);
  }
  return uploader.array(fieldConfig.name, fieldConfig.maxCount || 4);
};

const runMulter = (middleware, req, res) =>
  new Promise((resolve, reject) => {
    middleware(req, res, (err) => (err ? reject(err) : resolve()));
  });

const storePrivateImage = async ({ userId, docTag, file }) => {
  let analyzed;
  try {
    analyzed = await analyzeImageBuffer(file.buffer);
  } catch {
    throw new AppError(400, 'Tệp ảnh giấy tờ bị hỏng hoặc không đúng định dạng hỗ trợ!');
  }

  const safeTag = String(docTag || 'doc').replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'doc';
  const baseKey = `kyc-${userId}-${safeTag}-${randomUUID()}`;

  if (isCloudinaryPrivateActive()) {
    const uploadResult = await cloudinaryHelper.uploadBuffer(analyzed.buffer, {
      folder: 'tronest/private/kyc',
      public_id: baseKey,
      type: 'authenticated'
    });
    return {
      key: uploadResult.public_id,
      provider: 'cloudinary-auth',
      originalName: file.originalname || '',
      mimeType: 'image/webp',
      size: uploadResult.bytes || analyzed.size,
      width: analyzed.width,
      height: analyzed.height,
      sharpness: analyzed.sharpness,
      uploadedAt: new Date()
    };
  }

  await fs.mkdir(PRIVATE_KYC_DIR, { recursive: true });
  const filename = `${baseKey}.webp`;
  const fullPath = path.join(PRIVATE_KYC_DIR, filename);
  await fs.writeFile(fullPath, analyzed.buffer, { flag: 'wx' });

  return {
    key: filename,
    provider: 'local-private',
    originalName: file.originalname || '',
    mimeType: 'image/webp',
    size: analyzed.size,
    width: analyzed.width,
    height: analyzed.height,
    sharpness: analyzed.sharpness,
    uploadedAt: new Date()
  };
};

const uploadKycDocument = (req, res, next) => {
  const middleware = createPrivateUploader({ mode: 'single', name: 'document' });
  runMulter(middleware, req, res)
    .then(async () => {
      if (!req.file) {
        throw new AppError(400, 'Vui lòng chọn tệp ảnh giấy tờ để tải lên!');
      }
      const docType = req.body?.docType || req.query?.docType || 'doc';
      const stored = await storePrivateImage({
        userId: String(req.user._id),
        docTag: docType,
        file: req.file
      });
      req.privateFile = stored;
      next();
    })
    .catch((err) => {
      if (err instanceof multer.MulterError) {
        return next(
          new AppError(
            400,
            err.code === 'LIMIT_FILE_SIZE'
              ? 'Dung lượng ảnh giấy tờ không được vượt quá 10 MB!'
              : 'Lỗi tải tệp ảnh giấy tờ!'
          )
        );
      }
      next(err);
    });
};

const uploadPropertyProofDocs = (req, res, next) => {
  const middleware = createPrivateUploader({ mode: 'array', name: 'documents', maxCount: 4 });
  runMulter(middleware, req, res)
    .then(async () => {
      if (!req.files || req.files.length === 0) {
        throw new AppError(400, 'Vui lòng tải lên ít nhất 1 ảnh giấy tờ chứng minh quyền cho thuê!');
      }
      const storedFiles = [];
      for (const file of req.files) {
        const stored = await storePrivateImage({
          userId: String(req.user._id),
          docTag: 'property',
          file
        });
        storedFiles.push(stored);
      }
      req.privateFiles = storedFiles;
      next();
    })
    .catch((err) => {
      if (err instanceof multer.MulterError) {
        return next(
          new AppError(
            400,
            err.code === 'LIMIT_FILE_SIZE'
              ? 'Mỗi ảnh giấy tờ không được vượt quá 10 MB!'
              : 'Chỉ được tải tối đa 4 ảnh giấy tờ cho mỗi địa chỉ!'
          )
        );
      }
      next(err);
    });
};

const resolvePrivateLocalPath = (key) => {
  if (!key || !SAFE_KEY_REGEX.test(key)) return null;
  const fullPath = path.resolve(PRIVATE_KYC_DIR, key);
  if (!fullPath.startsWith(path.resolve(PRIVATE_KYC_DIR) + path.sep)) return null;
  return fullPath;
};

/**
 * Đọc Buffer của file private (dùng cho Gemini Vision OCR hoặc stream qua API bảo mật).
 */
const readPrivateFileBuffer = async (fileMeta) => {
  if (!fileMeta || !fileMeta.key) return null;

  if (fileMeta.provider === 'cloudinary-auth') {
    const signedUrl = cloudinaryHelper.cloudinary.url(fileMeta.key, {
      type: 'authenticated',
      sign_url: true,
      secure: true,
      expires_at: Math.floor(Date.now() / 1000) + 300
    });
    const response = await fetch(signedUrl);
    if (!response.ok) return null;
    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  const localPath = resolvePrivateLocalPath(fileMeta.key);
  if (!localPath) return null;
  try {
    return await fs.readFile(localPath);
  } catch {
    return null;
  }
};

/**
 * Phục vụ ảnh private an toàn:
 * - Không cache public (`Cache-Control: private, no-store`)
 * - Nếu Cloudinary authenticated -> redirect sang signed URL ngắn hạn 5 phút
 * - Nếu local-private -> trả trực tiếp buffer ảnh
 */
const sendPrivateFileResponse = async (res, fileMeta) => {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (fileMeta.provider === 'cloudinary-auth') {
    const signedUrl = cloudinaryHelper.cloudinary.url(fileMeta.key, {
      type: 'authenticated',
      sign_url: true,
      secure: true,
      expires_at: Math.floor(Date.now() / 1000) + 300
    });
    return res.redirect(signedUrl);
  }

  const buffer = await readPrivateFileBuffer(fileMeta);
  if (!buffer) {
    throw new AppError(404, 'Không tìm thấy tệp giấy tờ trên hệ thống lưu trữ bảo mật!');
  }

  res.setHeader('Content-Type', fileMeta.mimeType || 'image/webp');
  return res.send(buffer);
};

const deletePrivateFile = async (fileMeta) => {
  if (!fileMeta || !fileMeta.key) return;
  if (fileMeta.provider === 'cloudinary-auth') {
    await cloudinaryHelper.cloudinary.uploader
      .destroy(fileMeta.key, { type: 'authenticated', invalidate: true })
      .catch(() => {});
    return;
  }
  const localPath = resolvePrivateLocalPath(fileMeta.key);
  if (localPath) {
    await fs.unlink(localPath).catch(() => {});
  }
};

module.exports = {
  PRIVATE_KYC_DIR,
  uploadKycDocument,
  uploadPropertyProofDocs,
  readPrivateFileBuffer,
  sendPrivateFileResponse,
  deletePrivateFile,
  resolvePrivateLocalPath
};
