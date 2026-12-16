const express = require('express');
const router = express.Router();
const reviewController = require('../../controllers/admin/review.controller');
const reviewValidation = require('../../validations/admin/review.validation');

router.get('/', reviewController.index);
router.post('/approve/:id', reviewController.approvePost);
router.post('/reject/:id', reviewValidation.rejectReview, reviewController.rejectPost);
router.patch('/feature/:id', reviewValidation.toggleFeature, reviewController.toggleFeature);
router.post('/delete/:id', reviewController.deletePost);
router.delete('/delete/:id', reviewController.deletePost);
router.delete('/:id', reviewController.deletePost);

module.exports = router;

