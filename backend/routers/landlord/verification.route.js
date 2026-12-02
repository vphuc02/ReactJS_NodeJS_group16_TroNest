const express = require('express');
const router = express.Router();

const verificationController = require('../../controllers/landlord/verification.controller');
const verificationValidation = require('../../validations/landlord/verification.validation');
const {
  uploadKycDocument,
  uploadPropertyProofDocs
} = require('../../middlewares/private-upload.middleware');
const { createRateLimiter } = require('../../middlewares/security.middleware');

const otpRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 10,
  message: 'Bạn yêu cầu OTP quá nhiều lần, vui lòng thử lại sau 10 phút!'
});

router.get('/', verificationController.getStatus);
router.post('/phone/send-otp', otpRateLimiter, verificationValidation.sendOtp, verificationController.sendPhoneOtp);
router.post('/phone/verify-otp', verificationValidation.verifyOtp, verificationController.verifyPhoneOtp);
router.post('/upload-doc', uploadKycDocument, verificationController.uploadDoc);
router.post('/extract-id-card', verificationController.extractIdCard);
router.post('/submit', verificationValidation.submitVerification, verificationController.submitVerification);
router.post(
  '/property-proofs',
  uploadPropertyProofDocs,
  verificationValidation.createPropertyProof,
  verificationController.createPropertyProof
);
router.get('/files/:fileKey', verificationController.getPrivateFile);

module.exports = router;
