import api from './client';

export const chatApi = {
  getUnreadCount: async () => {
    const res = await api.get('/chat/unread-count');
    return res.data;
  },

  getConversations: async () => {
    const res = await api.get('/chat/conversations');
    return res.data;
  },

  startConversation: async ({ recipientId, roommatePostId, roomId }) => {
    const res = await api.post('/chat/conversations/start', {
      recipientId,
      roommatePostId: roommatePostId || undefined,
      roomId: roomId || undefined
    });
    return res.data;
  },

  getMessages: async (conversationId) => {
    const res = await api.get(`/chat/conversations/${conversationId}/messages`);
    return res.data;
  },

  sendMessage: async (conversationId, payload) => {
    const res = await api.post(`/chat/conversations/${conversationId}/messages`, payload);
    return res.data;
  },

  markAsRead: async (conversationId) => {
    const res = await api.patch(`/chat/conversations/${conversationId}/read`);
    return res.data;
  },

  toggleBlock: async (conversationId) => {
    const res = await api.post(`/chat/conversations/${conversationId}/block`);
    return res.data;
  },

  uploadImages: async (formData) => {
    const res = await api.post('/chat/upload-images', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return res.data;
  }
};
