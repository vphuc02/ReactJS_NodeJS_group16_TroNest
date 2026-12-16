const mongoose = require('mongoose');
const { Schema } = mongoose;

const messageSchema = new Schema(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    type: {
      type: String,
      enum: ['text', 'image', 'post_card', 'system'],
      default: 'text'
    },
    content: {
      type: String,
      trim: true,
      default: ''
    },
    attachments: {
      type: [String],
      default: []
    },
    postContext: {
      roommatePostId: { type: Schema.Types.ObjectId, ref: 'RoommatePost', default: null },
      roomId: { type: Schema.Types.ObjectId, ref: 'Room', default: null },
      title: { type: String, default: '' },
      price: { type: Number, default: 0 },
      thumbnail: { type: String, default: '' },
      address: { type: String, default: '' }
    },
    readBy: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      default: []
    }
  },
  {
    timestamps: true
  }
);

messageSchema.index({ conversationId: 1, createdAt: 1 });

const Message = mongoose.model('Message', messageSchema, 'messages');

module.exports = Message;
