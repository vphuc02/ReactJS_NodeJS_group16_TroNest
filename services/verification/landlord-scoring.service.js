const User = require('../../models/user.model');
const LandlordVerification = require('../../models/landlord-verification.model');
const {
  LANDLORD_OWNER_TYPES,
  VERIFICATION_DECISIONS,
  VERIFICATION_QUOTAS,
  AUTO_APPROVED_PROBATION_DAYS,
  AUTO_APPROVED_PROBATION_MAX_ROOMS
} = require('../../configs/system.config');
const {
  calculateNameSimilarity,
  validateVietnameseIdNumber
} = require('../../helpers/crypto.helper');
const { runLandlordEkyc } = require('./ekyc.service');

const VN_PHONE_REGEX = /^0(3|5|7|8|9)\d{8}$/;

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'tempmail.com',
  'temp-mail.org',
  'mailinator.com',
  '10minutemail.com',
  'guerrillamail.com',
  'yopmail.com',
  'sharklasers.com',
  'trashmail.com',
  'getnada.com',
  'dispostable.com',
  'mohmal.com'
]);

const calculateAge = (dob, now = new Date()) => {
  if (!(dob instanceof Date) || Number.isNaN(dob.getTime())) return 0;
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age;
};

/**
 * Bước 1: Kiểm tra luật cứng (không cần AI).
 * Nếu fail -> trả lỗi rõ từng mục để chủ trọ bổ sung ngay.
 */
const runHardChecks = ({ verification, rawIdNumber, consentAccepted }) => {
  const checks = [];
  const now = new Date();

  const phoneNumber = String(verification.phone?.number || '').replace(/\s+/g, '');
  const phoneValid = VN_PHONE_REGEX.test(phoneNumber);
  checks.push({
    code: 'PHONE_FORMAT',
    passed: phoneValid,
    severity: phoneValid ? 'info' : 'high',
    score: 0,
    message: phoneValid
      ? 'Số điện thoại di động Việt Nam hợp lệ.'
      : 'Số điện thoại không đúng định dạng di động Việt Nam (10 số bắt đầu bằng 03/05/07/08/09).'
  });

  const phoneVerified = Boolean(verification.phone?.verifiedAt);
  checks.push({
    code: 'PHONE_OTP_VERIFIED',
    passed: phoneVerified,
    severity: phoneVerified ? 'info' : 'high',
    score: 0,
    message: phoneVerified
      ? 'Số điện thoại đã được xác thực qua mã OTP.'
      : 'Bạn cần xác thực số điện thoại bằng mã OTP trước khi nộp hồ sơ.'
  });

  const hasAllDocs = Boolean(
    verification.idCard?.frontFile?.key &&
      verification.idCard?.backFile?.key &&
      verification.idCard?.selfieFile?.key
  );
  checks.push({
    code: 'REQUIRED_DOCUMENTS',
    passed: hasAllDocs,
    severity: hasAllDocs ? 'info' : 'high',
    score: 0,
    message: hasAllDocs
      ? 'Đã tải lên đủ 3 ảnh: CCCD mặt trước, mặt sau và ảnh chân dung selfie.'
      : 'Vui lòng tải lên đầy đủ ảnh CCCD mặt trước, CCCD mặt sau và ảnh chân dung selfie.'
  });

  const files = [
    { label: 'CCCD mặt trước', file: verification.idCard?.frontFile },
    { label: 'CCCD mặt sau', file: verification.idCard?.backFile },
    { label: 'Ảnh selfie', file: verification.idCard?.selfieFile }
  ];
  const lowQualityFiles = files.filter(
    ({ file }) => file?.key && ((file.width || 0) < 200 || (file.height || 0) < 150 || (file.sharpness || 0) < 5)
  );
  const imageQualityPassed = hasAllDocs && lowQualityFiles.length === 0;
  checks.push({
    code: 'IMAGE_MIN_QUALITY',
    passed: imageQualityPassed,
    severity: imageQualityPassed ? 'info' : 'high',
    score: 0,
    message: imageQualityPassed
      ? 'Ảnh giấy tờ đạt độ phân giải và độ rõ nét tối thiểu.'
      : `Ảnh quá mờ hoặc kích thước quá nhỏ (${lowQualityFiles.map((x) => x.label).join(', ')}). Vui lòng chụp lại rõ nét.`
  });

  const dob = verification.idCard?.dob ? new Date(verification.idCard.dob) : null;
  const age = calculateAge(dob, now);
  const ageValid = age >= 18 && age <= 110;
  checks.push({
    code: 'MIN_AGE_18',
    passed: ageValid,
    severity: ageValid ? 'info' : 'high',
    score: 0,
    message: ageValid
      ? `Chủ trọ đủ tuổi pháp lý (${age} tuổi).`
      : 'Chủ trọ phải từ đủ 18 tuổi trở lên theo ngày sinh trên CCCD.'
  });

  const idCheck = validateVietnameseIdNumber(rawIdNumber, dob);
  checks.push({
    code: 'ID_NUMBER_VALID',
    passed: idCheck.valid,
    severity: idCheck.valid ? 'info' : 'high',
    score: 0,
    message: idCheck.valid
      ? 'Số CCCD 12 chữ số hợp lệ theo cấu trúc mã tỉnh và năm sinh Việt Nam.'
      : idCheck.reason
  });

  const expiryDate = verification.idCard?.expiryDate ? new Date(verification.idCard.expiryDate) : null;
  const notExpired = Boolean(expiryDate && !Number.isNaN(expiryDate.getTime()) && expiryDate > now);
  checks.push({
    code: 'ID_NOT_EXPIRED',
    passed: notExpired,
    severity: notExpired ? 'info' : 'high',
    score: 0,
    message: notExpired
      ? 'CCCD còn thời hạn sử dụng.'
      : 'CCCD đã hết hạn hoặc thiếu ngày hết hạn hợp lệ.'
  });

  const hasConsent = Boolean(consentAccepted || verification.consentAt);
  checks.push({
    code: 'PRIVACY_CONSENT',
    passed: hasConsent,
    severity: hasConsent ? 'info' : 'high',
    score: 0,
    message: hasConsent
      ? 'Đã đồng ý cam kết tính trung thực và xử lý dữ liệu cá nhân theo Nghị định 13/2023/NĐ-CP.'
      : 'Bạn cần đồng ý điều khoản cam kết và chính sách bảo vệ dữ liệu cá nhân.'
  });

  const failedChecks = checks.filter((c) => !c.passed);
  return {
    passed: failedChecks.length === 0,
    checks,
    failedChecks
  };
};

/**
 * Bước 3: Kiểm tra dấu hiệu gian lận & trùng lặp trên DB.
 */
const runFraudChecks = async ({ user, verification }) => {
  const signals = [];

  // 1. Trùng số CCCD với tài khoản khác
  if (verification.idCard?.numberHash) {
    const duplicateIdDocs = await LandlordVerification.find({
      userId: { $ne: user._id },
      'idCard.numberHash': verification.idCard.numberHash
    })
      .populate('userId', 'isBlocked status email')
      .lean();

    if (duplicateIdDocs.length > 0) {
      const hasBlockedOrRejected = duplicateIdDocs.some(
        (doc) => doc.userId?.isBlocked || doc.userId?.status === 'REJECTED' || doc.decision === 'REJECTED'
      );
      if (hasBlockedOrRejected) {
        signals.push({
          code: 'DUPLICATE_ID_BLACKLISTED',
          passed: false,
          severity: 'high',
          score: 65,
          message: 'Số CCCD trùng khớp với tài khoản đã bị khóa hoặc từng bị từ chối trước đó.'
        });
      } else {
        signals.push({
          code: 'DUPLICATE_ID_OTHER_ACCOUNT',
          passed: false,
          severity: 'high',
          score: 50,
          message: 'Số CCCD đã được sử dụng để đăng ký ở một tài khoản Chủ trọ khác.'
        });
      }
    }
  }

  // 2. Trùng số điện thoại với tài khoản bị khóa hoặc chủ trọ khác
  if (verification.phone?.number) {
    const samePhoneUsers = await User.find({
      _id: { $ne: user._id },
      phone: verification.phone.number
    })
      .select('isBlocked status role')
      .lean();

    const blockedPhone = samePhoneUsers.some((u) => u.isBlocked || u.status === 'INACTIVE');
    if (blockedPhone) {
      signals.push({
        code: 'PHONE_MATCH_BLOCKED_ACCOUNT',
        passed: false,
        severity: 'high',
        score: 60,
        message: 'Số điện thoại trùng với tài khoản đã bị khóa trong hệ thống.'
      });
    } else if (samePhoneUsers.length > 0) {
      signals.push({
        code: 'PHONE_SHARED_ACCOUNT',
        passed: false,
        severity: 'medium',
        score: 25,
        message: 'Số điện thoại đang được sử dụng bởi tài khoản khác.'
      });
    }
  }

  // 3. Trùng deviceFingerprint với tài khoản bị khóa
  if (verification.deviceFingerprint) {
    const sameDeviceDocs = await LandlordVerification.find({
      userId: { $ne: user._id },
      deviceFingerprint: verification.deviceFingerprint
    })
      .populate('userId', 'isBlocked status')
      .lean();

    if (sameDeviceDocs.some((doc) => doc.userId?.isBlocked || doc.decision === 'HIGH_RISK')) {
      signals.push({
        code: 'DEVICE_MATCH_BLOCKED',
        passed: false,
        severity: 'high',
        score: 45,
        message: 'Thiết bị nộp hồ sơ trùng khớp với tài khoản rủi ro cao hoặc đã bị khóa.'
      });
    }
  }

  // 4. Kiểm tra email dùng một lần (disposable email)
  const emailDomain = String(user.email || '').split('@')[1]?.toLowerCase() || '';
  if (DISPOSABLE_EMAIL_DOMAINS.has(emailDomain)) {
    signals.push({
      code: 'DISPOSABLE_EMAIL',
      passed: false,
      severity: 'medium',
      score: 15,
      message: `Sử dụng tên miền email dùng một lần (${emailDomain}).`
    });
  }

  // 5. Đối chiếu tên chủ tài khoản ngân hàng với tên CCCD (nếu có khai báo)
  if (verification.bankAccount?.accountHolderName) {
    const bankMatch = calculateNameSimilarity(
      verification.bankAccount.accountHolderName,
      verification.idCard?.fullName || user.fullName
    );
    if (bankMatch < 75) {
      signals.push({
        code: 'BANK_NAME_MISMATCH',
        passed: false,
        severity: 'medium',
        score: 25,
        message: `Tên chủ tài khoản ngân hàng không khớp tên trên CCCD (độ khớp ${bankMatch}%).`
      });
    }
  }

  // 6. Chủ thể là Môi giới (AGENT) không thuộc công ty -> cộng nhẹ rủi ro để Admin kiểm tra kỹ hơn
  if (verification.ownerType === LANDLORD_OWNER_TYPES.AGENT) {
    signals.push({
      code: 'AGENT_REQUIRES_REVIEW',
      passed: false,
      severity: 'low',
      score: 15,
      message: 'Tài khoản khai báo vai trò Môi giới — khuyến nghị Admin kiểm tra giấy ủy quyền.'
    });
  }

  return signals;
};

/**
 * Đánh giá toàn bộ hồ sơ xác minh Chủ trọ (Hard Check -> eKYC -> Fraud -> Risk Score -> Decision).
 * Nguyên tắc: máy CHỈ tự duyệt khi rủi ro thấp (<20), KHÔNG bao giờ tự từ chối hồ sơ đã qua luật cứng.
 */
const evaluateLandlordVerification = async ({
  user,
  verification,
  rawIdNumber,
  consentAccepted,
  approvedPropertyProofCount = 0
}) => {
  // Bước 1: Hard checks
  const hardResult = runHardChecks({ verification, rawIdNumber, consentAccepted });
  if (!hardResult.passed) {
    return {
      hardChecksPassed: false,
      hardChecks: hardResult.checks,
      failedChecks: hardResult.failedChecks
    };
  }

  // Bước 2: eKYC
  const ekyc = await runLandlordEkyc({
    declared: {
      fullName: verification.idCard.fullName,
      idNumber: rawIdNumber,
      dob: verification.idCard.dob ? new Date(verification.idCard.dob) : null,
      expiryDate: verification.idCard.expiryDate ? new Date(verification.idCard.expiryDate) : null
    },
    user,
    files: {
      frontFile: verification.idCard.frontFile,
      backFile: verification.idCard.backFile,
      selfieFile: verification.idCard.selfieFile
    }
  });

  // Bước 3: Fraud checks
  const fraudSignals = await runFraudChecks({ user, verification });

  // Bước 4: Tính Risk Score (0-100)
  let score = 0;
  const riskReasons = [];

  for (const sig of fraudSignals) {
    score += sig.score;
    riskReasons.push(`[+${sig.score}] ${sig.message}`);
  }

  if (ekyc.faceMatchScore < 80) {
    score += 40;
    riskReasons.push(`[+40] Điểm khớp khuôn mặt eKYC thấp (${ekyc.faceMatchScore}% < 80%).`);
  } else if (ekyc.faceMatchScore < 90) {
    score += 15;
    riskReasons.push(`[+15] Điểm khớp khuôn mặt eKYC ở mức trung bình (${ekyc.faceMatchScore}%).`);
  }

  if (ekyc.livenessScore < 75) {
    score += 50;
    riskReasons.push(`[+50] Điểm xác thực người thật (liveness) thấp (${ekyc.livenessScore}%).`);
  }

  if (ekyc.tamperFlags.length > 0) {
    score += 50;
    riskReasons.push(`[+50] Dấu hiệu bất thường giấy tờ: ${ekyc.tamperFlags.join(' ')}`);
  }

  if (ekyc.nameMatchScore < 75) {
    score += 25;
    riskReasons.push(
      `[+25] Họ tên trên CCCD (${verification.idCard.fullName}) chưa khớp họ tên tài khoản (${user.fullName}).`
    );
  }

  const minSharpness = Math.min(
    verification.idCard.frontFile?.sharpness || 0,
    verification.idCard.backFile?.sharpness || 0,
    verification.idCard.selfieFile?.sharpness || 0
  );
  if (minSharpness < 20) {
    score += 15;
    riskReasons.push(`[+15] Độ sắc nét ảnh giấy tờ ở mức thấp (${minSharpness}).`);
  }

  // Tín hiệu tích cực (giảm rủi ro)
  if (user.authProvider === 'google') {
    score -= 10;
    riskReasons.push('[-10] Tài khoản đăng ký qua Google OAuth đã xác thực email.');
  }
  if (verification.phone?.verifiedAt) {
    score -= 5;
    riskReasons.push('[-5] Số điện thoại đã xác thực OTP thành công.');
  }
  if (approvedPropertyProofCount > 0) {
    score -= 15;
    riskReasons.push('[-15] Đã có giấy tờ chứng minh quyền cho thuê được duyệt.');
  }

  const riskScore = Math.max(0, Math.min(100, Math.round(score)));
  const hasSevereFraud = fraudSignals.some((s) => s.severity === 'high');

  let decision = VERIFICATION_DECISIONS.MANUAL_REVIEW;
  if (hasSevereFraud || riskScore > 60) {
    decision = VERIFICATION_DECISIONS.HIGH_RISK;
  } else if (
    riskScore < 20 &&
    ekyc.faceMatchScore >= 90 &&
    ekyc.livenessScore >= 85 &&
    ekyc.tamperFlags.length === 0
  ) {
    decision = VERIFICATION_DECISIONS.AUTO_APPROVED;
  }

  const now = new Date();
  const probationEndsAt =
    decision === VERIFICATION_DECISIONS.AUTO_APPROVED
      ? new Date(now.getTime() + AUTO_APPROVED_PROBATION_DAYS * 24 * 60 * 60 * 1000)
      : null;

  return {
    hardChecksPassed: true,
    hardChecks: hardResult.checks,
    ekyc,
    fraudSignals,
    riskScore,
    riskReasons,
    decision,
    probationEndsAt
  };
};

/**
 * Tính hạn mức số tin tối đa và quyền tự duyệt bài theo cấp xác minh & thời gian hậu kiểm.
 */
const getLandlordRoomQuota = (user, verification) => {
  const level = Math.max(user?.verificationLevel || 0, verification?.level || 0);
  const now = new Date();
  const inProbation = Boolean(
    verification?.decision === VERIFICATION_DECISIONS.AUTO_APPROVED &&
      verification?.probationEndsAt &&
      new Date(verification.probationEndsAt) > now
  );

  // Tài khoản đã được Admin duyệt thủ công cũ (chưa qua KYC mới) giữ mức tương thích L1 (5 tin)
  const effectiveLevel = level === 0 && user?.status === 'APPROVED' ? 1 : level;
  let maxRooms = VERIFICATION_QUOTAS[effectiveLevel] ?? VERIFICATION_QUOTAS[1];

  if (inProbation && level < 2) {
    maxRooms = Math.min(maxRooms, AUTO_APPROVED_PROBATION_MAX_ROOMS);
  }

  return {
    level,
    effectiveLevel,
    inProbation,
    probationEndsAt: inProbation ? verification.probationEndsAt : null,
    maxRooms,
    canAutoApproveRooms: level >= 2 && !inProbation
  };
};

module.exports = {
  VN_PHONE_REGEX,
  runHardChecks,
  runFraudChecks,
  evaluateLandlordVerification,
  getLandlordRoomQuota
};
