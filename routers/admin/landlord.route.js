const express = require('express');
const router = express.Router();
const landlordController = require('../../controllers/admin/landlord.controller');

router.get('/', landlordController.index);
router.post('/approve/:id', landlordController.approve);
router.post('/reject/:id', landlordController.reject);

// Hồ sơ thẩm định KYC, xem ảnh private có audit log, chấm điểm lại & duyệt giấy tờ L2
router.get('/:id/verification', landlordController.getVerificationDetail);
router.get('/:id/verification/files/:fileKey', landlordController.getVerificationPrivateFile);
router.post('/:id/re-evaluate', landlordController.reEvaluate);
router.post('/:id/property-proofs/:proofId/approve', landlordController.approvePropertyProof);
router.post('/:id/property-proofs/:proofId/reject', landlordController.rejectPropertyProof);

module.exports = router;
