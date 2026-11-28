const crypto = require('crypto');
const User = require('../../models/user.model');
const Room = require('../../models/room.model');
const LandlordVerification = require('../../models/landlord-verification.model');
const PropertyProof = require('../../models/property-proof.model');
const {
  USER_STATUS,
  VERIFICATION_DECISIONS,
  PROPERTY_PROOF_STATUS
} = require('../../configs/system.config');
const { AppError } = require('../../helpers/error.helper');
const {
  encryptSensitive,
  hashIdentifier,
  maskIdNumber,
  maskAccountNumber
} = require('../../helpers/crypto.helper');
const {
  sendVerificationOtpEmail,
  sendLandlordDecisionEmail
} = require('../../helpers/mail.helper');
const {
  sendPrivateFileResponse,
  deletePrivateFile
} = require('../../middlewares/private-upload.middleware');
const {
  evaluateLandlordVerification,
  getLandlordRoomQuota
} = require('../../services/verification/landlord-scoring.service');
const {
  analyzePropertyProof,
  extractIdCardFieldsFromImages
} = require('../../services/verification/ekyc.service');

const VALID_DOC_SLOTS = {
  front: 'frontFile',
  back: 'backFile',
  selfie: 'selfieFile',
  business_license: 'businessLicense'
};

const hashOtp = (otp) => crypto.createHash('sha256').update(String(otp)).digest('hex');

const getClientIp = (req) => {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || '';
};

const sanitizeVerificationForLandlord = (doc) => {
  if (!doc) return null;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    _id: plain._id,
    userId: plain.userId,
    ownerType: plain.ownerType,
    level: plain.level || 0,
    phone: {
      number: plain.phone?.number || '',
      verifiedAt: plain.phone?.verifiedAt || null
    },
    emailVerifiedAt: plain.emailVerifiedAt || null,
    idCard: {
      numberMasked: plain.idCard?.numberMasked || '',
      hasNumber: Boolean(plain.idCard?.numberEnc),
      fullName: plain.idCard?.fullName || '',
      dob: plain.idCard?.dob || null,
      address: plain.idCard?.address || '',
      issueDate: plain.idCard?.issueDate || null,
      expiryDate: plain.idCard?.expiryDate || null,
      frontFile: plain.idCard?.frontFile?.key
        ? {
            key: plain.idCard.frontFile.key,
            width: plain.idCard.frontFile.width,
            height: plain.idCard.frontFile.height,
            sharpness: plain.idCard.frontFile.sharpness,
            uploadedAt: plain.idCard.frontFile.uploadedAt
          }
        : null,
      backFile: plain.idCard?.backFile?.key
        ? {
            key: plain.idCard.backFile.key,
            width: plain.idCard.backFile.width,
            height: plain.idCard.backFile.height,
            sharpness: plain.idCard.backFile.sharpness,
            uploadedAt: plain.idCard.backFile.uploadedAt
          }
        : null,
      selfieFile: plain.idCard?.selfieFile?.key
        ? {
            key: plain.idCard.selfieFile.key,
            width: plain.idCard.selfieFile.width,
            height: plain.idCard.selfieFile.height,
            sharpness: plain.idCard.selfieFile.sharpness,
            uploadedAt: plain.idCard.selfieFile.uploadedAt
          }
        : null
    },
    bankAccount: {
      bankName: plain.bankAccount?.bankName || '',
      accountNumberMasked: plain.bankAccount?.accountNumberMasked || '',
      accountHolderName: plain.bankAccount?.accountHolderName || ''
    },
    businessLicense: {
      taxCode: plain.businessLicense?.taxCode || '',
      companyName: plain.businessLicense?.companyName || '',
      representativeName: plain.businessLicense?.representativeName || '',
      docFile: plain.businessLicense?.docFile?.key
        ? {
            key: plain.businessLicense.docFile.key,
            width: plain.businessLicense.docFile.width,
            height: plain.businessLicense.docFile.height,
            uploadedAt: plain.businessLicense.docFile.uploadedAt
          }
        : null
    },
    ekyc: plain.ekyc || {},
    hardChecks: plain.hardChecks || [],
    fraudSignals: plain.fraudSignals || [],
    riskScore: plain.riskScore || 0,
    riskReasons: plain.riskReasons || [],
    decision: plain.decision || VERIFICATION_DECISIONS.UNSUBMITTED,
    autoApprovedAt: plain.autoApprovedAt || null,
    probationEndsAt: plain.probationEndsAt || null,
    submittedAt: plain.submittedAt || null,
    reviewedAt: plain.reviewedAt || null,
    rejectReason: plain.rejectReason || '',
    consentAt: plain.consentAt || null
  };
};

const getOrCreateVerification = async (user) => {
  let verification = await LandlordVerification.findOne({ userId: user._id });
  if (!verification) {
    verification = await LandlordVerification.create({
      userId: user._id,
      phone: {
        number: user.phone || '',
        numberHash: user.phone ? hashIdentifier(user.phone) : '',
        verifiedAt: user.phoneVerifiedAt || null
      },
      emailVerifiedAt: user.authProvider === 'google' ? user.createdAt || new Date() : null,
      idCard: {
        fullName: user.fullName || ''
      }
    });
  }
  return verification;
};

// [GET] /landlord/verification
module.exports.getStatus = async (req, res) => {
  const user = await User.findById(req.user._id).select('-password').lean();
  if (!user) {
    throw new AppError(404, 'Không tìm thấy tài khoản Chủ trọ!');
  }

  const verification = await getOrCreateVerification(user);
  const [propertyProofs, currentRoomCount] = await Promise.all([
    PropertyProof.find({ landlordId: user._id }).sort({ createdAt: -1 }).lean(),
    Room.countDocuments({ landlordId: user._id })
  ]);

  const quota = getLandlordRoomQuota(user, verification);

  return res.json({
    code: 200,
    data: {
      landlordStatus: user.status,
      rejectReason: user.rejectReason || verification.rejectReason || '',
      verification: sanitizeVerificationForLandlord(verification),
      propertyProofs,
      quota: {
        ...quota,
        currentRooms: currentRoomCount
      }
    }
  });
};

// [POST] /landlord/verification/phone/send-otp
module.exports.sendPhoneOtp = async (req, res) => {
  const { phone } = req.body;
  const user = await User.findById(req.user._id);
  if (!user) throw new AppError(404, 'Không tìm thấy tài khoản!');

  const verification = await getOrCreateVerification(user);

  // Chống gửi OTP quá liên tục (30 giây trong môi trường thật)
  if (
    process.env.NODE_ENV !== 'test' &&
    verification.phone?.otpSentAt &&
    Date.now() - new Date(verification.phone.otpSentAt).getTime() < 30 * 1000
  ) {
    return res.status(429).json({
      code: 429,
      message: 'Vui lòng chờ 30 giây trước khi yêu cầu gửi lại mã OTP!'
    });
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const expiresInMinutes = 5;
  verification.phone = {
    ...(verification.phone?.toObject ? verification.phone.toObject() : verification.phone || {}),
    number: phone,
    numberHash: hashIdentifier(phone),
    verifiedAt: verification.phone?.number === phone ? verification.phone.verifiedAt : null,
    otpHash: hashOtp(otp),
    otpExpireAt: new Date(Date.now() + expiresInMinutes * 60 * 1000),
    otpAttempts: 0,
    otpSentAt: new Date()
  };
  await verification.save();

  const mailResult = await sendVerificationOtpEmail({
    to: user.email,
    fullName: user.fullName,
    phone,
    otp,
    expiresInMinutes
  });

  const payload = {
    code: 200,
    message: mailResult.delivered
      ? `Mã OTP xác thực SĐT ${phone} đã được gửi tới email ${user.email} (hiệu lực ${expiresInMinutes} phút).`
      : `Đã tạo mã OTP xác thực cho SĐT ${phone} (chế độ Dev Preview, hiệu lực ${expiresInMinutes} phút).`,
    phone,
    expiresIn: expiresInMinutes * 60,
    deliveryMode: mailResult.mode
  };

  if (mailResult.devOtp && process.env.NODE_ENV !== 'production') {
    payload.devOtp = mailResult.devOtp;
  }

  return res.json(payload);
};

// [POST] /landlord/verification/phone/verify-otp
module.exports.verifyPhoneOtp = async (req, res) => {
  const { phone, otp } = req.body;
  const user = await User.findById(req.user._id);
  if (!user) throw new AppError(404, 'Không tìm thấy tài khoản!');

  const verification = await getOrCreateVerification(user);
  if (
    !verification.phone?.otpHash ||
    !verification.phone?.otpExpireAt ||
    verification.phone.otpExpireAt <= new Date() ||
    verification.phone.number !== phone
  ) {
    return res.status(400).json({
      code: 400,
      message: 'Mã OTP đã hết hạn hoặc không khớp với số điện thoại yêu cầu. Vui lòng gửi lại mã mới!'
    });
  }

  if ((verification.phone.otpAttempts || 0) >= 5) {
    verification.phone.otpHash = '';
    verification.phone.otpExpireAt = null;
    await verification.save();
    return res.status(400).json({
      code: 400,
      message: 'Bạn đã nhập sai OTP quá 5 lần. Vui lòng yêu cầu gửi lại mã mới!'
    });
  }

  if (hashOtp(otp) !== verification.phone.otpHash) {
    verification.phone.otpAttempts = (verification.phone.otpAttempts || 0) + 1;
    await verification.save();
    const remaining = Math.max(0, 5 - verification.phone.otpAttempts);
    return res.status(400).json({
      code: 400,
      message: `Mã OTP không chính xác! (Còn ${remaining} lần thử)`
    });
  }

  const now = new Date();
  verification.phone.verifiedAt = now;
  verification.phone.otpHash = '';
  verification.phone.otpExpireAt = null;
  verification.phone.otpAttempts = 0;
  await verification.save();

  user.phone = phone;
  user.phoneVerifiedAt = now;
  await user.save();

  return res.json({
    code: 200,
    message: `Xác thực thành công số điện thoại ${phone}!`,
    phoneVerifiedAt: now
  });
};

// [POST] /landlord/verification/upload-doc
module.exports.uploadDoc = async (req, res) => {
  const docType = String(req.body?.docType || req.query?.docType || '').trim();
  if (!VALID_DOC_SLOTS[docType]) {
    await deletePrivateFile(req.privateFile);
    throw new AppError(400, 'Loại tài liệu không hợp lệ! Chỉ hỗ trợ: front, back, selfie, business_license.');
  }

  const verification = await getOrCreateVerification(req.user);
  let oldFile = null;

  if (docType === 'business_license') {
    oldFile = verification.businessLicense?.docFile;
    verification.businessLicense = {
      ...(verification.businessLicense?.toObject
        ? verification.businessLicense.toObject()
        : verification.businessLicense || {}),
      docFile: req.privateFile
    };
  } else {
    const fieldName = VALID_DOC_SLOTS[docType];
    oldFile = verification.idCard?.[fieldName];
    verification.idCard[fieldName] = req.privateFile;
  }

  await verification.save();
  if (oldFile?.key) {
    await deletePrivateFile(oldFile);
  }

  const sharpnessWarning =
    req.privateFile.sharpness < 20
      ? 'Ảnh hơi mờ, bạn có thể chụp lại rõ nét hơn để tăng tỷ lệ duyệt tự động.'
      : '';

  // Tự động đọc OCR CCCD để auto-fill form khi chủ trọ tải lên ảnh mặt trước hoặc mặt sau
  let ocrResult = null;
  if (docType === 'front' || docType === 'back') {
    ocrResult = await extractIdCardFieldsFromImages({
      frontFile: verification.idCard?.frontFile,
      backFile: verification.idCard?.backFile
    });
  }

  return res.json({
    code: 200,
    message:
      ocrResult?.status === 'EXTRACTED'
        ? `Tải ảnh thành công! ${ocrResult.message}`
        : 'Tải lên tài liệu vào kho lưu trữ bảo mật thành công!',
    warning: sharpnessWarning,
    file: {
      docType,
      key: req.privateFile.key,
      width: req.privateFile.width,
      height: req.privateFile.height,
      sharpness: req.privateFile.sharpness,
      uploadedAt: req.privateFile.uploadedAt
    },
    ocr: ocrResult
  });
};

// [POST] /landlord/verification/extract-id-card (Quét lại thông tin CCCD từ ảnh đã tải lên)
module.exports.extractIdCard = async (req, res) => {
  const verification = await getOrCreateVerification(req.user);
  const ocrResult = await extractIdCardFieldsFromImages({
    frontFile: verification.idCard?.frontFile,
    backFile: verification.idCard?.backFile
  });

  if (ocrResult.status === 'NO_IMAGE') {
    return res.status(400).json({
      code: 400,
      message: ocrResult.message,
      ocr: ocrResult
    });
  }

  return res.json({
    code: 200,
    message: ocrResult.message,
    ocr: ocrResult
  });
};

// [POST] /landlord/verification/submit
module.exports.submitVerification = async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) throw new AppError(404, 'Không tìm thấy tài khoản Chủ trọ!');

  const verification = await getOrCreateVerification(user);
  const {
    ownerType,
    fullName,
    idNumber,
    dob,
    address,
    issueDate,
    expiryDate,
    bankName,
    accountNumber,
    accountHolderName,
    taxCode,
    companyName,
    representativeName,
    consentAccepted,
    deviceFingerprint
  } = req.body;

  const clientIp = getClientIp(req);
  const now = new Date();

  verification.ownerType = ownerType;
  verification.idCard.numberEnc = encryptSensitive(idNumber);
  verification.idCard.numberHash = hashIdentifier(idNumber);
  verification.idCard.numberMasked = maskIdNumber(idNumber);
  verification.idCard.fullName = fullName;
  verification.idCard.dob = new Date(dob);
  verification.idCard.address = address;
  verification.idCard.issueDate = issueDate ? new Date(issueDate) : null;
  verification.idCard.expiryDate = new Date(expiryDate);

  if (bankName || accountNumber || accountHolderName) {
    verification.bankAccount = {
      bankName: bankName || '',
      accountNumberEnc: accountNumber ? encryptSensitive(accountNumber) : '',
      accountNumberMasked: accountNumber ? maskAccountNumber(accountNumber) : '',
      accountHolderName: accountHolderName || ''
    };
  }

  if (taxCode || companyName || representativeName) {
    verification.businessLicense = {
      ...(verification.businessLicense?.toObject
        ? verification.businessLicense.toObject()
        : verification.businessLicense || {}),
      taxCode: taxCode || '',
      companyName: companyName || '',
      representativeName: representativeName || ''
    };
  }

  verification.consentAt = now;
  verification.consentIp = clientIp;
  verification.submittedIp = clientIp;
  if (deviceFingerprint) {
    verification.deviceFingerprint = deviceFingerprint;
  }

  const approvedPropertyProofCount = await PropertyProof.countDocuments({
    landlordId: user._id,
    status: PROPERTY_PROOF_STATUS.APPROVED
  });

  // Chạy bộ đánh giá Hard Check -> eKYC -> Fraud -> Risk Score -> Decision
  const evaluation = await evaluateLandlordVerification({
    user,
    verification,
    rawIdNumber: idNumber,
    consentAccepted,
    approvedPropertyProofCount
  });

  verification.hardChecks = evaluation.hardChecks;

  if (!evaluation.hardChecksPassed) {
    await verification.save();
    return res.status(400).json({
      code: 400,
      message:
        evaluation.failedChecks[0]?.message ||
        'Hồ sơ chưa đáp ứng các điều kiện tối thiểu, vui lòng kiểm tra lại!',
      hardChecks: evaluation.hardChecks,
      failedChecks: evaluation.failedChecks
    });
  }

  verification.ekyc = evaluation.ekyc;
  verification.fraudSignals = evaluation.fraudSignals;
  verification.riskScore = evaluation.riskScore;
  verification.riskReasons = evaluation.riskReasons;
  verification.decision = evaluation.decision;
  verification.submittedAt = now;
  verification.rejectReason = '';

  user.ownerType = ownerType;

  if (evaluation.decision === VERIFICATION_DECISIONS.AUTO_APPROVED) {
    const newLevel = Math.max(verification.level || 0, approvedPropertyProofCount > 0 ? 2 : 1);
    verification.level = newLevel;
    verification.autoApprovedAt = now;
    verification.probationEndsAt = evaluation.probationEndsAt;
    verification.reviewedAt = now;

    user.status = USER_STATUS.APPROVED;
    user.verificationLevel = Math.max(user.verificationLevel || 0, newLevel);
    user.rejectReason = '';
  } else {
    // Chuyển vào hàng chờ Admin (MANUAL_REVIEW hoặc HIGH_RISK); không tự ý từ chối!
    if (user.status !== USER_STATUS.APPROVED) {
      user.status = USER_STATUS.PENDING;
      user.rejectReason = '';
    }
  }

  await Promise.all([verification.save(), user.save()]);

  if (evaluation.decision === VERIFICATION_DECISIONS.AUTO_APPROVED) {
    sendLandlordDecisionEmail({
      to: user.email,
      fullName: user.fullName,
      decision: VERIFICATION_DECISIONS.AUTO_APPROVED,
      level: verification.level
    }).catch(() => {});
  }

  const quota = getLandlordRoomQuota(user, verification);
  let message = 'Hồ sơ đã được nộp và chuyển sang hàng chờ Admin thẩm định.';
  if (evaluation.decision === VERIFICATION_DECISIONS.AUTO_APPROVED) {
    message = `Chúc mừng! Hồ sơ định danh của bạn đạt chuẩn rủi ro thấp (${evaluation.riskScore}/100) và đã được TỰ ĐỘNG PHÊ DUYỆT cấp L${verification.level}. Bạn có thể đăng phòng ngay!`;
  } else if (evaluation.decision === VERIFICATION_DECISIONS.HIGH_RISK) {
    message =
      'Hồ sơ đã được tiếp nhận và chuyển vào hàng chờ ưu tiên thẩm định trực tiếp bởi Quản trị viên.';
  }

  return res.json({
    code: 200,
    message,
    data: {
      landlordStatus: user.status,
      decision: verification.decision,
      riskScore: verification.riskScore,
      level: verification.level,
      verification: sanitizeVerificationForLandlord(verification),
      quota
    }
  });
};

// [POST] /landlord/verification/property-proofs (Nộp giấy tờ quyền cho thuê L2)
module.exports.createPropertyProof = async (req, res) => {
  const user = await User.findById(req.user._id).lean();
  if (!user) throw new AppError(404, 'Không tìm thấy tài khoản Chủ trọ!');

  const verification = await getOrCreateVerification(user);
  const { province, district, ward, address, docType, declaredOwnerName } = req.body;

  const proof = new PropertyProof({
    landlordId: user._id,
    verificationId: verification._id,
    province,
    district: district || '',
    ward: ward || '',
    address,
    docType,
    declaredOwnerName,
    docFiles: req.privateFiles || [],
    status: PROPERTY_PROOF_STATUS.PENDING
  });

  // Phân tích AI / đối chiếu tên CCCD và địa chỉ để hỗ trợ Admin
  const analysis = await analyzePropertyProof({
    proof,
    landlordIdCardName: verification.idCard?.fullName || user.fullName
  });

  proof.ocr = analysis.ocr;
  proof.nameMatch = analysis.nameMatch;
  proof.nameMatchScore = analysis.nameMatchScore;
  proof.addressMatch = analysis.addressMatch;
  proof.aiNote = analysis.aiNote;

  await proof.save();

  return res.json({
    code: 200,
    message:
      'Đã nộp giấy tờ chứng minh quyền cho thuê! Quản trị viên sẽ đối chiếu và nâng cấp tài khoản lên L2.',
    data: { proof }
  });
};

// [GET] /landlord/verification/files/:fileKey (Xem ảnh private của chính chủ trọ)
module.exports.getPrivateFile = async (req, res) => {
  const fileKey = decodeURIComponent(String(req.params.fileKey || '').trim());
  const verification = await LandlordVerification.findOne({ userId: req.user._id }).lean();

  const candidateFiles = [];
  if (verification) {
    if (verification.idCard?.frontFile?.key) candidateFiles.push(verification.idCard.frontFile);
    if (verification.idCard?.backFile?.key) candidateFiles.push(verification.idCard.backFile);
    if (verification.idCard?.selfieFile?.key) candidateFiles.push(verification.idCard.selfieFile);
    if (verification.businessLicense?.docFile?.key) {
      candidateFiles.push(verification.businessLicense.docFile);
    }
  }

  const proofs = await PropertyProof.find({ landlordId: req.user._id }).select('docFiles').lean();
  for (const proof of proofs) {
    for (const docFile of proof.docFiles || []) {
      candidateFiles.push(docFile);
    }
  }

  const matched = candidateFiles.find((f) => f.key === fileKey);
  if (!matched) {
    throw new AppError(404, 'Không tìm thấy tệp giấy tờ hoặc bạn không có quyền truy cập!');
  }

  return sendPrivateFileResponse(res, matched);
};

module.exports.sanitizeVerificationForLandlord = sanitizeVerificationForLandlord;
