const express = require('express');
const router = express.Router();
const profileController = require('../../controllers/client/profile.controller');
const profileValidation = require('../../validations/client/profile.validation');
const { requireAuth } = require('../../middlewares/auth.middleware');
const { uploadAvatar, uploadCccdImage } = require('../../middlewares/upload.middleware');
const { createRateLimiter } = require('../../middlewares/security.middleware');

const cccdScanRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Bạn đã quét CCCD quá nhiều lần, vui lòng thử lại sau ít phút.'
});

// Khách hàng cần đăng nhập để xem và quản lý thông tin cá nhân
router.use(requireAuth());

router.get('/', profileController.index);
router.post('/avatar', uploadAvatar, profileController.uploadAvatarPost);
router.post('/edit', uploadAvatar, profileValidation.updateProfile, profileController.editPost);
router.post('/change-password', profileValidation.changePassword, profileController.changePasswordPost);
router.post('/send-reset-password-email', profileController.sendResetPasswordEmailPost);
router.post('/scan-cccd', cccdScanRateLimiter, uploadCccdImage, profileController.scanCccdPost);
router.patch('/cccd', profileValidation.saveCccd, profileController.saveCccdPatch);

module.exports = router;
