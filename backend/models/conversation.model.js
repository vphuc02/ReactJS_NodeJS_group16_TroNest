const mongoose = require('mongoose');
const { Schema } = mongoose;

const conversationSchema = new Schema(
  {
    // Cặp ID người tham gia đã sắp xếp cố định để truy vấn/unique nhất quán
    participants: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: 'User',
          required: true
        }
      ],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length === 2,
        message: 'Cuộc trò chuyện phải có đúng 2 người tham gia!'
      }
    },
    participantKey: {
      type: String,
      required: true,
      unique: true
    },
    // Ngữ cảnh bài đăng đang quan tâm (cập nhật sang bài mới nhất khi người dùng bấm nhắn tin từ một bài)
    roommatePostId: {
      type: Schema.Types.ObjectId,
      ref: 'RoommatePost',
      default: null
    },
    roomId: {
      type: Schema.Types.ObjectId,
      ref: 'Room',
      default: null
    },
    lastMessage: {
      text: { type: String, default: '' },
      senderId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
      type: { type: String, default: 'text' },
      sentAt: { type: Date, default: Date.now }
    },
    unreadCounts: {
      type: Map,
      of: Number,
      default: {}
    },
    blockedBy: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      default: []
    }
  },
  {
    timestamps: true
  }
);

conversationSchema.index({ participants: 1, updatedAt: -1 });

const Conversation = mongoose.model('Conversation', conversationSchema, 'conversations');

module.exports = Conversation;
