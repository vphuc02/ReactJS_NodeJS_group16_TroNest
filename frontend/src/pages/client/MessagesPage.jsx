import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { chatApi } from '../../api/chatApi';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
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
  Image as ImageIcon,
  Search,
  ArrowLeft,
  ShieldAlert,
  Ban,
  CheckCheck,
  MessageSquare,
  ExternalLink,
  Smile,
  ShieldCheck,
  X
} from 'lucide-react';

export const MessagesPage = () => {
  const { user } = useAuth();
  const { socket, refreshUnreadCount } = useChat();
  const [searchParams, setSearchParams] = useSearchParams();

  const selectedConvId = searchParams.get('conv') || '';
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  const [textInput, setTextInput] = useState('');
  const [searchConv, setSearchConv] = useState('');
  const [convFilter, setConvFilter] = useState('all'); // 'all' | 'unread'
  const [sending, setSending] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [previewImage, setPreviewImage] = useState('');

  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const fetchConversations = useCallback(async () => {
    try {
      const res = await chatApi.getConversations();
      if (res.code === 200 && res.data) {
        setConversations(res.data.conversations || []);
      }
    } catch {
      // Ignore silent background refresh failures
    } finally {
      setLoadingConvs(false);
    }
  }, []);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  useEffect(() => {
    if (!selectedConvId) {
      setActiveConv(null);
      setMessages([]);
      return;
    }

    const loadMessages = async () => {
      setLoadingMsgs(true);
      try {
        const res = await chatApi.getMessages(selectedConvId);
        if (res.code === 200 && res.data) {
          setActiveConv(res.data.conversation);
          setMessages(res.data.messages || []);
          setConversations((prev) =>
            prev.map((c) => (c._id === selectedConvId ? { ...c, unreadCount: 0 } : c))
          );
          refreshUnreadCount();
          setTimeout(scrollToBottom, 80);
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Không thể tải tin nhắn!');
      } finally {
        setLoadingMsgs(false);
      }
    };

    loadMessages();
  }, [selectedConvId, refreshUnreadCount]);

  useEffect(() => {
    if (!socket) return;

    if (selectedConvId) {
      socket.emit('chat:join', selectedConvId);
    }

    const handleIncomingMessage = (payload) => {
      if (!payload?.message) return;
      if (payload.conversationId === selectedConvId) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === payload.message._id)) return prev;
          return [...prev, payload.message];
        });
        setPartnerTyping(false);
        setTimeout(scrollToBottom, 60);
        if (String(payload.message.senderId?._id || payload.message.senderId) !== String(user?._id)) {
          chatApi.markAsRead(selectedConvId).then(() => refreshUnreadCount()).catch(() => {});
        }
      }
      fetchConversations();
    };

    const handleConvUpdated = () => {
      fetchConversations();
    };

    const handleTyping = (payload) => {
      if (payload?.conversationId === selectedConvId && String(payload.userId) !== String(user?._id)) {
        setPartnerTyping(true);
      }
    };

    const handleStopTyping = (payload) => {
      if (payload?.conversationId === selectedConvId) {
        setPartnerTyping(false);
      }
    };

    const handleRead = (payload) => {
      if (payload?.conversationId === selectedConvId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.readBy?.includes(payload.readerId)
              ? m
              : { ...m, readBy: [...(m.readBy || []), payload.readerId] }
          )
        );
      }
    };

    socket.on('chat:message', handleIncomingMessage);
    socket.on('chat:conversation_updated', handleConvUpdated);
    socket.on('chat:typing', handleTyping);
    socket.on('chat:stop_typing', handleStopTyping);
    socket.on('chat:read', handleRead);

    return () => {
      if (selectedConvId) {
        socket.emit('chat:leave', selectedConvId);
      }
      socket.off('chat:message', handleIncomingMessage);
      socket.off('chat:conversation_updated', handleConvUpdated);
      socket.off('chat:typing', handleTyping);
      socket.off('chat:stop_typing', handleStopTyping);
      socket.off('chat:read', handleRead);
    };
  }, [socket, selectedConvId, user?._id, fetchConversations, refreshUnreadCount]);

  const handleSelectConversation = (convId) => {
    setSearchParams({ conv: convId });
    setShowEmojiPicker(false);
  };

  const handleInputChange = (val) => {
    setTextInput(val);
    if (!socket || !selectedConvId) return;
    socket.emit('chat:typing', selectedConvId);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('chat:stop_typing', selectedConvId);
    }, 1500);
  };

  const handleSendText = async (overrideText = null) => {
    const content = (overrideText !== null ? overrideText : textInput).trim();
    if (!content || !selectedConvId || sending) return;

    setSending(true);
    setShowEmojiPicker(false);
    try {
      const res = await chatApi.sendMessage(selectedConvId, { content, type: 'text' });
      if (res.code === 200 && res.data?.message) {
        if (overrideText === null) setTextInput('');
        if (socket) socket.emit('chat:stop_typing', selectedConvId);
        setMessages((prev) => {
          if (prev.some((m) => m._id === res.data.message._id)) return prev;
          return [...prev, res.data.message];
        });
        fetchConversations();
        setTimeout(scrollToBottom, 50);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gửi tin nhắn thất bại!');
    } finally {
      setSending(false);
    }
  };

  const handleSendImage = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !selectedConvId) return;

    const formData = new FormData();
    files.slice(0, 4).forEach((f) => formData.append('images', f));

    setUploadingImg(true);
    try {
      const uploadRes = await chatApi.uploadImages(formData);
      if (uploadRes.code === 200 && uploadRes.images?.length > 0) {
        const msgRes = await chatApi.sendMessage(selectedConvId, {
          content: '',
          attachments: uploadRes.images,
          type: 'image'
        });
        if (msgRes.code === 200 && msgRes.data?.message) {
          setMessages((prev) => [...prev, msgRes.data.message]);
          fetchConversations();
          setTimeout(scrollToBottom, 50);
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể gửi ảnh!');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const handleToggleBlock = async () => {
    if (!selectedConvId) return;
    try {
      const res = await chatApi.toggleBlock(selectedConvId);
      if (res.code === 200) {
        toast.success(res.message);
        const msgRes = await chatApi.getMessages(selectedConvId);
        if (msgRes.code === 200 && msgRes.data) {
          setActiveConv(msgRes.data.conversation);
        }
        fetchConversations();
      }
    } catch {
      toast.error('Thao tác thất bại!');
    }
  };

  const filteredConvs = conversations.filter((c) => {
    const matchesSearch = (c.otherUser?.fullName || '')
      .toLowerCase()
      .includes(searchConv.trim().toLowerCase());
    if (!matchesSearch) return false;
    if (convFilter === 'unread') return (c.unreadCount || 0) > 0;
    return true;
  });

  const isChatBlocked = Boolean(activeConv?.isBlockedByMe || activeConv?.isBlockedByOther);
  const pinnedContext = activeConv?.roommatePost || activeConv?.room;
  const pinnedUrl = activeConv?.roommatePost
    ? `/roommates/detail/${activeConv.roommatePost._id}`
    : activeConv?.room
    ? `/rooms/detail/${activeConv.room._id}`
    : '';

  return (
    <div className="max-w-[1380px] mx-auto px-2 sm:px-4 pt-3 pb-10">
      <div className="bg-white rounded-[28px] border border-[#E6DFD3] shadow-[0_18px_48px_rgba(28,27,25,0.08)] overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[calc(100vh-135px)] min-h-[560px]">
        {/* CỘT TRÁI: Danh sách hội thoại */}
        <div
          className={`md:col-span-4 border-r border-[#E6DFD3] flex flex-col bg-[#FAF7F2]/60 ${
            selectedConvId ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-4 sm:p-5 border-b border-[#E6DFD3] bg-white space-y-3">
            <div className="flex items-center justify-between">
              <h1 className="text-xl font-serif font-bold text-[#1C1B19] m-0 flex items-center gap-2">
                <span className="w-8 h-8 rounded-full bg-[#FAF7F2] border border-[#E6DFD3] flex items-center justify-center">
                  <MessageSquare className="w-4 h-4 text-[#A67C52]" />
                </span>
                <span>Hộp Thư TroNest</span>
              </h1>
              <Link
                to="/roommates"
                className="px-3 py-1 rounded-full bg-[#FAF7F2] border border-[#E6DFD3] text-[11px] font-bold text-[#8C6239] hover:bg-[#F2E9DB] no-underline"
              >
                Tìm bạn ghép
              </Link>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#9A9389] absolute left-3.5 top-2.5" />
              <input
                type="text"
                value={searchConv}
                onChange={(e) => setSearchConv(e.target.value)}
                placeholder="Tìm theo tên người trò chuyện..."
                className="w-full pl-9 pr-3 py-2 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none focus:bg-white focus:border-[#A67C52]"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {[
                { key: 'all', label: 'Tất cả' },
                { key: 'unread', label: 'Chưa đọc' }
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setConvFilter(t.key)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                    convFilter === t.key
                      ? 'bg-[#1C1B19] text-white'
                      : 'bg-[#FAF7F2] text-[#6E6A63] hover:bg-[#EFE8DC]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
            {loadingConvs ? (
              <div className="p-2 space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-16 rounded-2xl bg-[#EAE2D6]/60 animate-pulse" />
                ))}
              </div>
            ) : filteredConvs.length > 0 ? (
              filteredConvs.map((conv) => {
                const other = conv.otherUser || {};
                const active = conv._id === selectedConvId;
                return (
                  <button
                    key={conv._id}
                    type="button"
                    onClick={() => handleSelectConversation(conv._id)}
                    className={`w-full text-left p-3 rounded-2xl flex items-center gap-3 transition-all cursor-pointer border ${
                      active
                        ? 'bg-white border-[#C59B6D] shadow-xs'
                        : 'bg-transparent border-transparent hover:bg-white hover:border-[#E6DFD3]'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <img
                        src={resolveAvatar(other.avatar)}
                        alt={other.fullName}
                        className="w-11 h-11 rounded-full object-cover border border-[#E6DFD3]"
                        onError={handleAvatarError}
                      />
                      {conv.unreadCount > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-rose-500 ring-2 ring-white" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#1C1B19] truncate">
                          {other.fullName || 'Người dùng'}
                        </span>
                        <span className="text-[10px] text-[#9A9389] shrink-0">
                          {formatConversationTime(conv.lastMessage?.sentAt || conv.updatedAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p
                          className={`text-[11px] truncate m-0 ${
                            conv.unreadCount > 0 ? 'font-bold text-[#1C1B19]' : 'text-[#6E6A63]'
                          }`}
                        >
                          {conv.lastMessage?.text || 'Bắt đầu cuộc trò chuyện'}
                        </p>
                        {conv.unreadCount > 0 && (
                          <span className="px-1.5 py-0.2 rounded-full bg-[#8C6239] text-white text-[10px] font-bold shrink-0">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="p-10 text-center text-xs text-[#6E6A63] space-y-2.5">
                <p className="m-0">Không tìm thấy cuộc trò chuyện nào.</p>
                <Link
                  to="/roommates"
                  className="inline-block px-4 py-2 rounded-full bg-[#8C6239] text-white font-bold no-underline"
                >
                  Khám phá bài tìm ghép trọ
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* CỘT PHẢI: Khung chat */}
        <div
          className={`md:col-span-8 flex flex-col bg-white h-full overflow-hidden ${
            selectedConvId ? 'flex' : 'hidden md:flex'
          }`}
        >
          {activeConv ? (
            <>
              {/* Chat Header */}
              <div className="px-4 py-3.5 border-b border-[#E6DFD3] flex items-center justify-between gap-3 bg-white">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSearchParams({})}
                    className="md:hidden p-2 rounded-full bg-[#FAF7F2] text-[#1C1B19] cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="relative shrink-0">
                    <img
                      src={resolveAvatar(activeConv.otherUser?.avatar)}
                      alt={activeConv.otherUser?.fullName}
                      className="w-10 h-10 rounded-full object-cover border border-[#E6DFD3]"
                      onError={handleAvatarError}
                    />
                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <strong className="text-sm font-serif text-[#1C1B19] truncate">
                        {activeConv.otherUser?.fullName || 'Người dùng'}
                      </strong>
                      {activeConv.otherUser?.identity?.isVerified && (
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" title="Đã xác minh CCCD" />
                      )}
                    </div>
                    <span className="text-[11px] text-[#8C6239] font-medium block">
                      {activeConv.otherUser?.role === 'LANDLORD' ? 'Chủ trọ TroNest' : 'Thành viên TroNest'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleToggleBlock}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                    activeConv.isBlockedByMe
                      ? 'bg-emerald-100 border-emerald-300 text-emerald-800 hover:bg-emerald-200'
                      : 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100'
                  }`}
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>{activeConv.isBlockedByMe ? 'Bỏ chặn' : 'Chặn'}</span>
                </button>
              </div>

              {/* Ngữ cảnh bài đăng đang trao đổi */}
              {pinnedContext && (
                <div className="px-4 py-2.5 bg-[#FAF7F2] border-b border-[#E6DFD3] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={pinnedContext.thumbnail || '/client/assets/images/product-1.jpg'}
                      alt={pinnedContext.title}
                      className="w-11 h-11 rounded-xl object-cover border border-[#E6DFD3] shrink-0"
                      onError={handleRoomImageError}
                    />
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#A67C52] block">
                        Đang trao đổi về
                      </span>
                      <span className="text-xs font-bold text-[#1C1B19] block truncate">
                        {pinnedContext.title}
                      </span>
                      <span className="text-[11px] font-bold text-[#8C6239]">
                        {activeConv.roommatePost
                          ? formatVndMonthly(pinnedContext.rentPerPerson)
                          : `${(pinnedContext.price || 0).toLocaleString('vi-VN')} đ/tháng`}
                      </span>
                    </div>
                  </div>
                  {pinnedUrl && (
                    <Link
                      to={pinnedUrl}
                      className="px-3.5 py-1.5 rounded-full bg-[#8C6239] hover:bg-[#6E4B26] text-white text-[11px] font-bold flex items-center gap-1 no-underline shrink-0 shadow-2xs transition-colors"
                    >
                      <span>Xem bài</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  )}
                </div>
              )}

              {/* Cảnh báo an toàn */}
              <div className="px-4 py-2 bg-amber-50/75 border-b border-amber-200/70 text-[11px] text-amber-900 flex items-center gap-2">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span>
                  Trao đổi kỹ giờ giấc, chi phí sinh hoạt và chỉ đặt cọc sau khi xem phòng trực tiếp.
                </span>
              </div>

              {/* Message List */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#FBF9F5]">
                {loadingMsgs ? (
                  <div className="space-y-3 py-8">
                    <div className="h-10 w-1/2 bg-[#EFE8DC] rounded-2xl animate-pulse" />
                    <div className="h-10 w-1/3 bg-[#E6D6C3] rounded-2xl ml-auto animate-pulse" />
                  </div>
                ) : (
                  messages.map((msg, idx) => {
                    const isMine = String(msg.senderId?._id || msg.senderId) === String(user?._id);
                    const isLastMine = isMine && idx === messages.length - 1;
                    const readByOther =
                      isLastMine && (msg.readBy || []).some((rid) => String(rid) !== String(user?._id));
                    const showDateDivider =
                      idx === 0 || !isSameDay(messages[idx - 1].createdAt, msg.createdAt);

                    return (
                      <React.Fragment key={msg._id}>
                        {showDateDivider && (
                          <div className="flex items-center justify-center my-2">
                            <span className="px-3 py-0.5 rounded-full bg-[#EFE8DC]/85 text-[10px] font-semibold text-[#6E6A63]">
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
                              className="mb-1.5 max-w-xs rounded-2xl border border-[#E6DFD3] bg-white p-2.5 flex items-center gap-2.5 shadow-2xs no-underline hover:border-[#A67C52]"
                            >
                              <img
                                src={msg.postContext.thumbnail || '/client/assets/images/product-1.jpg'}
                                alt=""
                                className="w-12 h-12 rounded-xl object-cover shrink-0"
                                onError={handleRoomImageError}
                              />
                              <div className="min-w-0 text-xs">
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
                            <div className="flex flex-wrap gap-1.5 mb-1 max-w-sm">
                              {msg.attachments.map((imgUrl, i) => (
                                <img
                                  key={i}
                                  src={imgUrl}
                                  alt="Attachment"
                                  onClick={() => setPreviewImage(imgUrl)}
                                  className="max-h-56 rounded-2xl object-cover border border-[#E6DFD3] cursor-zoom-in shadow-2xs"
                                  onError={handleRoomImageError}
                                />
                              ))}
                            </div>
                          )}

                          {msg.content && (
                            <div className={`flex items-end gap-2 max-w-[78%] sm:max-w-[68%] ${isMine ? 'flex-row-reverse' : ''}`}>
                              {!isMine && (
                                <img
                                  src={resolveAvatar(activeConv.otherUser?.avatar)}
                                  alt=""
                                  className="w-7 h-7 rounded-full object-cover border border-[#E6DFD3] shrink-0 mb-0.5"
                                  onError={handleAvatarError}
                                />
                              )}
                              <div
                                className={`px-4 py-2.5 rounded-2xl text-xs leading-relaxed break-words ${
                                  isMine
                                    ? 'bg-gradient-to-br from-[#9B7045] to-[#7B542E] text-white rounded-br-xs shadow-xs'
                                    : 'bg-white border border-[#E6DFD3] text-[#1C1B19] rounded-bl-xs shadow-[0_2px_8px_rgba(28,27,25,0.04)]'
                                }`}
                              >
                                {msg.content}
                              </div>
                            </div>
                          )}

                          <div className="flex items-center gap-1 mt-1 text-[10px] text-[#9A9389] px-1">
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
                  <div className="flex items-center gap-2 px-1 py-1">
                    <div className="bg-white border border-[#E6DFD3] px-3.5 py-2.5 rounded-2xl rounded-bl-xs flex items-center gap-1 shadow-2xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#A67C52] animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#A67C52] animate-bounce [animation-delay:0.15s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#A67C52] animate-bounce [animation-delay:0.3s]" />
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Quick replies & Input */}
              {isChatBlocked ? (
                <div className="p-4 border-t border-[#E6DFD3] bg-rose-50 text-center text-xs text-rose-700 font-semibold">
                  {activeConv.isBlockedByMe
                    ? 'Bạn đã chặn nhắn tin trong cuộc trò chuyện này. Bấm "Bỏ chặn" ở góc trên để tiếp tục.'
                    : 'Bạn không thể gửi tin nhắn vì đối phương đã chặn cuộc trò chuyện này.'}
                </div>
              ) : (
                <div className="relative p-3 sm:p-4 border-t border-[#E6DFD3] bg-white space-y-2.5">
                  {showEmojiPicker && (
                    <div className="absolute bottom-full left-4 mb-2 p-2 rounded-2xl bg-white border border-[#E6DFD3] shadow-lg flex items-center gap-1 flex-wrap max-w-[260px] z-20">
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

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {QUICK_REPLIES.map((qr, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSendText(qr)}
                        className="px-3.5 py-1.5 rounded-full bg-[#F5EFE6] hover:bg-[#8C6239] border border-[#C59B6D]/60 text-[11px] font-semibold text-[#5C3D1E] hover:text-white whitespace-nowrap cursor-pointer transition-colors"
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
                    className="flex items-center gap-2"
                  >
                    <label
                      className="w-10 h-10 rounded-full bg-[#F5EFE6] hover:bg-[#8C6239] border border-[#C59B6D]/60 flex items-center justify-center text-[#5C3D1E] hover:text-white cursor-pointer shrink-0 transition-colors"
                      title="Gửi hình ảnh"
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
                      className={`w-10 h-10 rounded-full border flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
                        showEmojiPicker
                          ? 'bg-[#8C6239] text-white border-[#8C6239]'
                          : 'bg-[#F5EFE6] hover:bg-[#8C6239] border-[#C59B6D]/60 text-[#5C3D1E] hover:text-white'
                      }`}
                      title="Biểu tượng cảm xúc"
                    >
                      <Smile className="w-4 h-4" />
                    </button>

                    <input
                      type="text"
                      value={textInput}
                      onChange={(e) => handleInputChange(e.target.value)}
                      placeholder="Nhập tin nhắn trao đổi về phòng và lịch sinh hoạt..."
                      className="flex-1 px-4 py-2.5 rounded-full bg-[#FAF7F2] border border-[#D4C2AA] focus:bg-white focus:border-[#8C6239] outline-none text-xs text-[#1C1B19]"
                    />

                    <button
                      type="submit"
                      disabled={sending || !textInput.trim()}
                      className="px-5 py-2.5 rounded-full bg-[#8C6239] hover:bg-[#6E4B26] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed shrink-0 shadow-xs transition-all"
                    >
                      <Send className="w-4 h-4" />
                      <span className="hidden sm:inline">Gửi</span>
                    </button>
                  </form>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#6E6A63] space-y-3 bg-[#FBF9F5]">
              <div className="w-16 h-16 rounded-full bg-[#F5EFE6] border border-[#E6DFD3] text-[#A67C52] flex items-center justify-center">
                <MessageSquare className="w-7 h-7" />
              </div>
              <h3 className="text-xl font-serif font-bold text-[#1C1B19] m-0">
                Chọn một cuộc trò chuyện để bắt đầu
              </h3>
              <p className="text-xs max-w-sm m-0 leading-relaxed">
                Bạn có thể nhắn tin trực tiếp với người tìm bạn ghép trọ hoặc chủ trọ để trao đổi chi tiết về giờ giấc, ăn ở và hẹn lịch xem phòng.
              </p>
            </div>
          )}
        </div>
      </div>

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
    </div>
  );
};
