import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { chatApi } from '../api/chatApi';
import toast from 'react-hot-toast';

const ChatContext = createContext(null);

const resolveSocketUrl = () => {
  if (import.meta.env.VITE_API_URL !== undefined && import.meta.env.VITE_API_URL !== '') {
    return import.meta.env.VITE_API_URL;
  }
  return import.meta.env.DEV ? 'http://localhost:3000' : window.location.origin;
};

export const ChatProvider = ({ children }) => {
  const { isAuthenticated, user, token } = useAuth();
  const [socket, setSocket] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);

  // Trạng thái khung chat nhỏ (Floating Popup Widget)
  const [isWidgetOpen, setIsWidgetOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState(null);

  const refreshUnreadCount = useCallback(async () => {
    if (!isAuthenticated) {
      setUnreadCount(0);
      return;
    }
    try {
      const res = await chatApi.getUnreadCount();
      if (res.code === 200 && res.data) {
        setUnreadCount(res.data.totalUnread || 0);
      }
    } catch {
      // Ignore transient errors
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !user?._id) {
      setUnreadCount(0);
      setIsWidgetOpen(false);
      setActiveConversationId(null);
      return;
    }

    refreshUnreadCount();

    const s = io(resolveSocketUrl(), {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      ...(token ? { auth: { token } } : {})
    });

    s.on('chat:conversation_updated', (payload) => {
      refreshUnreadCount();
      if (
        payload?.message &&
        String(payload.message.senderId?._id || payload.message.senderId) !== String(user._id) &&
        !window.location.pathname.startsWith('/messages')
      ) {
        const senderName = payload.message.senderId?.fullName || 'Tin nhắn mới';
        toast(`${senderName}: ${payload.message.content || 'Đã gửi hình ảnh'}`, {
          icon: '💬',
          duration: 3500
        });
      }
    });

    s.on('chat:read', () => {
      refreshUnreadCount();
    });

    setSocket(s);

    return () => {
      s.disconnect();
      setSocket(null);
    };
  }, [isAuthenticated, user?._id, token, refreshUnreadCount]);

  const openChatWidget = useCallback((convId = null) => {
    if (convId) setActiveConversationId(convId);
    setIsWidgetOpen(true);
    setIsMinimized(false);
  }, []);

  const closeChatWidget = useCallback(() => {
    setIsWidgetOpen(false);
    setIsMinimized(false);
  }, []);

  const openChatWith = useCallback(
    async ({ recipientId, roommatePostId, roomId }) => {
      try {
        const res = await chatApi.startConversation({ recipientId, roommatePostId, roomId });
        if (res.code === 200 && res.data?.conversation?._id) {
          setActiveConversationId(res.data.conversation._id);
          setIsWidgetOpen(true);
          setIsMinimized(false);
          refreshUnreadCount();
          return res.data.conversation._id;
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Không thể mở khung chat lúc này!');
      }
      return null;
    },
    [refreshUnreadCount]
  );

  return (
    <ChatContext.Provider
      value={{
        socket,
        unreadCount,
        setUnreadCount,
        refreshUnreadCount,
        isWidgetOpen,
        isMinimized,
        setIsMinimized,
        activeConversationId,
        setActiveConversationId,
        openChatWidget,
        closeChatWidget,
        openChatWith
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};

export const useChat = () => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
};
