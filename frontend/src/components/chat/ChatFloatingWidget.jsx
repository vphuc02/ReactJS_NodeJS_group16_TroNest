import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { chatApi } from '../../api/chatApi';
import { resolveAvatar, handleAvatarError, handleRoomImageError } from '../../utils/avatar';
import { formatVndMonthly } from '../../utils/roommateLabels';
import {
  QUICK_REPLIES,
  CHAT_EMOJIS,
  formatMessageTime,
  formatConversationTime,
  formatDateDivider,
  isSameDay
} from '../../utils/chatHelpers';
import toast from 'react-hot-toast';
import {
  Send,
  X,
  Minus,
  Maximize2,
  ArrowLeft,
  Image as ImageIcon,
  MessageSquare,
  CheckCheck,
  Ban,
  ExternalLink,
  Search,
  Smile,
  ShieldCheck
} from 'lucide-react';

export const ChatFloatingWidget = () => {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  const {
    socket,
    unreadCount,
    refreshUnreadCount,
    isWidgetOpen,
    isMinimized,
    setIsMinimized,
    activeConversationId,
    setActiveConversationId,
    openChatWidget,
    closeChatWidget
  } = useChat();

  const [conversations, setConversations] = useState([]);
  const [searchConv, setSearchConv] = useState('');
  const [activeConv, setActiveConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingConvs, setLoadingConvs] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [previewImage, setPreviewImage] = useState('');

  const endRef = useRef(null);
  const typingTimerRef = useRef(null);

  const scrollBottom = () => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadConversations = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoadingConvs(true);
    try {
      const res = await chatApi.getConversations();
      if (res.code === 200 && res.data) {
        setConversations(res.data.conversations || []);
      }
    } catch {
      // Ignore silent error
    } finally {
      setLoadingConvs(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isWidgetOpen && !isMinimized && !activeConversationId) {
      loadConversations();
    }
  }, [isWidgetOpen, isMinimized, activeConversationId, loadConversations]);

  useEffect(() => {
    if (!isWidgetOpen || isMinimized || !activeConversationId) return;

    const loadMessages = async () => {
      setLoadingMsgs(true);
      try {
        const res = await chatApi.getMessages(activeConversationId);
        if (res.code === 200 && res.data) {
          setActiveConv(res.data.conversation);
          setMessages(res.data.messages || []);
          refreshUnreadCount();
          setTimeout(scrollBottom, 60);
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Không thể tải tin nhắn!');
      } finally {
        setLoadingMsgs(false);
      }
    };

    loadMessages();
  }, [isWidgetOpen, isMinimized, activeConversationId, refreshUnreadCount]);

  useEffect(() => {
    if (!socket || !isWidgetOpen) return;

    if (activeConversationId) {
      socket.emit('chat:join', activeConversationId);
    }

    const onMessage = (payload) => {
      if (!payload?.message) return;
      if (payload.conversationId === activeConversationId) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === payload.message._id)) return prev;
          return [...prev, payload.message];
        });
        setPartnerTyping(false);
        setTimeout(scrollBottom, 50);
        if (String(payload.message.senderId?._id || payload.message.senderId) !== String(user?._id)) {
          chatApi.markAsRead(activeConversationId).then(() => refreshUnreadCount()).catch(() => {});
        }
      }
      loadConversations();
    };

    const onTyping = (payload) => {
      if (payload?.conversationId === activeConversationId && String(payload.userId) !== String(user?._id)) {
        setPartnerTyping(true);
      }
    };

    const onStopTyping = (payload) => {
      if (payload?.conversationId === activeConversationId) {
        setPartnerTyping(false);
      }
    };

    const onRead = (payload) => {
      if (payload?.conversationId === activeConversationId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.readBy?.includes(payload.readerId)
              ? m
              : { ...m, readBy: [...(m.readBy || []), payload.readerId] }
          )
        );
      }
    };

    socket.on('chat:message', onMessage);
    socket.on('chat:typing', onTyping);
    socket.on('chat:stop_typing', onStopTyping);
    socket.on('chat:read', onRead);

    return () => {
      if (activeConversationId) {
        socket.emit('chat:leave', activeConversationId);
      }
      socket.off('chat:message', onMessage);
      socket.off('chat:typing', onTyping);
      socket.off('chat:stop_typing', onStopTyping);
      socket.off('chat:read', onRead);
    };
  }, [socket, isWidgetOpen, activeConversationId, user?._id, loadConversations, refreshUnreadCount]);

  const hideWidget =
    !isAuthenticated ||
    location.pathname.startsWith('/messages') ||
    location.pathname === '/login' ||
    location.pathname === '/register' ||
    location.pathname === '/admin/login';

  if (hideWidget) return null;

  const handleTypingChange = (val) => {
    setTextInput(val);
    if (!socket || !activeConversationId) return;
    socket.emit('chat:typing', activeConversationId);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      socket.emit('chat:stop_typing', activeConversationId);
    }, 1500);
  };

  const handleSendText = async (overrideText = null) => {
    const content = (overrideText !== null ? overrideText : textInput).trim();
    if (!content || !activeConversationId || sending) return;

    setSending(true);
    setShowEmojiPicker(false);
    try {
      const res = await chatApi.sendMessage(activeConversationId, { content, type: 'text' });
      if (res.code === 200 && res.data?.message) {
        if (overrideText === null) setTextInput('');
        if (socket) socket.emit('chat:stop_typing', activeConversationId);
        setMessages((prev) => {
          if (prev.some((m) => m._id === res.data.message._id)) return prev;
          return [...prev, res.data.message];
        });
        setTimeout(scrollBottom, 50);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gửi tin nhắn thất bại!');
    } finally {
      setSending(false);
    }
  };

  const handleSendImage = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !activeConversationId) return;

    const formData = new FormData();
    files.slice(0, 4).forEach((f) => formData.append('images', f));

    setUploadingImg(true);
    try {
      const uploadRes = await chatApi.uploadImages(formData);
      if (uploadRes.code === 200 && uploadRes.images?.length > 0) {
        const msgRes = await chatApi.sendMessage(activeConversationId, {
          content: '',
          attachments: uploadRes.images,
          type: 'image'
        });
        if (msgRes.code === 200 && msgRes.data?.message) {
          setMessages((prev) => [...prev, msgRes.data.message]);
          setTimeout(scrollBottom, 50);
        }
      }
    } catch {
      toast.error('Không thể gửi ảnh!');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const handleToggleBlock = async () => {
    if (!activeConversationId) return;
    try {
      const res = await chatApi.toggleBlock(activeConversationId);
      if (res.code === 200) {
        toast.success(res.message);
        const msgRes = await chatApi.getMessages(activeConversationId);
        if (msgRes.code === 200 && msgRes.data) {
          setActiveConv(msgRes.data.conversation);
        }
      }
    } catch {
      toast.error('Thao tác thất bại!');
    }
  };

  // Nút bong bóng chat góc dưới phải
  if (!isWidgetOpen) {
    return (
      <button
        type="button"
        onClick={() => openChatWidget()}
        className="hidden sm:flex fixed bottom-5 right-5 z-50 items-center gap-2.5 pl-3 pr-4 py-2.5 rounded-full bg-[#8C6239] hover:bg-[#6E4B26] text-white text-xs font-bold shadow-[0_12px_32px_rgba(140,98,57,0.42)] border-2 border-white transition-all duration-300 hover:-translate-y-0.5 cursor-pointer"
        title="Mở hộp thoại tin nhắn"
      >
        <span className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center">
          <MessageSquare className="w-3.5 h-3.5 text-white" />
        </span>
        <span>Tin nhắn</span>
        {unreadCount > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold shadow-xs animate-pulse border border-white/40">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
    );
  }

  const isChatBlocked = Boolean(activeConv?.isBlockedByMe || activeConv?.isBlockedByOther);
  const pinnedContext = activeConv?.roommatePost || activeConv?.room;
  const pinnedUrl = activeConv?.roommatePost
    ? `/roommates/detail/${activeConv.roommatePost._id}`
    : activeConv?.room
    ? `/rooms/detail/${activeConv.room._id}`
    : '';
  const filteredConvs = conversations.filter((c) =>
    (c.otherUser?.fullName || '').toLowerCase().includes(searchConv.trim().toLowerCase())
  );

  return (
    <>
      <div
        className={`fixed z-50 right-3 sm:right-5 bottom-3 sm:bottom-5 w-[calc(100vw-24px)] sm:w-[390px] bg-white rounded-[26px] border border-[#E6DFD3] shadow-[0_24px_64px_rgba(28,27,25,0.24)] overflow-hidden flex flex-col transition-all duration-200 ${
          isMinimized ? 'h-[58px]' : 'h-[76vh] sm:h-[545px]'
        }`}
      >
        {/* Header sang trọng */}
        <div
          className="px-4 py-3 bg-gradient-to-r from-[#1C1B19] via-[#28241F] to-[#1C1B19] text-white flex items-center justify-between gap-2 shrink-0 cursor-pointer border-b border-[#C59B6D]/20"
          onClick={() => isMinimized && setIsMinimized(false)}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {activeConversationId && !isMinimized && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveConversationId(null);
                  setActiveConv(null);
                  setShowEmojiPicker(false);
                }}
                className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
                title="Quay lại danh sách"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            )}

            {activeConv?.otherUser ? (
              <>
                <div className="relative shrink-0">
                  <img
                    src={resolveAvatar(activeConv.otherUser.avatar)}
                    alt=""
                    className="w-9 h-9 rounded-full object-cover border border-[#C59B6D]/60"
                    onError={handleAvatarError}
                  />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#1C1B19]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="text-[13px] font-bold block truncate">
                      {activeConv.otherUser.fullName}
                    </span>
                    {activeConv.otherUser.identity?.isVerified && (
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    )}
                  </div>
                  <span className="text-[10px] text-[#D4B48C] block">
                    {activeConv.otherUser.role === 'LANDLORD' ? 'Chủ trọ TroNest' : 'Thành viên TroNest'}
                  </span>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-full bg-[#A67C52]/25 border border-[#C59B6D]/40 flex items-center justify-center">
                  <MessageSquare className="w-4 h-4 text-[#E3C39E]" />
                </span>
                <div>
                  <span className="text-[13px] font-serif font-bold tracking-wide block leading-tight">
                    TroNest Chat
                  </span>
                  <span className="text-[10px] text-[#D4B48C] block">
                    Kết nối trực tiếp & an toàn
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            <Link
              to={activeConversationId ? `/messages?conv=${activeConversationId}` : '/messages'}
              onClick={closeChatWidget}
              className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white transition-colors"
              title="Mở toàn màn hình"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => setIsMinimized(!isMinimized)}
              className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white transition-colors cursor-pointer"
              title={isMinimized ? 'Mở rộng' : 'Thu nhỏ'}
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={closeChatWidget}
              className="w-7 h-7 rounded-full bg-rose-500/85 hover:bg-rose-600 border border-rose-300/50 flex items-center justify-center text-white transition-colors cursor-pointer"
              title="Đóng khung chat"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {!isMinimized && (
          <>
            {!activeConversationId ? (
              /* DANH SÁCH HỘI THOẠI */
              <div className="flex-1 flex flex-col bg-[#FAF7F2]/50 overflow-hidden">
                <div className="p-3 bg-white border-b border-[#EFE8DC]">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#9A9389] absolute left-3.5 top-2.5" />
                    <input
                      type="text"
                      value={searchConv}
                      onChange={(e) => setSearchConv(e.target.value)}
                      placeholder="Tìm tên người trò chuyện..."
                      className="w-full pl-9 pr-3 py-2 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] focus:bg-white focus:border-[#A67C52] outline-none text-xs text-[#1C1B19]"
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  {loadingConvs ? (
                    <div className="p-3 space-y-2.5">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="h-14 rounded-2xl bg-[#EAE2D6]/60 animate-pulse" />
                      ))}
                    </div>
                  ) : filteredConvs.length > 0 ? (
                    filteredConvs.map((c) => (
                      <button
                        key={c._id}
                        type="button"
                        onClick={() => setActiveConversationId(c._id)}
                        className={`w-full text-left p-2.5 rounded-2xl flex items-center gap-3 transition-all cursor-pointer border ${
                          c.unreadCount > 0
                            ? 'bg-white border-[#D4C2AA] shadow-2xs'
                            : 'bg-transparent border-transparent hover:bg-white hover:border-[#E6DFD3]'
                        }`}
                      >
                        <div className="relative shrink-0">
                          <img
                            src={resolveAvatar(c.otherUser?.avatar)}
                            alt=""
                            className="w-11 h-11 rounded-full object-cover border border-[#E6DFD3]"
                            onError={handleAvatarError}
                          />
                          {c.unreadCount > 0 && (
                            <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-rose-500 ring-2 ring-white" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#1C1B19] truncate">
                              {c.otherUser?.fullName || 'Thành viên'}
                            </span>
                            <span className="text-[10px] text-[#9A9389] shrink-0">
                              {formatConversationTime(c.lastMessage?.sentAt || c.updatedAt)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <p
                              className={`text-[11px] truncate m-0 ${
                                c.unreadCount > 0 ? 'font-bold text-[#1C1B19]' : 'text-[#6E6A63]'
                              }`}
                            >
                              {c.lastMessage?.text || 'Bắt đầu cuộc trò chuyện'}
                            </p>
                            {c.unreadCount > 0 && (
                              <span className="px-1.5 py-0.2 rounded-full bg-[#8C6239] text-white text-[10px] font-bold shrink-0">
                                {c.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    ))
                  ) : (
                    <div className="py-14 px-6 text-center text-xs text-[#6E6A63] space-y-2.5">
                      <div className="w-12 h-12 rounded-full bg-[#F5EFE6] text-[#A67C52] flex items-center justify-center mx-auto">
                        <MessageSquare className="w-5 h-5" />
                      </div>
                      <p className="font-bold text-[#1C1B19] m-0">Chưa có cuộc trò chuyện nào</p>
                      <p className="text-[11px] text-[#9A9389] m-0 leading-relaxed">
                        Hãy bấm "Nhắn tin" tại trang bài tìm bạn ghép hoặc chi tiết phòng để trao đổi ngay.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* KHUNG CHAT CHI TIẾT */
              <>
                {/* Thẻ ngữ cảnh bài đang hỏi */}
                <div className="px-3 py-2 bg-[#FAF7F2] border-b border-[#E6DFD3] flex items-center justify-between gap-2 shrink-0">
                  {pinnedContext ? (
                    <Link
                      to={pinnedUrl}
                      className="flex items-center gap-2.5 min-w-0 no-underline text-xs group flex-1 bg-white px-2.5 py-1.5 rounded-xl border border-[#E6DFD3]/80 hover:border-[#A67C52] transition-colors"
                    >
                      <img
                        src={pinnedContext.thumbnail || '/client/assets/images/product-1.jpg'}
                        alt=""
                        className="w-8 h-8 rounded-lg object-cover shrink-0"
                        onError={handleRoomImageError}
                      />
                      <div className="min-w-0 flex-1">
                        <span className="text-[9px] uppercase tracking-wider font-bold text-[#A67C52] block leading-none mb-0.5">
                          Đang trao đổi về
                        </span>
                        <span className="font-bold text-[#1C1B19] group-hover:text-[#8C6239] truncate block text-[11px]">
                          {pinnedContext.title}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-[#8C6239] shrink-0">
                        {activeConv?.roommatePost
                          ? formatVndMonthly(pinnedContext.rentPerPerson)
                          : `${(pinnedContext.price || 0).toLocaleString('vi-VN')}đ`}
                      </span>
                      <ExternalLink className="w-3 h-3 text-[#8C6239] shrink-0" />
                    </Link>
                  ) : (
                    <span className="text-[11px] text-[#6E6A63]">Trao đổi trực tiếp trên TroNest</span>
                  )}

                  <button
                    type="button"
                    onClick={handleToggleBlock}
                    className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                      activeConv?.isBlockedByMe
                        ? 'border-emerald-300 bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        : 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                    }`}
                    title={activeConv?.isBlockedByMe ? 'Bỏ chặn cuộc trò chuyện' : 'Chặn người này'}
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>{activeConv?.isBlockedByMe ? 'Mở chặn' : 'Chặn'}</span>
                  </button>
                </div>

                {/* Luồng tin nhắn */}
                <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5 bg-[#FBF9F5]">
                  {loadingMsgs ? (
                    <div className="space-y-3 py-6">
                      <div className="h-9 w-2/3 bg-[#EFE8DC] rounded-2xl animate-pulse" />
                      <div className="h-9 w-1/2 bg-[#E6D6C3] rounded-2xl ml-auto animate-pulse" />
                    </div>
                  ) : (
                    messages.map((msg, idx) => {
                      const isMine = String(msg.senderId?._id || msg.senderId) === String(user?._id);
                      const isLastMine = isMine && idx === messages.length - 1;
                      const readByOther =
                        isLastMine &&
                        (msg.readBy || []).some((rid) => String(rid) !== String(user?._id));
                      const showDateDivider =
                        idx === 0 || !isSameDay(messages[idx - 1].createdAt, msg.createdAt);

                      return (
                        <React.Fragment key={msg._id}>
                          {showDateDivider && (
                            <div className="flex items-center justify-center my-2">
                              <span className="px-2.5 py-0.5 rounded-full bg-[#EFE8DC]/80 text-[10px] font-semibold text-[#6E6A63]">
                                {formatDateDivider(msg.createdAt)}
                              </span>
                            </div>
                          )}

                          <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                            {msg.type === 'post_card' && msg.postContext?.title && (
                              <Link
                                to={
                                  msg.postContext.roommatePostId
                                    ? `/roommates/detail/${msg.postContext.roommatePostId}`
                                    : `/rooms/detail/${msg.postContext.roomId}`
                                }
                                className="mb-1.5 max-w-[85%] rounded-2xl border border-[#E6DFD3] bg-white p-2.5 flex items-center gap-2.5 no-underline shadow-2xs hover:border-[#A67C52] transition-all"
                              >
                                <img
                                  src={msg.postContext.thumbnail || '/client/assets/images/product-1.jpg'}
                                  alt=""
                                  className="w-11 h-11 rounded-xl object-cover shrink-0"
                                  onError={handleRoomImageError}
                                />
                                <div className="min-w-0 text-[11px]">
                                  <span className="text-[9px] font-bold uppercase text-[#A67C52] block">
                                    {msg.postContext.roommatePostId ? 'Bài ghép trọ' : 'Phòng trọ'}
                                  </span>
                                  <strong className="text-[#1C1B19] line-clamp-1 block">
                                    {msg.postContext.title}
                                  </strong>
                                  <span className="text-[#8C6239] font-bold">
                                    {(msg.postContext.price || 0).toLocaleString('vi-VN')} đ/tháng
                                  </span>
                                </div>
                              </Link>
                            )}

                            {msg.attachments?.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mb-1 max-w-[82%]">
                                {msg.attachments.map((imgUrl, i) => (
                                  <img
                                    key={i}
                                    src={imgUrl}
                                    alt="Ảnh gửi kèm"
                                    onClick={() => setPreviewImage(imgUrl)}
                                    className="max-h-44 rounded-2xl object-cover border border-[#E6DFD3] shadow-2xs cursor-zoom-in hover:opacity-95"
                                    onError={handleRoomImageError}
                                  />
                                ))}
                              </div>
                            )}

                            {msg.content && (
                              <div className={`flex items-end gap-1.5 max-w-[84%] ${isMine ? 'flex-row-reverse' : ''}`}>
                                {!isMine && (
                                  <img
                                    src={resolveAvatar(activeConv?.otherUser?.avatar)}
                                    alt=""
                                    className="w-6 h-6 rounded-full object-cover border border-[#E6DFD3] shrink-0 mb-0.5"
                                    onError={handleAvatarError}
                                  />
                                )}
                                <div
                                  className={`px-3.5 py-2 rounded-2xl text-xs leading-relaxed break-words ${
                                    isMine
                                      ? 'bg-gradient-to-br from-[#9B7045] to-[#7B542E] text-white rounded-br-xs shadow-xs'
                                      : 'bg-white border border-[#E6DFD3] text-[#1C1B19] rounded-bl-xs shadow-[0_2px_8px_rgba(28,27,25,0.04)]'
                                  }`}
                                >
                                  {msg.content}
                                </div>
                              </div>
                            )}

                            <div className="flex items-center gap-1 mt-0.5 text-[9.5px] text-[#9A9389] px-1">
                              <span>{formatMessageTime(msg.createdAt)}</span>
                              {readByOther && (
                                <span className="inline-flex items-center gap-0.5 text-emerald-600 font-semibold">
                                  <CheckCheck className="w-3 h-3" />
                                  Đã xem
                                </span>
                              )}
                            </div>
                          </div>
                        </React.Fragment>
                      );
                    })
                  )}

                  {partnerTyping && (
                    <div className="flex items-center gap-1.5 px-2 py-1">
                      <div className="bg-white border border-[#E6DFD3] px-3 py-2 rounded-2xl rounded-bl-xs flex items-center gap-1 shadow-2xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#A67C52] animate-bounce" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#A67C52] animate-bounce [animation-delay:0.15s]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#A67C52] animate-bounce [animation-delay:0.3s]" />
                      </div>
                    </div>
                  )}
                  <div ref={endRef} />
                </div>

                {/* Ô nhập tin nhắn */}
                {isChatBlocked ? (
                  <div className="p-3 border-t border-[#E6DFD3] bg-rose-50 text-center text-[11px] text-rose-700 font-semibold">
                    {activeConv?.isBlockedByMe
                      ? 'Bạn đã chặn người này. Nhấn biểu tượng chặn ở trên để mở lại.'
                      : 'Cuộc trò chuyện đang bị chặn.'}
                  </div>
                ) : (
                  <div className="relative p-2.5 border-t border-[#E6DFD3] bg-white space-y-2 shrink-0">
                    {/* Emoji Picker Popover */}
                    {showEmojiPicker && (
                      <div className="absolute bottom-full left-3 mb-2 p-2 rounded-2xl bg-white border border-[#E6DFD3] shadow-lg flex items-center gap-1 flex-wrap max-w-[230px] z-20">
                        {CHAT_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => setTextInput((prev) => prev + em)}
                            className="w-8 h-8 rounded-xl hover:bg-[#FAF7F2] text-base flex items-center justify-center cursor-pointer"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Quick replies */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                      {QUICK_REPLIES.map((qr, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => handleSendText(qr)}
                          className="px-3 py-1 rounded-full bg-[#F5EFE6] hover:bg-[#8C6239] text-[#5C3D1E] hover:text-white border border-[#C59B6D]/60 text-[10.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
                        >
                          {qr}
                        </button>
                      ))}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSendText();
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <label
                        className="w-9 h-9 rounded-full bg-[#F5EFE6] hover:bg-[#8C6239] text-[#5C3D1E] hover:text-white border border-[#C59B6D]/60 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                        title="Gửi ảnh"
                      >
                        <ImageIcon className="w-4 h-4" />
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={handleSendImage}
                          className="hidden"
                          disabled={uploadingImg}
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => setShowEmojiPicker((p) => !p)}
                        className={`w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
                          showEmojiPicker
                            ? 'bg-[#8C6239] text-white border-[#8C6239]'
                            : 'bg-[#F5EFE6] hover:bg-[#8C6239] text-[#5C3D1E] hover:text-white border-[#C59B6D]/60'
                        }`}
                        title="Biểu tượng cảm xúc"
                      >
                        <Smile className="w-4 h-4" />
                      </button>

                      <input
                        type="text"
                        value={textInput}
                        onChange={(e) => handleTypingChange(e.target.value)}
                        placeholder="Nhập tin nhắn..."
                        className="flex-1 px-3.5 py-2 rounded-full bg-[#FAF7F2] border border-[#D4C2AA] focus:bg-white focus:border-[#8C6239] outline-none text-xs text-[#1C1B19]"
                      />

                      <button
                        type="submit"
                        disabled={sending || !textInput.trim()}
                        className="w-9 h-9 rounded-full bg-[#8C6239] hover:bg-[#6E4B26] disabled:bg-slate-200 disabled:text-slate-400 text-white flex items-center justify-center cursor-pointer disabled:cursor-not-allowed shrink-0 shadow-xs transition-all"
                        title="Gửi tin nhắn"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      {/* Modal phóng to ảnh khi click trong chat */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewImage('')}
        >
          <button
            type="button"
            onClick={() => setPreviewImage('')}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={previewImage}
            alt="Phóng to"
            className="max-w-full max-h-[88vh] rounded-2xl shadow-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
};
