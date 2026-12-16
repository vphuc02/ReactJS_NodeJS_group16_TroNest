const express = require('express');
const router = express.Router();
const reviewController = require('../../controllers/client/review.controller');
const reviewValidation = require('../../validations/client/review.validation');
const { requireAuth } = require('../../middlewares/auth.middleware');
const { createRateLimiter } = require('../../middlewares/security.middleware');
const { ROLES } = require('../../configs/system.config');

const reviewRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Bạn thao tác đánh giá quá nhanh, vui lòng thử lại sau.'
});

const reviewerRoles = [ROLES.CUSTOMER, ROLES.LANDLORD];

router.get('/', reviewController.index);
router.get('/me', requireAuth(reviewerRoles), reviewController.getMine);
router.post('/', requireAuth(reviewerRoles), reviewRateLimit, reviewValidation.upsertReview, reviewController.upsertMine);
router.put('/me', requireAuth(reviewerRoles), reviewRateLimit, reviewValidation.upsertReview, reviewController.upsertMine);
router.delete('/me', requireAuth(reviewerRoles), reviewController.deleteMine);

module.exports = router;

