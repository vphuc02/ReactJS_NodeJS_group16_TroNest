const express = require('express');
const router = express.Router();
const roommateController = require('../../controllers/client/roommate.controller');
const roommateValidation = require('../../validations/client/roommate.validation');
const { uploadRoomImages } = require('../../middlewares/upload.middleware');
const { requireAuth } = require('../../middlewares/auth.middleware');
const { ROLES } = require('../../configs/system.config');

const authorAuth = requireAuth([ROLES.CUSTOMER, ROLES.LANDLORD, ROLES.ADMIN]);

// Public routes
router.get('/', roommateController.index);
router.get('/detail/:id', roommateController.detail);

// Author management routes (Khách hàng & Chủ trọ)
router.get('/form-options', authorAuth, roommateController.formOptions);
router.get('/my-posts', authorAuth, roommateController.myPosts);
router.post('/create', authorAuth, roommateValidation.upsertPost, roommateController.createPost);
router.get('/edit/:id', authorAuth, roommateController.editGet);
router.post('/edit/:id', authorAuth, roommateValidation.upsertPost, roommateController.editPost);
router.put('/edit/:id', authorAuth, roommateValidation.upsertPost, roommateController.editPost);
router.post('/submit/:id', authorAuth, roommateController.submitPost);
router.patch('/close/:id', authorAuth, roommateController.closePost);
router.delete('/delete/:id', authorAuth, roommateController.deletePost);
router.post('/upload-images', authorAuth, uploadRoomImages, roommateController.uploadImages);

module.exports = router;
