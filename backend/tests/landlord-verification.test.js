const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const sharp = require('sharp');

const { startTestServer, stopTestServer, clearTestData } = require('./helpers/test-setup');
const { TestClient } = require('./helpers/test-client');
const User = require('../models/user.model');
const Category = require('../models/category.model');
const LandlordVerification = require('../models/landlord-verification.model');
const PropertyProof = require('../models/property-proof.model');
const {
  ROLES,
  USER_STATUS,
  ROOM_STATUS,
  VERIFICATION_DECISIONS
} = require('../configs/system.config');

let baseUrl;
let adminClient;
let landlordClient;
let otherLandlordClient;
let landlordUser;
let otherLandlordUser;
let testCategory;

const makeSharpPng = async (seed = 1) => {
  const width = 420;
  const height = 300;
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 3;
      const cell = (Math.floor((x + seed * 7) / 14) + Math.floor((y + seed * 11) / 14)) % 2 === 0;
      raw[idx] = cell ? 240 - seed * 10 : 20 + seed * 5;
      raw[idx + 1] = cell ? 220 : 35;
      raw[idx + 2] = cell ? 200 + seed * 5 : 40;
    }
  }
  return sharp(raw, { raw: { width, height, channels: 3 } }).png().toBuffer();
};

const uploadKycDocRequest = async (client, docType, pngBuffer, filename) => {
  const formData = new FormData();
  formData.append('docType', docType);
  formData.append('document', new Blob([pngBuffer], { type: 'image/png' }), filename);
  return client.request('POST', `/landlord/verification/upload-doc?docType=${docType}`, {
    body: formData
  });
};

before(async () => {
  const serverInfo = await startTestServer();
  baseUrl = serverInfo.baseUrl;
});

after(async () => {
  await clearTestData('kyc-test');
  await stopTestServer();
});

beforeEach(async () => {
  await clearTestData('kyc-test');
  const hash = await bcrypt.hash('123456', 10);

  testCategory = await Category.create({
    title: '[KYC-TEST] Studio Khép Kín',
    slug: 'kyc-test-studio-khep-kin',
    status: USER_STATUS.ACTIVE
  });

  await User.create({
    fullName: 'Admin KYC Test',
    email: 'admin@kyc-test.tronest.com',
    password: hash,
    role: ROLES.ADMIN,
    status: USER_STATUS.ACTIVE
  });

  landlordUser = await User.create({
    fullName: 'Nguyễn Văn Việt',
    email: 'viet@kyc-test.tronest.com',
    password: hash,
    phone: '0987654321',
    role: ROLES.LANDLORD,
    status: USER_STATUS.PENDING
  });

  otherLandlordUser = await User.create({
    fullName: 'Trần Minh Hùng',
    email: 'hung@kyc-test.tronest.com',
    password: hash,
    phone: '0987654322',
    role: ROLES.LANDLORD,
    status: USER_STATUS.PENDING
  });

  adminClient = new TestClient(baseUrl);
  await adminClient.post('/admin/login', {
    email: 'admin@kyc-test.tronest.com',
    password: '123456'
  });

  landlordClient = new TestClient(baseUrl);
  await landlordClient.post('/login', {
    email: landlordUser.email,
    password: '123456'
  });

  otherLandlordClient = new TestClient(baseUrl);
  await otherLandlordClient.post('/login', {
    email: otherLandlordUser.email,
    password: '123456'
  });
});

describe('Quy Trình Xác Minh Chủ Trọ & Duyệt Tự Động End-to-End', () => {
  test('OTP SĐT -> Upload ảnh private -> Tự động duyệt L1 -> Bảo vệ IDOR ảnh private & Audit Log Admin', async () => {
    // 1. Gửi & xác thực OTP SĐT
    const sendOtpRes = await landlordClient.post('/landlord/verification/phone/send-otp', {
      phone: '0987654321'
    });
    assert.equal(sendOtpRes.status, 200);
    assert.ok(sendOtpRes.body.devOtp);

    const verifyOtpRes = await landlordClient.post('/landlord/verification/phone/verify-otp', {
      phone: '0987654321',
      otp: sendOtpRes.body.devOtp
    });
    assert.equal(verifyOtpRes.status, 200);

    // 2. Upload 3 ảnh private khác nhau (CCCD trước, sau, selfie)
    const upFront = await uploadKycDocRequest(landlordClient, 'front', await makeSharpPng(1), 'front.png');
    const upBack = await uploadKycDocRequest(landlordClient, 'back', await makeSharpPng(2), 'back.png');
    const upSelfie = await uploadKycDocRequest(landlordClient, 'selfie', await makeSharpPng(3), 'selfie.png');
    assert.equal(upFront.status, 200);
    assert.equal(upBack.status, 200);
    assert.equal(upSelfie.status, 200);

    const frontKey = upFront.body.file.key;

    // Chủ trọ khác không thể xem ảnh private của chủ trọ này (chống IDOR)
    const idorRes = await otherLandlordClient.get(`/landlord/verification/files/${encodeURIComponent(frontKey)}`, {
      wantsJson: true
    });
    assert.equal(idorRes.status, 404);

    // 3. Nộp hồ sơ chuẩn -> Hệ thống tự động duyệt (AUTO_APPROVED)
    const submitRes = await landlordClient.post('/landlord/verification/submit', {
      ownerType: 'INDIVIDUAL_OWNER',
      fullName: 'Nguyễn Văn Việt',
      idNumber: '001095001234',
      dob: '1995-05-20',
      address: 'Số 10 Xuân Thủy, Cầu Giấy, Hà Nội',
      expiryDate: '2035-05-20',
      bankName: 'Vietcombank',
      accountNumber: '19034567890123',
      accountHolderName: 'NGUYEN VAN VIET',
      consentAccepted: true,
      deviceFingerprint: 'device-viet-01'
    });

    assert.equal(submitRes.status, 200);
    assert.equal(submitRes.body.data.decision, VERIFICATION_DECISIONS.AUTO_APPROVED);
    assert.equal(submitRes.body.data.landlordStatus, USER_STATUS.APPROVED);
    assert.equal(submitRes.body.data.level, 1);

    // 4. Admin xem chi tiết & mở ảnh private -> ghi Audit Log
    const adminDetailRes = await adminClient.get(`/admin/landlords/${landlordUser._id}/verification`);
    assert.equal(adminDetailRes.status, 200);
    assert.equal(adminDetailRes.body.data.verification.idCard.numberMasked, '0010******34');
    assert.equal(adminDetailRes.body.data.verification.idCard.numberEnc, undefined);

    const verInDb = await LandlordVerification.findOne({ userId: landlordUser._id }).lean();
    assert.ok(verInDb.accessLogs.some((l) => l.action === 'VIEW_VERIFICATION_DETAIL'));
  });

  test('Nộp giấy tờ quyền cho thuê L2 -> Admin duyệt -> Chủ trọ L2 đăng phòng sạch được tự động duyệt', async () => {
    // Thiết lập chủ trọ đã đạt L1
    await User.updateOne(
      { _id: landlordUser._id },
      { status: USER_STATUS.APPROVED, verificationLevel: 1 }
    );
    await LandlordVerification.create({
      userId: landlordUser._id,
      level: 1,
      decision: VERIFICATION_DECISIONS.APPROVED,
      idCard: { fullName: 'Nguyễn Văn Việt' }
    });

    // Nộp giấy tờ L2 (Sổ đỏ)
    const fd = new FormData();
    fd.append('province', 'Hà Nội');
    fd.append('district', 'Cầu Giấy');
    fd.append('ward', 'Dịch Vọng Hậu');
    fd.append('address', 'Số 18 Ngõ 20 Xuân Thủy');
    fd.append('docType', 'RED_BOOK');
    fd.append('declaredOwnerName', 'Nguyễn Văn Việt');
    fd.append('documents', new Blob([await makeSharpPng(4)], { type: 'image/png' }), 'sodo.png');

    const proofRes = await landlordClient.request('POST', '/landlord/verification/property-proofs', {
      body: fd
    });
    assert.equal(proofRes.status, 200);
    const proofId = proofRes.body.data.proof._id;

    // Admin duyệt giấy tờ L2 -> Nâng cấp chủ trọ lên L2
    const approveProofRes = await adminClient.post(
      `/admin/landlords/${landlordUser._id}/property-proofs/${proofId}/approve`,
      { note: 'Đã đối chiếu sổ đỏ hợp lệ' }
    );
    assert.equal(approveProofRes.status, 200);
    assert.equal(approveProofRes.body.data.verificationLevel, 2);

    const updatedProof = await PropertyProof.findById(proofId).lean();
    assert.equal(updatedProof.status, 'APPROVED');

    // Chủ trọ L2 đăng bài sạch có ảnh thật -> Hệ thống tự động duyệt (APPROVED)
    const createRoomRes = await landlordClient.post('/landlord/rooms/create', {
      title: '[KYC-TEST] Căn hộ mini L2 xác minh đầy đủ nội thất',
      categoryId: testCategory._id.toString(),
      price: 4200000,
      deposit: 4200000,
      area: 28,
      capacity: 2,
      province: 'Hà Nội',
      district: 'Cầu Giấy',
      ward: 'Dịch Vọng Hậu',
      address: 'Số 18 Ngõ 20 Xuân Thủy',
      description: 'Phòng rộng rãi 28m2, đầy đủ điều hòa, nóng lạnh, giường tủ, khóa vân tay 24/7, chính chủ cho thuê.',
      images: ['https://res.cloudinary.com/demo/image/upload/v1/tronest/rooms/l2-real-room.webp'],
      actionStatus: ROOM_STATUS.PENDING
    });

    assert.equal(createRoomRes.status, 200);
    assert.equal(createRoomRes.body.autoApproved, true);
    assert.equal(createRoomRes.body.status, ROOM_STATUS.APPROVED);
  });
});
