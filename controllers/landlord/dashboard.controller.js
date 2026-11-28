const Room = require('../../models/room.model');
const LandlordVerification = require('../../models/landlord-verification.model');
const { ROOM_STATUS, VERIFICATION_DECISIONS } = require('../../configs/system.config');
const { getLandlordRoomQuota } = require('../../services/verification/landlord-scoring.service');

// [GET] /landlord/dashboard
module.exports.index = async (req, res) => {
  const landlordId = req.user._id;

  const [
    totalRooms,
    draftRooms,
    pendingRooms,
    approvedRooms,
    rejectedRooms,
    recentRooms,
    verification
  ] = await Promise.all([
    Room.countDocuments({ landlordId }),
    Room.countDocuments({ landlordId, status: ROOM_STATUS.DRAFT }),
    Room.countDocuments({ landlordId, status: ROOM_STATUS.PENDING }),
    Room.countDocuments({ landlordId, status: ROOM_STATUS.APPROVED }),
    Room.countDocuments({ landlordId, status: ROOM_STATUS.REJECTED }),
    Room.find({ landlordId }).sort({ updatedAt: -1 }).populate('categoryId', 'title').lean(),
    LandlordVerification.findOne({ userId: landlordId })
      .select('level decision riskScore ownerType phone.verifiedAt autoApprovedAt probationEndsAt submittedAt')
      .lean()
  ]);

  const quota = getLandlordRoomQuota(req.user, verification);

  return res.json({
    code: 200,
    data: {
      totalRooms,
      draftRooms,
      pendingRooms,
      approvedRooms,
      rejectedRooms,
      recentRooms,
      landlordStatus: req.user.status,
      rejectReason: req.user.rejectReason,
      verificationSummary: {
        level: quota.level,
        decision: verification?.decision || VERIFICATION_DECISIONS.UNSUBMITTED,
        riskScore: verification?.riskScore ?? null,
        ownerType: verification?.ownerType || req.user.ownerType || '',
        phoneVerified: Boolean(verification?.phone?.verifiedAt || req.user.phoneVerifiedAt),
        inProbation: quota.inProbation,
        probationEndsAt: quota.probationEndsAt,
        maxRooms: quota.maxRooms,
        canAutoApproveRooms: quota.canAutoApproveRooms,
        submittedAt: verification?.submittedAt || null
      }
    }
  });
};
