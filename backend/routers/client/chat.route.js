const express = require('express');
const router = express.Router();
const chatController = require('../../controllers/client/chat.controller');
const chatValidation = require('../../validations/client/chat.validation');
const { requireAuth } = require('../../middlewares/auth.middleware');
const { uploadRoomImages } = require('../../middlewares/upload.middleware');

router.use(requireAuth());

router.get('/unread-count', chatController.unreadCount);
router.get('/conversations', chatController.listConversations);
router.post('/conversations/start', chatValidation.startConversation, chatController.startConversation);
router.get('/conversations/:id/messages', chatController.getMessages);
router.post('/conversations/:id/messages', chatValidation.sendMessage, chatController.sendMessage);
router.patch('/conversations/:id/read', chatController.markAsRead);
router.post('/conversations/:id/block', chatController.toggleBlock);
router.post('/upload-images', uploadRoomImages, chatController.uploadImages);

module.exports = router;
