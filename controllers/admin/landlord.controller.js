const mongoose = require('mongoose');
const User = require('../../models/user.model');
const Room = require('../../models/room.model');
const LandlordVerification = require('../../models/landlord-verification.model');
const PropertyProof = require('../../models/property-proof.model');
const {
  ROLES,
  USER_STATUS,
  ROOM_STATUS,
  LANDLORD_OWNER_TYPES,
  VERIFICATION_DECISIONS,
  PROPERTY_PROOF_STATUS
} = require('../../configs/system.config');
const { escapeRegex } = require('../../helpers/security.helper');
const { AppError } = require('../../helpers/error.helper');
const { queryText, queryPage, pagination } = require('../../helpers/query.helper');
const { decryptSensitive } = require('../../helpers/crypto.helper');
const { sendLandlordDecisionEmail } = require('../../helpers/mail.helper');
const { sendPrivateFileResponse } = require('../../middlewares/private-upload.middleware');
const {
  evaluateLandlordVerification
} = require('../../services/verification/landlord-scoring.service');
const {
  sanitizeVerificationForLandlord
} = require('../landlord/verification.controller');

const getClientIp = (req) => {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || '';
};

const recordVerificationAccess = async ({ verificationId, admin, action, fileKey = '', ip = '' }) => {
  if (!verificationId || !admin) return;
  await LandlordVerification.updateOne(
    { _id: verificationId },
    {
      $push: {
        accessLogs: {
          $each: [
            {
              adminId: admin._id,
              adminName: admin.fullName || admin.email || 'Admin',
              action,
              fileKey,
              ip,
              at: new Date()
            }
          ],
          $slice: -100
        }
      }
    }
  ).catch(() => {});
};

// [GET] /admin/landlords
module.exports.index = async (req, res) => {
  const status = queryText(req.query.status);
  const decision = queryText(req.query.decision);
  const sort = queryText(req.query.sort) || 'newest';
  const keyword = queryText(req.query.keyword);
  const page = queryPage(req.query.page);

  const filter = { role: ROLES.LANDLORD };
  if (status && [USER_STATUS.PENDING, USER_STATUS.APPROVED, USER_STATUS.REJECTED].includes(status)) {
    filter.status = status;
  }

  // Lọc theo quyết định chấm điểm tự động (HIGH_RISK, MANUAL_REVIEW, AUTO_APPROVED, UNSUBMITTED)
  if (decision && Object.values(VERIFICATION_DECISIONS).includes(decision)) {
    if (decision === VERIFICATION_DECISIONS.UNSUBMITTED) {
      const submittedIds = await LandlordVerification.find({
        decision: { $ne: VERIFICATION_DECISIONS.UNSUBMITTED }
      })
        .select('userId')
        .lean();
      filter._id = { $nin: submittedIds.map((v) => v.userId) };
    } else {
      const matchedVerifications = await LandlordVerification.find({ decision })
        .select('userId')
        .lean();
      filter._id = { $in: matchedVerifications.map((v) => v.userId) };
    }
  }

  if (keyword && keyword.trim() !== '') {
    const safeKeyword = escapeRegex(keyword.trim());
    filter.$or = [
      { fullName: { $regex: safeKeyword, $options: 'i' } },
      { email: { $regex: safeKeyword, $options: 'i' } },
      { phone: { $regex: safeKeyword, $options: 'i' } }
    ];
  }

  const [totalFiltered, counts, verificationCounts, pendingProofCount] = await Promise.all([
    User.countDocuments(filter),
    Promise.all([
      User.countDocuments({ role: ROLES.LANDLORD }),
      User.countDocuments({ role: ROLES.LANDLORD, status: USER_STATUS.PENDING }),
      User.countDocuments({ role: ROLES.LANDLORD, status: USER_STATUS.APPROVED }),
      User.countDocuments({ role: ROLES.LANDLORD, status: USER_STATUS.REJECTED })
    ]).then(([all, pending, approved, rejected]) => ({ all, pending, approved, rejected })),
    Promise.all([
      LandlordVerification.countDocuments({ decision: VERIFICATION_DECISIONS.HIGH_RISK }),
      LandlordVerification.countDocuments({ decision: VERIFICATION_DECISIONS.MANUAL_REVIEW }),
      LandlordVerification.countDocuments({ decision: VERIFICATION_DECISIONS.AUTO_APPROVED })
    ]).then(([highRisk, manualReview, autoApproved]) => ({ highRisk, manualReview, autoApproved })),
    PropertyProof.countDocuments({ status: PROPERTY_PROOF_STATUS.PENDING })
  ]);

  const paging = pagination(totalFiltered, page);

  let landlords = [];
  if (sort === 'risk_desc') {
    const allMatched = await User.find(filter).select('-password').lean();
    const verifications = await LandlordVerification.find({
      userId: { $in: allMatched.map((l) => l._id) }
    })
      .select('userId riskScore decision submittedAt')
      .lean();
    const verMap = new Map(verifications.map((v) => [String(v.userId), v]));

    allMatched.sort((a, b) => {
      const va = verMap.get(String(a._id));
      const vb = verMap.get(String(b._id));
      const scoreDiff = (vb?.riskScore ?? -1) - (va?.riskScore ?? -1);
      if (scoreDiff !== 0) return scoreDiff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    landlords = allMatched.slice(paging.skip, paging.skip + paging.limit);
  } else {
    landlords = await User.find(filter)
      .select('-password')
      .sort({ createdAt: -1, _id: -1 })
      .skip(paging.skip)
      .limit(paging.limit)
      .lean();
  }

  // Thống kê số phòng, tóm tắt hồ sơ KYC và số giấy tờ L2 chờ duyệt của từng chủ trọ
  if (landlords.length > 0) {
    const landlordIds = landlords.map((l) => l._id);
    const [roomCounts, verifications, proofCounts] = await Promise.all([
      Room.aggregate([
        { $match: { landlordId: { $in: landlordIds } } },
        { $group: { _id: '$landlordId', count: { $sum: 1 } } }
      ]),
      LandlordVerification.find({ userId: { $in: landlordIds } })
        .select(
          'userId level ownerType decision riskScore riskReasons phone.verifiedAt idCard.numberMasked ekyc.faceMatchScore ekyc.livenessScore ekyc.provider submittedAt probationEndsAt'
        )
        .lean(),
      PropertyProof.aggregate([
        {
          $match: {
            landlordId: { $in: landlordIds },
            status: PROPERTY_PROOF_STATUS.PENDING
          }
        },
        { $group: { _id: '$landlordId', count: { $sum: 1 } } }
      ])
    ]);

    const countById = new Map(roomCounts.map((item) => [String(item._id), item.count]));
    const verById = new Map(verifications.map((v) => [String(v.userId), v]));
    const proofById = new Map(proofCounts.map((item) => [String(item._id), item.count]));

    landlords.forEach((landlord) => {
      const idStr = String(landlord._id);
      const ver = verById.get(idStr);
      landlord.roomCount = countById.get(idStr) || 0;
      landlord.pendingPropertyProofCount = proofById.get(idStr) || 0;
      landlord.verification = ver
        ? {
            level: ver.level || 0,
            ownerType: ver.ownerType || '',
            decision: ver.decision || VERIFICATION_DECISIONS.UNSUBMITTED,
            riskScore: ver.riskScore ?? 0,
            riskReasons: (ver.riskReasons || []).slice(0, 3),
            phoneVerified: Boolean(ver.phone?.verifiedAt),
            idNumberMasked: ver.idCard?.numberMasked || '',
            faceMatchScore: ver.ekyc?.faceMatchScore ?? null,
            livenessScore: ver.ekyc?.livenessScore ?? null,
            ekycProvider: ver.ekyc?.provider || '',
            submittedAt: ver.submittedAt || null,
            probationEndsAt: ver.probationEndsAt || null
          }
        : null;
    });
  }

  return res.json({
    code: 200,
    data: {
      landlords,
      paging,
      query: { status, decision, sort, keyword },
      statusFilter: status || '',
      decisionFilter: decision || '',
      sort,
      keyword: keyword || '',
      counts: {
        ...counts,
        ...verificationCounts,
        pendingPropertyProofs: pendingProofCount
      }
    }
  });
};

// [GET] /admin/landlords/:id/verification
module.exports.getVerificationDetail = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Không tìm thấy tài khoản Chủ trọ!');
  }

  const landlord = await User.findOne({ _id: id, role: ROLES.LANDLORD })
    .select('-password')
    .lean();
  if (!landlord) {
    throw new AppError(404, 'Không tìm thấy tài khoản Chủ trọ!');
  }

  const [verification, propertyProofs, roomCount] = await Promise.all([
    LandlordVerification.findOne({ userId: landlord._id })
      .populate('reviewedBy', 'fullName email')
      .lean(),
    PropertyProof.find({ landlordId: landlord._id })
      .sort({ createdAt: -1 })
      .populate('reviewedBy', 'fullName email')
      .lean(),
    Room.countDocuments({ landlordId: landlord._id })
  ]);

  if (verification) {
    await recordVerificationAccess({
      verificationId: verification._id,
      admin: req.admin,
      action: 'VIEW_VERIFICATION_DETAIL',
      ip: getClientIp(req)
    });
  }

  const sanitized = verification
    ? {
        ...sanitizeVerificationForLandlord(verification),
        deviceFingerprint: verification.deviceFingerprint || '',
        submittedIp: verification.submittedIp || '',
        consentIp: verification.consentIp || '',
        reviewedBy: verification.reviewedBy || null,
        accessLogs: (verification.accessLogs || []).slice(-20).reverse()
      }
    : null;

  return res.json({
    code: 200,
    data: {
      landlord: { ...landlord, roomCount },
      verification: sanitized,
      propertyProofs
    }
  });
};

// [GET] /admin/landlords/:id/verification/files/:fileKey
module.exports.getVerificationPrivateFile = async (req, res) => {
  const { id } = req.params;
  const fileKey = decodeURIComponent(String(req.params.fileKey || '').trim());

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Không tìm thấy tài khoản Chủ trọ!');
  }

  const [verification, proofs] = await Promise.all([
    LandlordVerification.findOne({ userId: id }).lean(),
    PropertyProof.find({ landlordId: id }).select('docFiles').lean()
  ]);

  const candidateFiles = [];
  if (verification) {
    if (verification.idCard?.frontFile?.key) candidateFiles.push(verification.idCard.frontFile);
    if (verification.idCard?.backFile?.key) candidateFiles.push(verification.idCard.backFile);
    if (verification.idCard?.selfieFile?.key) candidateFiles.push(verification.idCard.selfieFile);
    if (verification.businessLicense?.docFile?.key) {
      candidateFiles.push(verification.businessLicense.docFile);
    }
  }
  for (const proof of proofs) {
    for (const docFile of proof.docFiles || []) {
      candidateFiles.push(docFile);
    }
  }

  const matched = candidateFiles.find((f) => f.key === fileKey);
  if (!matched) {
    throw new AppError(404, 'Không tìm thấy tệp giấy tờ tương ứng trong hồ sơ chủ trọ này!');
  }

  if (verification) {
    await recordVerificationAccess({
      verificationId: verification._id,
      admin: req.admin,
      action: 'VIEW_KYC_FILE',
      fileKey,
      ip: getClientIp(req)
    });
  }

  return sendPrivateFileResponse(res, matched);
};

// [POST] /admin/landlords/approve/:id
module.exports.approve = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Không tìm thấy tài khoản Chủ trọ!');
  }

  const landlord = await User.findOne({ _id: id, role: ROLES.LANDLORD });
  if (!landlord) {
    throw new AppError(404, 'Không tìm thấy tài khoản Chủ trọ!');
  }

  const now = new Date();
  const verification = await LandlordVerification.findOne({ userId: landlord._id });
  const requestedLevel = Number(req.body?.level);
  let targetLevel = landlord.verificationLevel || 0;

  if (verification) {
    targetLevel = Math.max(
      verification.level || 0,
      Number.isInteger(requestedLevel) && requestedLevel >= 1 && requestedLevel <= 3
        ? requestedLevel
        : 1
    );
    verification.decision = VERIFICATION_DECISIONS.APPROVED;
    verification.level = targetLevel;
    verification.rejectReason = '';
    verification.probationEndsAt = null; // Admin đã duyệt tay -> gỡ hạn chế hậu kiểm
    verification.reviewedBy = req.admin?._id || null;
    verification.reviewedAt = now;
    await verification.save();

    await recordVerificationAccess({
      verificationId: verification._id,
      admin: req.admin,
      action: `APPROVE_LANDLORD_L${targetLevel}`,
      ip: getClientIp(req)
    });
  }

  landlord.status = USER_STATUS.APPROVED;
  landlord.rejectReason = '';
  landlord.isBlocked = false;
  if (targetLevel > (landlord.verificationLevel || 0)) {
    landlord.verificationLevel = targetLevel;
  }
  await landlord.save();

  sendLandlordDecisionEmail({
    to: landlord.email,
    fullName: landlord.fullName,
    decision: VERIFICATION_DECISIONS.APPROVED,
    level: landlord.verificationLevel || 1
  }).catch(() => {});

  return res.json({
    code: 200,
    message: `Đã phê duyệt tài khoản Chủ trọ ${landlord.fullName}! Bây giờ chủ trọ đã có thể đăng phòng.`,
    data: {
      status: landlord.status,
      verificationLevel: landlord.verificationLevel
    }
  });
};

// [POST] /admin/landlords/reject/:id
module.exports.reject = async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Không tìm thấy tài khoản Chủ trọ!');
  }

  const finalReason = reason || 'Thông tin chủ trọ chưa chính xác hoặc không đủ điều kiện.';

  const landlord = await User.findOneAndUpdate(
    { _id: id, role: ROLES.LANDLORD },
    {
      status: USER_STATUS.REJECTED,
      rejectReason: finalReason
    },
    { returnDocument: 'after' }
  );

  if (!landlord) {
    throw new AppError(404, 'Không tìm thấy tài khoản Chủ trọ!');
  }

  const verification = await LandlordVerification.findOne({ userId: landlord._id });
  if (verification) {
    verification.decision = VERIFICATION_DECISIONS.REJECTED;
    verification.rejectReason = finalReason;
    verification.reviewedBy = req.admin?._id || null;
    verification.reviewedAt = new Date();
    await verification.save();

    await recordVerificationAccess({
      verificationId: verification._id,
      admin: req.admin,
      action: 'REJECT_LANDLORD',
      ip: getClientIp(req)
    });
  }

  // Tự động gỡ các phòng đã xuất bản của chủ trọ bị từ chối
  await Room.updateMany(
    { landlordId: landlord._id, status: ROOM_STATUS.APPROVED },
    {
      status: ROOM_STATUS.REJECTED,
      rejectReason: 'Tài khoản chủ trọ chưa được phê duyệt hoặc đã bị từ chối bởi Quản trị viên.'
    }
  );

  sendLandlordDecisionEmail({
    to: landlord.email,
    fullName: landlord.fullName,
    decision: VERIFICATION_DECISIONS.REJECTED,
    level: landlord.verificationLevel || 0,
    reason: finalReason
  }).catch(() => {});

  return res.json({
    code: 200,
    message: `Đã từ chối tài khoản Chủ trọ ${landlord.fullName}!`
  });
};

// [POST] /admin/landlords/:id/re-evaluate (Chạy lại chấm điểm rủi ro & eKYC tự động)
module.exports.reEvaluate = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Không tìm thấy tài khoản Chủ trọ!');
  }

  const [landlord, verification] = await Promise.all([
    User.findOne({ _id: id, role: ROLES.LANDLORD }),
    LandlordVerification.findOne({ userId: id })
  ]);

  if (!landlord || !verification) {
    throw new AppError(404, 'Chủ trọ này chưa có hồ sơ xác minh KYC để chấm điểm!');
  }

  const rawIdNumber = decryptSensitive(verification.idCard?.numberEnc || '');
  const approvedProofCount = await PropertyProof.countDocuments({
    landlordId: landlord._id,
    status: PROPERTY_PROOF_STATUS.APPROVED
  });

  const evaluation = await evaluateLandlordVerification({
    user: landlord,
    verification,
    rawIdNumber,
    consentAccepted: Boolean(verification.consentAt),
    approvedPropertyProofCount: approvedProofCount
  });

  verification.hardChecks = evaluation.hardChecks;
  if (!evaluation.hardChecksPassed) {
    await verification.save();
    return res.status(400).json({
      code: 400,
      message: 'Hồ sơ chưa đạt kiểm tra cứng để chấm điểm tự động.',
      hardChecks: evaluation.hardChecks
    });
  }

  verification.ekyc = evaluation.ekyc;
  verification.fraudSignals = evaluation.fraudSignals;
  verification.riskScore = evaluation.riskScore;
  verification.riskReasons = evaluation.riskReasons;
  if (
    verification.decision !== VERIFICATION_DECISIONS.APPROVED &&
    verification.decision !== VERIFICATION_DECISIONS.REJECTED
  ) {
    verification.decision = evaluation.decision;
  }
  await verification.save();

  await recordVerificationAccess({
    verificationId: verification._id,
    admin: req.admin,
    action: 'RE_EVALUATE_RISK',
    ip: getClientIp(req)
  });

  return res.json({
    code: 200,
    message: `Đã chấm điểm lại hồ sơ: Risk Score ${verification.riskScore}/100 (${evaluation.decision}).`,
    data: {
      riskScore: verification.riskScore,
      riskReasons: verification.riskReasons,
      decision: verification.decision,
      ekyc: verification.ekyc,
      fraudSignals: verification.fraudSignals
    }
  });
};

// [POST] /admin/landlords/:id/property-proofs/:proofId/approve
module.exports.approvePropertyProof = async (req, res) => {
  const { id, proofId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(proofId)) {
    throw new AppError(404, 'Không tìm thấy giấy tờ chứng minh quyền cho thuê!');
  }

  const proof = await PropertyProof.findOne({ _id: proofId, landlordId: id });
  if (!proof) {
    throw new AppError(404, 'Không tìm thấy giấy tờ chứng minh quyền cho thuê!');
  }

  const now = new Date();
  proof.status = PROPERTY_PROOF_STATUS.APPROVED;
  proof.reviewNote = req.body?.note || 'Đã xác minh quyền cho thuê hợp lệ.';
  proof.reviewedBy = req.admin?._id || null;
  proof.reviewedAt = now;
  await proof.save();

  const [landlord, verification] = await Promise.all([
    User.findOne({ _id: id, role: ROLES.LANDLORD }),
    LandlordVerification.findOne({ userId: id })
  ]);

  let newLevel = 2;
  if (
    verification?.ownerType === LANDLORD_OWNER_TYPES.COMPANY &&
    verification?.businessLicense?.taxCode &&
    verification?.businessLicense?.docFile?.key
  ) {
    newLevel = 3;
  }

  if (verification) {
    verification.level = Math.max(verification.level || 0, newLevel);
    verification.probationEndsAt = null;
    if (verification.decision !== VERIFICATION_DECISIONS.REJECTED) {
      verification.decision = VERIFICATION_DECISIONS.APPROVED;
    }
    await verification.save();

    await recordVerificationAccess({
      verificationId: verification._id,
      admin: req.admin,
      action: `APPROVE_PROPERTY_PROOF_L${verification.level}`,
      ip: getClientIp(req)
    });
  }

  if (landlord) {
    landlord.status = USER_STATUS.APPROVED;
    landlord.rejectReason = '';
    landlord.verificationLevel = Math.max(landlord.verificationLevel || 0, newLevel);
    await landlord.save();
  }

  return res.json({
    code: 200,
    message: `Đã phê duyệt giấy tờ quyền cho thuê! Chủ trọ được nâng lên cấp L${newLevel}.`,
    data: {
      proof,
      verificationLevel: landlord?.verificationLevel || newLevel
    }
  });
};

// [POST] /admin/landlords/:id/property-proofs/:proofId/reject
module.exports.rejectPropertyProof = async (req, res) => {
  const { id, proofId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(proofId)) {
    throw new AppError(404, 'Không tìm thấy giấy tờ chứng minh quyền cho thuê!');
  }

  const proof = await PropertyProof.findOne({ _id: proofId, landlordId: id });
  if (!proof) {
    throw new AppError(404, 'Không tìm thấy giấy tờ chứng minh quyền cho thuê!');
  }

  proof.status = PROPERTY_PROOF_STATUS.REJECTED;
  proof.reviewNote =
    req.body?.reason || 'Giấy tờ mờ hoặc thông tin chủ sở hữu/địa chỉ không trùng khớp.';
  proof.reviewedBy = req.admin?._id || null;
  proof.reviewedAt = new Date();
  await proof.save();

  return res.json({
    code: 200,
    message: 'Đã từ chối giấy tờ chứng minh quyền cho thuê và gửi phản hồi cho Chủ trọ.',
    data: { proof }
  });
};
