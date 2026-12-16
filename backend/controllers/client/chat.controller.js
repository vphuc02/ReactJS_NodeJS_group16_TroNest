const mongoose = require('mongoose');
const Conversation = require('../../models/conversation.model');
const Message = require('../../models/message.model');
const User = require('../../models/user.model');
const RoommatePost = require('../../models/roommate-post.model');
const Room = require('../../models/room.model');
const { USER_STATUS } = require('../../configs/system.config');
const { AppError } = require('../../helpers/error.helper');
const { isSafeStoredImagePath } = require('../../helpers/security.helper');
const { getIO } = require('../../services/socket/chat.socket');

const getUnreadValue = (unreadCounts, userId) => {
  const uid = String(userId);
  if (!unreadCounts) return 0;
  if (typeof unreadCounts.get === 'function') {
    return Number(unreadCounts.get(uid) || 0);
  }
  return Number(unreadCounts[uid] || 0);
};

const formatConversationForUser = (conv, viewerId) => {
  const obj = typeof conv.toObject === 'function' ? conv.toObject() : { ...conv };
  const uid = String(viewerId);
  const otherUser = (obj.participants || []).find((p) => String(p._id || p) !== uid) || null;
  const blockedIds = (obj.blockedBy || []).map((b) => String(b));

  return {
    _id: obj._id,
    otherUser,
    roommatePost: obj.roommatePostId || null,
    room: obj.roomId || null,
    lastMessage: obj.lastMessage || null,
    unreadCount: getUnreadValue(obj.unreadCounts, uid),
    isBlockedByMe: blockedIds.includes(uid),
    isBlockedByOther: blockedIds.some((id) => id !== uid),
    updatedAt: obj.updatedAt
  };
};

// [GET] /chat/unread-count
module.exports.unreadCount = async (req, res) => {
  const uid = String(req.user._id);
  const convs = await Conversation.find({ participants: req.user._id })
    .select('unreadCounts')
    .lean();

  const totalUnread = convs.reduce((sum, c) => sum + getUnreadValue(c.unreadCounts, uid), 0);

  return res.json({
    code: 200,
    data: { totalUnread }
  });
};

// [GET] /chat/conversations
module.exports.listConversations = async (req, res) => {
  const convs = await Conversation.find({ participants: req.user._id })
    .sort({ 'lastMessage.sentAt': -1, updatedAt: -1 })
    .populate('participants', 'fullName avatar role identity.isVerified isBlocked')
    .populate('roommatePostId', 'title rentPerPerson thumbnail address ward district province status')
    .populate('roomId', 'title price thumbnail address district province status')
    .lean();

  const formatted = convs.map((c) => formatConversationForUser(c, req.user._id));
  const totalUnread = formatted.reduce((sum, c) => sum + (c.unreadCount || 0), 0);

  return res.json({
    code: 200,
    data: {
      conversations: formatted,
      totalUnread
    }
  });
};

// [POST] /chat/conversations/start
module.exports.startConversation = async (req, res) => {
  const { recipientId, roommatePostId, roomId } = req.body;
  const senderId = String(req.user._id);

  if (senderId === String(recipientId)) {
    throw new AppError(400, 'Bạn không thể tự nhắn tin cho chính mình!');
  }

  const recipient = await User.findById(recipientId)
    .select('_id fullName avatar role status isBlocked')
    .lean();
  if (!recipient || recipient.isBlocked || recipient.status === USER_STATUS.INACTIVE) {
    throw new AppError(404, 'Người dùng này hiện không khả dụng để nhận tin nhắn!');
  }

  let contextCard = null;
  if (roommatePostId) {
    const post = await RoommatePost.findById(roommatePostId)
      .select('title rentPerPerson thumbnail address ward district province')
      .lean();
    if (post) {
      contextCard = {
        roommatePostId: post._id,
        title: post.title,
        price: post.rentPerPerson || 0,
        thumbnail: post.thumbnail || '',
        address: [post.address, post.ward, post.district, post.province].filter(Boolean).join(', ')
      };
    }
  } else if (roomId) {
    const room = await Room.findById(roomId)
      .select('title price thumbnail address ward district province')
      .lean();
    if (room) {
      contextCard = {
        roomId: room._id,
        title: room.title,
        price: room.price || 0,
        thumbnail: room.thumbnail || '',
        address: [room.address, room.ward, room.district, room.province].filter(Boolean).join(', ')
      };
    }
  }

  const sortedPair = [senderId, String(recipient._id)].sort();
  const participantKey = sortedPair.join('_');

  let conversation = await Conversation.findOne({ participantKey });
  let shouldInsertContextCard = false;

  if (!conversation) {
    conversation = new Conversation({
      participants: sortedPair,
      participantKey,
      roommatePostId: contextCard?.roommatePostId || null,
      roomId: contextCard?.roomId || null,
      lastMessage: {
        text: contextCard ? `Đang quan tâm: ${contextCard.title}` : 'Bắt đầu cuộc trò chuyện',
        senderId: req.user._id,
        type: contextCard ? 'post_card' : 'system',
        sentAt: new Date()
      },
      unreadCounts: {
        [senderId]: 0,
        [String(recipient._id)]: contextCard ? 1 : 0
      }
    });
    await conversation.save();
    shouldInsertContextCard = Boolean(contextCard);
  } else if (contextCard) {
    const prevPostId = conversation.roommatePostId ? String(conversation.roommatePostId) : '';
    const prevRoomId = conversation.roomId ? String(conversation.roomId) : '';
    const nextPostId = contextCard.roommatePostId ? String(contextCard.roommatePostId) : '';
    const nextRoomId = contextCard.roomId ? String(contextCard.roomId) : '';

    if ((nextPostId && nextPostId !== prevPostId) || (nextRoomId && nextRoomId !== prevRoomId)) {
      if (nextPostId) conversation.roommatePostId = contextCard.roommatePostId;
      if (nextRoomId) conversation.roomId = contextCard.roomId;
      await conversation.save();
      shouldInsertContextCard = true;
    }
  }

  if (shouldInsertContextCard && contextCard) {
    const cardMsg = await Message.create({
      conversationId: conversation._id,
      senderId: req.user._id,
      type: 'post_card',
      content: `Xin chào! Mình đang quan tâm đến "${contextCard.title}".`,
      postContext: contextCard,
      readBy: [req.user._id]
    });

    conversation.lastMessage = {
      text: cardMsg.content,
      senderId: req.user._id,
      type: 'post_card',
      sentAt: cardMsg.createdAt
    };
    const currentRecipientUnread = getUnreadValue(conversation.unreadCounts, recipient._id);
    conversation.unreadCounts.set(String(recipient._id), currentRecipientUnread + 1);
    await conversation.save();
  }

  const populated = await Conversation.findById(conversation._id)
    .populate('participants', 'fullName avatar role identity.isVerified isBlocked')
    .populate('roommatePostId', 'title rentPerPerson thumbnail address ward district province status')
    .populate('roomId', 'title price thumbnail address district province status')
    .lean();

  const io = getIO();
  if (io) {
    io.to(`user:${recipient._id}`).emit('chat:conversation_updated', {
      conversationId: String(conversation._id)
    });
  }

  return res.json({
    code: 200,
    data: {
      conversation: formatConversationForUser(populated, req.user._id)
    }
  });
};

// [GET] /chat/conversations/:id/messages
module.exports.getMessages = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Cuộc trò chuyện không tồn tại!');
  }

  const conversation = await Conversation.findOne({
    _id: id,
    participants: req.user._id
  })
    .populate('participants', 'fullName avatar role identity.isVerified isBlocked')
    .populate('roommatePostId', 'title rentPerPerson thumbnail address ward district province status')
    .populate('roomId', 'title price thumbnail address district province status');

  if (!conversation) {
    throw new AppError(404, 'Cuộc trò chuyện không tồn tại hoặc bạn không có quyền truy cập!');
  }

  const messages = await Message.find({ conversationId: conversation._id })
    .sort({ createdAt: 1 })
    .limit(200)
    .populate('senderId', 'fullName avatar role')
    .lean();

  // Đánh dấu đã đọc khi mở khung chat
  const uid = String(req.user._id);
  const hadUnread = getUnreadValue(conversation.unreadCounts, uid) > 0;
  if (hadUnread) {
    conversation.unreadCounts.set(uid, 0);
    await conversation.save();
  }

  await Message.updateMany(
    {
      conversationId: conversation._id,
      senderId: { $ne: req.user._id },
      readBy: { $ne: req.user._id }
    },
    { $addToSet: { readBy: req.user._id } }
  );

  const io = getIO();
  if (io) {
    const otherUser = (conversation.participants || []).find((p) => String(p._id) !== uid);
    if (otherUser) {
      io.to(`user:${otherUser._id}`).emit('chat:read', {
        conversationId: String(conversation._id),
        readerId: uid
      });
    }
  }

  return res.json({
    code: 200,
    data: {
      conversation: formatConversationForUser(conversation, req.user._id),
      messages
    }
  });
};

// [POST] /chat/conversations/:id/messages
module.exports.sendMessage = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Cuộc trò chuyện không tồn tại!');
  }

  const conversation = await Conversation.findOne({
    _id: id,
    participants: req.user._id
  });

  if (!conversation) {
    throw new AppError(404, 'Cuộc trò chuyện không tồn tại hoặc bạn không có quyền truy cập!');
  }

  if (Array.isArray(conversation.blockedBy) && conversation.blockedBy.length > 0) {
    throw new AppError(403, 'Không thể gửi tin nhắn vì cuộc trò chuyện này đã bị chặn!');
  }

  const attachments = (req.body.attachments || []).filter(isSafeStoredImagePath).slice(0, 4);
  const content = (req.body.content || '').trim();
  const msgType = attachments.length > 0 && !content ? 'image' : req.body.type || 'text';

  if (!content && attachments.length === 0) {
    throw new AppError(400, 'Vui lòng nhập nội dung tin nhắn hoặc chọn hình ảnh hợp lệ!');
  }

  const newMessage = await Message.create({
    conversationId: conversation._id,
    senderId: req.user._id,
    type: msgType,
    content,
    attachments,
    readBy: [req.user._id]
  });

  const senderId = String(req.user._id);
  const recipientId = String(
    (conversation.participants || []).find((p) => String(p) !== senderId) || ''
  );

  const previewText = content || (attachments.length > 0 ? '[Đã gửi hình ảnh]' : '');
  conversation.lastMessage = {
    text: previewText,
    senderId: req.user._id,
    type: msgType,
    sentAt: newMessage.createdAt
  };
  if (recipientId) {
    const prevUnread = getUnreadValue(conversation.unreadCounts, recipientId);
    conversation.unreadCounts.set(recipientId, prevUnread + 1);
  }
  conversation.unreadCounts.set(senderId, 0);
  await conversation.save();

  const populatedMsg = await Message.findById(newMessage._id)
    .populate('senderId', 'fullName avatar role')
    .lean();

  const io = getIO();
  if (io) {
    io.to(`conv:${conversation._id}`).emit('chat:message', {
      conversationId: String(conversation._id),
      message: populatedMsg
    });
    if (recipientId) {
      io.to(`user:${recipientId}`).emit('chat:conversation_updated', {
        conversationId: String(conversation._id),
        message: populatedMsg
      });
    }
    io.to(`user:${senderId}`).emit('chat:conversation_updated', {
      conversationId: String(conversation._id),
      message: populatedMsg
    });
  }

  return res.json({
    code: 200,
    data: {
      message: populatedMsg
    }
  });
};

// [PATCH] /chat/conversations/:id/read
module.exports.markAsRead = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Cuộc trò chuyện không tồn tại!');
  }

  const conversation = await Conversation.findOne({
    _id: id,
    participants: req.user._id
  });
  if (!conversation) {
    throw new AppError(404, 'Cuộc trò chuyện không tồn tại!');
  }

  const uid = String(req.user._id);
  conversation.unreadCounts.set(uid, 0);
  await conversation.save();

  await Message.updateMany(
    {
      conversationId: conversation._id,
      senderId: { $ne: req.user._id },
      readBy: { $ne: req.user._id }
    },
    { $addToSet: { readBy: req.user._id } }
  );

  return res.json({ code: 200, message: 'Đã đánh dấu đã đọc!' });
};

// [POST] /chat/conversations/:id/block
module.exports.toggleBlock = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(404, 'Cuộc trò chuyện không tồn tại!');
  }

  const conversation = await Conversation.findOne({
    _id: id,
    participants: req.user._id
  });
  if (!conversation) {
    throw new AppError(404, 'Cuộc trò chuyện không tồn tại!');
  }

  const uid = String(req.user._id);
  const alreadyBlocked = (conversation.blockedBy || []).some((b) => String(b) === uid);

  if (alreadyBlocked) {
    conversation.blockedBy = (conversation.blockedBy || []).filter((b) => String(b) !== uid);
  } else {
    conversation.blockedBy.push(req.user._id);
  }
  await conversation.save();

  const io = getIO();
  if (io) {
    for (const p of conversation.participants) {
      io.to(`user:${p}`).emit('chat:conversation_updated', {
        conversationId: String(conversation._id)
      });
    }
  }

  return res.json({
    code: 200,
    message: alreadyBlocked ? 'Đã bỏ chặn cuộc trò chuyện!' : 'Đã chặn nhắn tin trong cuộc trò chuyện này!',
    data: { isBlockedByMe: !alreadyBlocked }
  });
};

// [POST] /chat/upload-images
module.exports.uploadImages = async (req, res) => {
  const files = req.files || [];
  return res.json({
    code: 200,
    message: 'Tải lên hình ảnh thành công!',
    images: files.map((file) => file.path)
  });
};
