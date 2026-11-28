process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'unit-test-secret-key-for-tronest';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');

const {
  encryptSensitive,
  decryptSensitive,
  hashIdentifier,
  maskIdNumber,
  maskAccountNumber,
  calculateNameSimilarity,
  validateVietnameseIdNumber
} = require('../helpers/crypto.helper');
const {
  analyzeImageBuffer,
  computeDHash,
  computeHammingDistance
} = require('../services/verification/image-quality.service');
const {
  runHardChecks,
  evaluateLandlordVerification,
  getLandlordRoomQuota
} = require('../services/verification/landlord-scoring.service');
const { evaluateRoomModeration } = require('../services/verification/room-moderation.service');
const {
  parseVnDateToIso,
  parseVietnameseIdQrPayload,
  normalizeExtractedIdCard
} = require('../services/verification/ekyc.service');
const User = require('../models/user.model');
const Room = require('../models/room.model');
const LandlordVerification = require('../models/landlord-verification.model');
const {
  LANDLORD_OWNER_TYPES,
  VERIFICATION_DECISIONS,
  MODERATION_DECISIONS
} = require('../configs/system.config');

const createSharpCheckerboardBuffer = async (width = 400, height = 300) => {
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 3;
      const on = (Math.floor(x / 16) + Math.floor(y / 16)) % 2 === 0;
      const val = on ? 235 : 25;
      raw[idx] = val;
      raw[idx + 1] = val;
      raw[idx + 2] = val;
    }
  }
  return sharp(raw, { raw: { width, height, channels: 3 } }).png().toBuffer();
};

const createSolidBlurryBuffer = async (width = 400, height = 300) => {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 128, g: 128, b: 128 }
    }
  })
    .png()
    .toBuffer();
};

describe('Crypto & Vietnamese ID Validation Helpers', () => {
  test('Mã hóa & giải mã AES-256-GCM chính xác, tạo ciphertext ngẫu nhiên mỗi lần', () => {
    const id = '001095001234';
    const enc1 = encryptSensitive(id);
    const enc2 = encryptSensitive(id);

    assert.notEqual(enc1, id);
    assert.notEqual(enc1, enc2);
    assert.equal(decryptSensitive(enc1), id);
    assert.equal(decryptSensitive(enc2), id);
  });

  test('HMAC hash định danh nhất quán và mask che số CCCD / tài khoản đúng chuẩn', () => {
    assert.equal(hashIdentifier('001095001234'), hashIdentifier(' 001095001234 '));
    assert.equal(maskIdNumber('001095001234'), '0010******34');
    assert.equal(maskAccountNumber('19034567890123'), '**********0123');
  });

  test('Tính độ tương đồng họ tên tiếng Việt hỗ trợ bỏ dấu', () => {
    assert.equal(calculateNameSimilarity('Nguyễn Văn Việt', 'NGUYEN VAN VIET'), 100);
    assert.ok(calculateNameSimilarity('Nguyễn Văn Việt', 'Nguyễn Việt') >= 65);
    assert.ok(calculateNameSimilarity('Nguyễn Văn Việt', 'Trần Thị Mai') < 40);
  });

  test('Kiểm tra định dạng CCCD 12 số Việt Nam khớp mã tỉnh, thế kỷ và năm sinh', () => {
    // 001 (Hà Nội), 0 (Nam TK20), 95 (1995)
    const ok = validateVietnameseIdNumber('001095001234', new Date('1995-06-15'));
    assert.equal(ok.valid, true);

    // Sai mã tỉnh 999
    const badProvince = validateVietnameseIdNumber('999095001234', new Date('1995-06-15'));
    assert.equal(badProvince.valid, false);

    // Sai năm sinh (CCCD 95 nhưng dob 1998)
    const badYear = validateVietnameseIdNumber('001095001234', new Date('1998-06-15'));
    assert.equal(badYear.valid, false);

    // Sai mã thế kỷ (sinh 2002 phải là mã 2 hoặc 3, không phải 0)
    const badCentury = validateVietnameseIdNumber('001002001234', new Date('2002-01-10'));
    assert.equal(badCentury.valid, false);
  });
});

describe('Image Quality (Laplacian Sharpness) & Perceptual dHash', () => {
  test('Phân biệt ảnh sắc nét và ảnh mờ/trơn qua Laplacian variance', async () => {
    const sharpBuf = await createSharpCheckerboardBuffer();
    const blurryBuf = await createSolidBlurryBuffer();

    const sharpInfo = await analyzeImageBuffer(sharpBuf);
    const blurryInfo = await analyzeImageBuffer(blurryBuf);

    assert.equal(sharpInfo.width, 400);
    assert.equal(sharpInfo.height, 300);
    assert.ok(sharpInfo.sharpness > 50, `Expected sharpness > 50, got ${sharpInfo.sharpness}`);
    assert.ok(blurryInfo.sharpness < 1, `Expected blurry sharpness < 1, got ${blurryInfo.sharpness}`);
  });

  test('Perceptual dHash khớp cùng ảnh (Hamming = 0) và phân biệt ảnh khác', async () => {
    const img1 = await createSharpCheckerboardBuffer(400, 300);
    const img2 = await sharp({
      create: { width: 400, height: 300, channels: 3, background: { r: 20, g: 180, b: 90 } }
    })
      .png()
      .toBuffer();

    const hash1a = await computeDHash(img1);
    const hash1b = await computeDHash(img1);
    const hash2 = await computeDHash(img2);

    assert.equal(hash1a.length, 16);
    assert.equal(computeHammingDistance(hash1a, hash1b), 0);
    assert.ok(computeHammingDistance(hash1a, hash2) > 6);
  });
});

describe('Landlord Hard Checks, Auto-Approval Risk Engine & Quotas', () => {
  const buildValidVerification = (overrides = {}) => ({
    ownerType: LANDLORD_OWNER_TYPES.INDIVIDUAL_OWNER,
    phone: {
      number: '0987654321',
      numberHash: hashIdentifier('0987654321'),
      verifiedAt: new Date()
    },
    idCard: {
      numberHash: hashIdentifier('001095001234'),
      fullName: 'Nguyễn Văn Việt',
      dob: new Date('1995-05-20'),
      address: 'Số 10 Xuân Thủy, Cầu Giấy, Hà Nội',
      expiryDate: new Date('2035-05-20'),
      frontFile: { key: 'kyc-a-front.webp', width: 800, height: 500, sharpness: 120, size: 51000 },
      backFile: { key: 'kyc-a-back.webp', width: 800, height: 500, sharpness: 115, size: 49000 },
      selfieFile: { key: 'kyc-a-selfie.webp', width: 720, height: 960, sharpness: 95, size: 62000 }
    },
    bankAccount: {
      bankName: 'Vietcombank',
      accountHolderName: 'NGUYEN VAN VIET'
    },
    consentAt: new Date(),
    deviceFingerprint: 'web-clean-device',
    ...overrides
  });

  test('Hard Check chặn hồ sơ chưa xác thực OTP SĐT, dưới 18 tuổi hoặc CCCD hết hạn', () => {
    const expiredVer = buildValidVerification({
      phone: { number: '0987654321', verifiedAt: null },
      idCard: {
        ...buildValidVerification().idCard,
        dob: new Date('2012-01-01'),
        expiryDate: new Date('2020-01-01')
      }
    });

    const result = runHardChecks({
      verification: expiredVer,
      rawIdNumber: '001212001234',
      consentAccepted: true
    });

    assert.equal(result.passed, false);
    const failedCodes = result.failedChecks.map((c) => c.code);
    assert.ok(failedCodes.includes('PHONE_OTP_VERIFIED'));
    assert.ok(failedCodes.includes('MIN_AGE_18'));
    assert.ok(failedCodes.includes('ID_NOT_EXPIRED'));
  });

  test('Đánh giá rủi ro tự động trả về 3 nhánh: AUTO_APPROVED, MANUAL_REVIEW và HIGH_RISK', async () => {
    const origVerFind = LandlordVerification.find;
    const origUserFind = User.find;

    try {
      // Mock DB: không có trùng lặp
      LandlordVerification.find = () => ({
        populate: () => ({ lean: async () => [] })
      });
      User.find = () => ({
        select: () => ({ lean: async () => [] })
      });

      const cleanUser = {
        _id: '507f1f77bcf86cd799439011',
        fullName: 'Nguyễn Văn Việt',
        email: 'viet@gmail.com',
        authProvider: 'local'
      };

      // Nhánh 1: Hồ sơ sạch -> AUTO_APPROVED
      const autoRes = await evaluateLandlordVerification({
        user: cleanUser,
        verification: buildValidVerification(),
        rawIdNumber: '001095001234',
        consentAccepted: true
      });
      assert.equal(autoRes.hardChecksPassed, true);
      assert.equal(autoRes.decision, VERIFICATION_DECISIONS.AUTO_APPROVED);
      assert.ok(autoRes.riskScore < 20);
      assert.ok(autoRes.probationEndsAt instanceof Date);

      // Nhánh 2: Tên không khớp + ngân hàng không khớp -> MANUAL_REVIEW (20-60)
      const manualRes = await evaluateLandlordVerification({
        user: { ...cleanUser, fullName: 'Trần Quốc Bảo' },
        verification: buildValidVerification({
          bankAccount: { bankName: 'MBBank', accountHolderName: 'LE THI HOA' }
        }),
        rawIdNumber: '001095001234',
        consentAccepted: true
      });
      assert.equal(manualRes.decision, VERIFICATION_DECISIONS.MANUAL_REVIEW);
      assert.ok(manualRes.riskScore >= 20 && manualRes.riskScore <= 60);

      // Nhánh 3: Trùng CCCD với tài khoản bị khóa -> HIGH_RISK (> 60)
      LandlordVerification.find = () => ({
        populate: () => ({
          lean: async () => [{ userId: { isBlocked: true, status: 'REJECTED' }, decision: 'REJECTED' }]
        })
      });
      const highRiskRes = await evaluateLandlordVerification({
        user: cleanUser,
        verification: buildValidVerification(),
        rawIdNumber: '001095001234',
        consentAccepted: true
      });
      assert.equal(highRiskRes.decision, VERIFICATION_DECISIONS.HIGH_RISK);
      assert.ok(highRiskRes.riskScore >= 60);
    } finally {
      LandlordVerification.find = origVerFind;
      User.find = origUserFind;
    }
  });

  test('Tính đúng hạn mức số tin và quyền tự duyệt bài theo cấp L0/L1/L2 và hậu kiểm 30 ngày', () => {
    const future = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    const l1Probation = getLandlordRoomQuota(
      { status: 'APPROVED', verificationLevel: 1 },
      { level: 1, decision: VERIFICATION_DECISIONS.AUTO_APPROVED, probationEndsAt: future }
    );
    assert.equal(l1Probation.inProbation, true);
    assert.equal(l1Probation.maxRooms, 3);
    assert.equal(l1Probation.canAutoApproveRooms, false);

    const l2Verified = getLandlordRoomQuota(
      { status: 'APPROVED', verificationLevel: 2 },
      { level: 2, decision: VERIFICATION_DECISIONS.APPROVED, probationEndsAt: null }
    );
    assert.equal(l2Verified.inProbation, false);
    assert.equal(l2Verified.maxRooms, 50);
    assert.equal(l2Verified.canAutoApproveRooms, true);
  });
});

describe('Room Auto-Moderation Service', () => {
  test('Tự duyệt bài đăng sạch của Chủ trọ L2 và gắn cờ bài nghi lừa cọc / giá rẻ bất thường', async () => {
    const origRoomFind = Room.find;
    try {
      // Giả lập trung vị giá khu vực Cầu Giấy = 4.000.000đ
      Room.find = () => ({
        select: () => ({
          limit: () => ({
            lean: async () => [{ price: 3800000 }, { price: 4000000 }, { price: 4200000 }]
          })
        })
      });

      const l2Landlord = { _id: '507f1f77bcf86cd799439022', status: 'APPROVED', verificationLevel: 2 };
      const l2Ver = { level: 2, decision: VERIFICATION_DECISIONS.APPROVED, probationEndsAt: null };

      // 1. Bài sạch của chủ L2 -> AUTO_APPROVED
      const cleanResult = await evaluateRoomModeration({
        room: {
          _id: '507f1f77bcf86cd799439099',
          landlordId: l2Landlord._id,
          title: 'Phòng Studio ban công thoáng gần ĐH Quốc Gia',
          description: 'Phòng rộng 28m2, đầy đủ điều hòa, nóng lạnh, giường tủ, giờ giấc tự do, an ninh vân tay.',
          price: 4100000,
          district: 'Cầu Giấy',
          address: 'Số 25 Ngõ 68 Cầu Giấy',
          images: ['https://res.cloudinary.com/demo/image/upload/v1/tronest/rooms/real-photo.webp']
        },
        landlord: l2Landlord,
        verification: l2Ver
      });
      assert.equal(cleanResult.moderation.autoDecision, MODERATION_DECISIONS.AUTO_APPROVED);
      assert.equal(cleanResult.moderation.flags.length, 0);

      // 2. Bài giá rẻ bất thường + đòi chuyển cọc trước -> HIGH_RISK
      const scamResult = await evaluateRoomModeration({
        room: {
          _id: '507f1f77bcf86cd799439098',
          landlordId: l2Landlord._id,
          title: 'Phòng siêu rẻ 1.5tr trung tâm Cầu Giấy',
          description: 'Phòng đẹp cần chuyển cọc trước để giữ chỗ trước khi xem phòng nhé.',
          price: 1500000,
          district: 'Cầu Giấy',
          address: 'Số 25 Cầu Giấy',
          images: ['https://res.cloudinary.com/demo/image/upload/v1/tronest/rooms/real-photo.webp']
        },
        landlord: l2Landlord,
        verification: l2Ver
      });
      assert.equal(scamResult.moderation.autoDecision, MODERATION_DECISIONS.HIGH_RISK);
      assert.ok(scamResult.moderation.flags.includes('PRICE_SUSPICIOUSLY_LOW'));
      assert.ok(scamResult.moderation.flags.includes('SCAM_CONTENT_KEYWORD'));
    } finally {
      Room.find = origRoomFind;
    }
  });
});

describe('CCCD OCR Auto-Fill Parser & Normalizer', () => {
  test('Chuẩn hóa các định dạng ngày Việt Nam sang ISO YYYY-MM-DD', () => {
    assert.equal(parseVnDateToIso('20/05/1995'), '1995-05-20');
    assert.equal(parseVnDateToIso('20-05-1995'), '1995-05-20');
    assert.equal(parseVnDateToIso('20051995'), '1995-05-20');
    assert.equal(parseVnDateToIso('1995-05-20'), '1995-05-20');
    assert.equal(parseVnDateToIso('31/02/1995'), '');
  });

  test('Giải mã đúng chuỗi QR CCCD gắn chip Việt Nam và chuẩn hóa dữ liệu auto-fill', () => {
    const qr = '001095001234|012345678|Nguyễn Văn Việt|20051995|Nam|Số 10 Xuân Thủy, Cầu Giấy, Hà Nội|15082021';
    const parsedQr = parseVietnameseIdQrPayload(qr);
    assert.equal(parsedQr.idNumber, '001095001234');
    assert.equal(parsedQr.fullName, 'Nguyễn Văn Việt');
    assert.equal(parsedQr.dob, '1995-05-20');
    assert.equal(parsedQr.issueDate, '2021-08-15');

    const normalized = normalizeExtractedIdCard({
      qrText: qr,
      expiryDate: '20/05/2035'
    });
    assert.equal(normalized.idNumber, '001095001234');
    assert.equal(normalized.fullName, 'Nguyễn Văn Việt');
    assert.equal(normalized.dob, '1995-05-20');
    assert.equal(normalized.issueDate, '2021-08-15');
    assert.equal(normalized.expiryDate, '2035-05-20');
    assert.equal(normalized.address, 'Số 10 Xuân Thủy, Cầu Giấy, Hà Nội');
  });
});
