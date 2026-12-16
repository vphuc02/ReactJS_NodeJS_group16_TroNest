import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { roommateApi } from '../../api/roommateApi';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { RoommateCard } from '../../components/common/RoommateCard';
import {
  GENDER_LABELS,
  PREFERRED_GENDER_LABELS,
  OCCUPATION_LABELS,
  PREFERRED_OCCUPATION_LABELS,
  POST_TYPE_LABELS,
  buildLifestyleHighlights
} from '../../utils/roommateLabels';
import { resolveAvatar, handleAvatarError, handleRoomImageError } from '../../utils/avatar';
import toast from 'react-hot-toast';

export const RoommateDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { openChatWith } = useChat();

  const [post, setPost] = useState(null);
  const [relatedPosts, setRelatedPosts] = useState([]);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [startingChat, setStartingChat] = useState(false);

  useEffect(() => {
    const fetchDetail = async () => {
      setLoading(true);
      try {
        const res = await roommateApi.getPostDetail(id);
        if (res.code === 200 && res.data) {
          setPost(res.data.post);
          setRelatedPosts(res.data.relatedPosts || []);
          setActiveImageIndex(0);
        }
      } catch (err) {
        console.error('Lỗi tải chi tiết bài ghép trọ:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchDetail();
  }, [id]);

  const allImages = useMemo(() => {
    if (!post) return [];
    const list = [];
    if (post.thumbnail) list.push(post.thumbnail);
    if (Array.isArray(post.images)) {
      post.images.forEach((img) => {
        if (img && !list.includes(img)) list.push(img);
      });
    }
    return list.length > 0 ? list : ['/client/assets/images/product-1.jpg'];
  }, [post]);

  const handleStartChat = async () => {
    if (!isAuthenticated) {
      toast.error('Vui lòng đăng nhập để nhắn tin trao đổi!');
      navigate(`/login?redirect=${encodeURIComponent(`/roommates/detail/${id}`)}`);
      return;
    }

    const authorId = post?.authorId?._id;
    if (!authorId) return;

    if (String(authorId) === String(user?._id)) {
      toast('Đây là bài đăng của chính bạn!', { icon: 'ℹ️' });
      return;
    }

    setStartingChat(true);
    try {
      await openChatWith({
        recipientId: authorId,
        roommatePostId: post._id
      });
    } finally {
      setStartingChat(false);
    }
  };

  if (loading) {
    return (
      <div className="w-[96%] max-w-[1400px] mx-auto px-4 pt-4 pb-12 space-y-6">
        <div className="h-8 w-64 bg-[#E6DFD3]/60 rounded-full animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-6">
            <div className="h-96 rounded-3xl bg-[#E6DFD3]/50 animate-pulse" />
            <div className="h-56 rounded-3xl bg-[#E6DFD3]/40 animate-pulse" />
          </div>
          <div className="lg:col-span-4 h-96 rounded-3xl bg-[#E6DFD3]/50 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="w-[96%] max-w-[800px] mx-auto py-20 px-4 text-center space-y-4">
        <h2 className="text-2xl font-serif font-bold text-[#1C1B19]">Không tìm thấy bài ghép trọ</h2>
        <p className="text-sm text-[#6E6A63]">
          Bài đăng này có thể đang chờ duyệt, đã tìm đủ người hoặc đã được gỡ bỏ.
        </p>
        <Link
          to="/roommates"
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#8C6239] text-white text-xs font-bold no-underline"
        >
          <i className="fa-solid fa-arrow-left"></i>
          <span>Quay lại danh sách tìm ghép</span>
        </Link>
      </div>
    );
  }

  const author = post.authorId || {};
  const authorName = author.fullName ? author.fullName.replace(/\s*\([^)]*\)/g, '') : 'Thành viên TroNest';
  const fullAddress = [post.address, post.ward, post.district, post.province].filter(Boolean).join(', ');
  const lifestyleItems = buildLifestyleHighlights(post.lifestyle);
  const isOwner = user && String(author._id) === String(user._id);
  const currentYear = new Date().getFullYear();
  const ageText = post.posterInfo?.birthYear ? `${currentYear - post.posterInfo.birthYear} tuổi` : null;

  return (
    <div className="pb-16 pt-2 sm:pt-3">
      <div className="w-[96%] max-w-[1400px] mx-auto px-2 sm:px-4 space-y-6">
        {/* Breadcrumb */}
        <div className="flex flex-wrap items-center justify-between gap-2 py-1 border-b border-[#E6DFD3] text-xs text-[#6E6A63]">
          <nav className="flex items-center gap-2">
            <Link to="/" className="text-[#6E6A63] hover:text-[#A67C52] no-underline">Trang chủ</Link>
            <span>/</span>
            <Link to="/roommates" className="text-[#6E6A63] hover:text-[#A67C52] no-underline">Tìm bạn ghép trọ</Link>
            <span>/</span>
            <span className="text-[#1C1B19] font-bold truncate max-w-[260px]">{post.title}</span>
          </nav>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="px-3 py-1.5 rounded-full border border-[#E6DFD3] bg-white hover:bg-[#F5EFE6] text-xs font-semibold text-[#1C1B19] cursor-pointer"
          >
            <i className="fa-solid fa-arrow-left mr-1.5"></i>Quay lại
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* CỘT TRÁI: Thông tin phòng + Thói quen ăn ở & sinh hoạt */}
          <div className="lg:col-span-8 space-y-6">
            {/* Header Card */}
            <div className="bg-white p-6 sm:p-7 rounded-3xl border border-[#E6DFD3] shadow-xs space-y-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#FAF7F2] text-[#8C6239] border border-[#E6DFD3]">
                  {POST_TYPE_LABELS[post.postType] || 'Tìm bạn ở ghép'}
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Cần tìm {post.neededSlots || 1} người ghép
                </span>
                {post.status !== 'APPROVED' && (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                    Trạng thái: {post.status}
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#1C1B19] leading-snug m-0">
                {post.title}
              </h1>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F5EFE6] text-xs text-[#6E6A63]">
                <span className="flex items-center gap-2 text-[#1C1B19] font-medium">
                  <i className="fa-solid fa-location-dot text-[#A67C52]"></i>
                  {fullAddress}
                </span>
                <span>
                  <i className="fa-regular fa-eye text-[#A67C52] mr-1"></i>
                  {post.views || 0} lượt xem
                </span>
              </div>
            </div>

            {/* Gallery ảnh phòng */}
            <div className="bg-white p-4 sm:p-5 rounded-3xl border border-[#E6DFD3] shadow-xs space-y-3">
              <div className="relative aspect-[16/9] w-full rounded-2xl overflow-hidden bg-[#F5EFE6]">
                <img
                  src={allImages[activeImageIndex]}
                  alt={post.title}
                  className="w-full h-full object-cover"
                  onError={handleRoomImageError}
                />
                <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-black/60 text-white text-xs font-semibold">
                  {activeImageIndex + 1} / {allImages.length} ảnh
                </span>
              </div>

              {allImages.length > 1 && (
                <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                  {allImages.map((img, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      className={`w-20 h-16 rounded-xl overflow-hidden shrink-0 border-2 p-0 cursor-pointer ${
                        activeImageIndex === idx ? 'border-[#8C6239]' : 'border-transparent opacity-65 hover:opacity-100'
                      }`}
                    >
                      <img src={img} alt={`Thumb ${idx + 1}`} className="w-full h-full object-cover" onError={handleRoomImageError} />
                    </button>
                  ))}
                </div>
              )}

              {post.linkedRoomId?._id && (
                <div className="p-3.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs">
                    <span className="text-[#8C6239] font-bold block">Liên kết trực tiếp với phòng trên TroNest</span>
                    <span className="text-[#1C1B19] font-semibold">{post.linkedRoomId.title}</span>
                  </div>
                  <Link
                    to={`/rooms/detail/${post.linkedRoomId._id}`}
                    className="px-4 py-2 rounded-full bg-white border border-[#A67C52]/40 text-[#8C6239] hover:bg-[#8C6239] hover:text-white text-xs font-bold no-underline transition-colors"
                  >
                    Xem phòng gốc <i className="fa-solid fa-arrow-up-right-from-square ml-1"></i>
                  </Link>
                </div>
              )}
            </div>

            {/* Chi phí & Thông số phòng */}
            <div className="bg-white p-6 sm:p-7 rounded-3xl border border-[#E6DFD3] shadow-xs space-y-4">
              <h2 className="text-lg font-serif font-bold text-[#1C1B19] m-0 flex items-center gap-2">
                <i className="fa-solid fa-coins text-[#A67C52]"></i>
                <span>Chi phí chia bình quân & Thông tin phòng</span>
              </h2>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3]">
                  <span className="text-xs text-[#6E6A63] block">Tiền phòng / người</span>
                  <strong className="text-lg font-serif font-extrabold text-[#8C6239]">
                    {(post.rentPerPerson || 0).toLocaleString('vi-VN')} đ
                  </strong>
                  <span className="text-[11px] text-[#9A9389] block">/ tháng</span>
                </div>
                <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3]">
                  <span className="text-xs text-[#6E6A63] block">Tiền cọc / người</span>
                  <strong className="text-base font-bold text-[#1C1B19]">
                    {post.depositPerPerson ? `${post.depositPerPerson.toLocaleString('vi-VN')} đ` : 'Thỏa thuận'}
                  </strong>
                  <span className="text-[11px] text-[#9A9389] block">Vào: {post.moveInDate || 'Ở ngay'}</span>
                </div>
                <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3]">
                  <span className="text-xs text-[#6E6A63] block">Diện tích</span>
                  <strong className="text-lg font-bold text-[#1C1B19]">{post.area || 20} m²</strong>
                  <span className="text-[11px] text-[#9A9389] block">Tổng ở {post.totalCapacity || 2} người</span>
                </div>
                <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3]">
                  <span className="text-xs text-[#6E6A63] block">Cần tìm thêm</span>
                  <strong className="text-lg font-bold text-emerald-700">{post.neededSlots || 1} bạn</strong>
                  <span className="text-[11px] text-[#9A9389] block">
                    {PREFERRED_GENDER_LABELS[post.lifestyle?.preferredGender]}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs">
                  <span className="text-[#6E6A63] block">Tiền điện</span>
                  <strong className="text-[#1C1B19]">{post.electricityPrice || '3.800 đ/kWh'}</strong>
                </div>
                <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs">
                  <span className="text-[#6E6A63] block">Tiền nước</span>
                  <strong className="text-[#1C1B19]">{post.waterPrice || '30.000 đ/m³'}</strong>
                </div>
                <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs">
                  <span className="text-[#6E6A63] block">Dịch vụ / Internet</span>
                  <strong className="text-[#1C1B19]">{post.servicePrice || 'Chia theo đầu người'}</strong>
                </div>
              </div>
            </div>

            {/* Thói quen ăn ở, giờ giấc sinh hoạt */}
            <div className="bg-white p-6 sm:p-7 rounded-3xl border border-[#E6DFD3] shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-serif font-bold text-[#1C1B19] m-0 flex items-center gap-2">
                  <i className="fa-solid fa-heart-pulse text-[#A67C52]"></i>
                  <span>Thói quen ăn ở & Giờ giấc sinh hoạt</span>
                </h2>
                <span className="text-xs font-semibold text-[#8C6239] bg-[#FAF7F2] px-3 py-1 rounded-full border border-[#E6DFD3]">
                  {PREFERRED_OCCUPATION_LABELS[post.lifestyle?.preferredOccupation] || 'Không yêu cầu nghề nghiệp'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {lifestyleItems.map((item) => (
                  <div
                    key={item.key}
                    className="p-3.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] flex items-center gap-3"
                  >
                    <div className="w-9 h-9 rounded-xl bg-white border border-[#E6DFD3] text-[#8C6239] flex items-center justify-center shrink-0">
                      <i className={item.icon}></i>
                    </div>
                    <div className="text-xs font-semibold text-[#1C1B19]">{item.label}</div>
                  </div>
                ))}
              </div>

              {post.lifestyle?.curfewNote && (
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 flex items-center gap-2">
                  <i className="fa-regular fa-clock text-amber-700"></i>
                  <span><strong>Giờ giấc cổng / ra vào:</strong> {post.lifestyle.curfewNote}</span>
                </div>
              )}

              {post.lifestyle?.extraNotes && (
                <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs text-[#2A2825] leading-relaxed">
                  <strong className="block text-[#8C6239] mb-1">Mong muốn thêm với bạn ở ghép:</strong>
                  <span className="whitespace-pre-line">{post.lifestyle.extraNotes}</span>
                </div>
              )}
            </div>

            {/* Mô tả phòng & Tiện ích */}
            <div className="bg-white p-6 sm:p-7 rounded-3xl border border-[#E6DFD3] shadow-xs space-y-4">
              <h2 className="text-lg font-serif font-bold text-[#1C1B19] m-0 flex items-center gap-2">
                <i className="fa-solid fa-align-left text-[#A67C52]"></i>
                <span>Chi tiết phòng trọ & Tiện nghi</span>
              </h2>

              {post.amenities?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {post.amenities.map((am, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1.5 rounded-full bg-[#FAF7F2] border border-[#E6DFD3] text-xs font-semibold text-[#2A2825]"
                    >
                      <i className="fa-solid fa-check text-emerald-600 mr-1.5"></i>
                      {am}
                    </span>
                  ))}
                </div>
              )}

              <p className="text-sm text-[#3D3A35] leading-relaxed whitespace-pre-line m-0">
                {post.roomDescription || 'Người đăng chưa cập nhật mô tả chi tiết cho căn phòng.'}
              </p>
            </div>

            {/* Bản đồ */}
            <div className="bg-white p-6 sm:p-7 rounded-3xl border border-[#E6DFD3] shadow-xs space-y-3">
              <h2 className="text-lg font-serif font-bold text-[#1C1B19] m-0 flex items-center gap-2">
                <i className="fa-solid fa-map-location-dot text-[#A67C52]"></i>
                <span>Vị trí khu vực</span>
              </h2>
              <div className="aspect-[16/9] w-full rounded-2xl overflow-hidden border border-[#E6DFD3]">
                <iframe
                  title="Bản đồ bài ghép trọ"
                  width="100%"
                  height="100%"
                  style={{ border: 0 }}
                  loading="lazy"
                  src={`https://maps.google.com/maps?q=${encodeURIComponent(fullAddress)}&t=&z=15&ie=UTF8&iwloc=&output=embed`}
                />
              </div>
            </div>
          </div>

          {/* CỘT PHẢI: Thông tin người tìm ghép & Nút Nhắn tin ngay */}
          <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-[84px]">
            <div className="bg-white p-6 sm:p-7 rounded-3xl border border-[#E6DFD3] shadow-xs space-y-5">
              <div className="text-center space-y-3">
                <div className="relative inline-block">
                  <img
                    src={resolveAvatar(author.avatar)}
                    alt={authorName}
                    className="w-24 h-24 rounded-full object-cover border-3 border-[#A67C52]/30 shadow-md mx-auto"
                    onError={handleAvatarError}
                  />
                  {author.identity?.isVerified && (
                    <span
                      className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs border-2 border-white"
                      title="Đã xác minh CCCD"
                    >
                      <i className="fa-solid fa-check"></i>
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="text-xl font-serif font-bold text-[#1C1B19] m-0">{authorName}</h3>
                  <div className="flex flex-wrap items-center justify-center gap-1.5 mt-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FAF7F2] text-[#8C6239] border border-[#E6DFD3]">
                      {post.authorRole === 'LANDLORD' ? 'Chủ trọ' : 'Khách tìm ghép'}
                    </span>
                    {author.identity?.isVerified && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Đã xác minh CCCD
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Thông tin người tìm ghép */}
              <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] space-y-2 text-xs text-[#2A2825]">
                <div className="flex items-center justify-between">
                  <span className="text-[#6E6A63]">Giới tính / Tuổi:</span>
                  <strong>
                    {GENDER_LABELS[post.posterInfo?.gender] || 'Chưa rõ'}
                    {ageText ? ` • ${ageText}` : ''}
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#6E6A63]">Nghề nghiệp:</span>
                  <strong>{OCCUPATION_LABELS[post.posterInfo?.occupation] || 'Thành viên'}</strong>
                </div>
                {post.posterInfo?.workplaceOrSchool && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#6E6A63] shrink-0">Trường / Nơi làm:</span>
                    <strong className="text-right truncate">{post.posterInfo.workplaceOrSchool}</strong>
                  </div>
                )}
                {post.posterInfo?.hometown && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#6E6A63]">Quê quán:</span>
                    <strong>{post.posterInfo.hometown}</strong>
                  </div>
                )}
              </div>

              {post.posterInfo?.bio && (
                <div className="text-xs text-[#3D3A35] leading-relaxed bg-[#FAF7F2]/60 p-3.5 rounded-2xl border border-[#F0EAE0]">
                  <strong className="block text-[#8C6239] mb-1">Giới thiệu bản thân:</strong>
                  "{post.posterInfo.bio}"
                </div>
              )}

              {/* Hành động liên hệ */}
              <div className="space-y-2.5">
                {!isOwner ? (
                  <button
                    type="button"
                    disabled={startingChat}
                    onClick={handleStartChat}
                    className="w-full py-3.5 px-5 rounded-2xl bg-[#8C6239] hover:bg-[#6E4B26] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-60"
                  >
                    <i className="fa-solid fa-comments text-sm"></i>
                    <span>{startingChat ? 'Đang mở khung chat...' : 'Nhắn tin trao đổi qua web'}</span>
                  </button>
                ) : (
                  <Link
                    to={`/roommates/edit/${post._id}`}
                    className="w-full py-3 px-5 rounded-2xl bg-[#1C1B19] text-white text-xs font-bold flex items-center justify-center gap-2 no-underline"
                  >
                    <i className="fa-solid fa-pen-to-square"></i>
                    <span>Chỉnh sửa bài đăng của tôi</span>
                  </Link>
                )}

                {post.showPhonePublicly && author.phone ? (
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={`tel:${author.phone}`}
                      className="py-2.5 px-3 rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] hover:bg-[#F5EFE6] text-[#1C1B19] text-xs font-bold flex items-center justify-center gap-1.5 no-underline"
                    >
                      <i className="fa-solid fa-phone text-[#8C6239]"></i>
                      <span>{author.phone}</span>
                    </a>
                    <a
                      href={`https://zalo.me/${author.phone}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2.5 px-3 rounded-xl bg-[#0068FF] text-white text-xs font-bold flex items-center justify-center gap-1.5 no-underline"
                    >
                      <i className="fa-solid fa-comment-dots"></i>
                      <span>Zalo</span>
                    </a>
                  </div>
                ) : (
                  <p className="text-[11px] text-center text-[#6E6A63] bg-[#FAF7F2] py-2 px-3 rounded-xl m-0">
                    <i className="fa-solid fa-lock text-[#A67C52] mr-1"></i>
                    Người đăng chọn liên hệ riêng tư qua Tin nhắn TroNest
                  </p>
                )}
              </div>
            </div>

            {/* Lưu ý an toàn */}
            <div className="bg-amber-50/75 p-5 rounded-3xl border border-amber-200 text-xs text-amber-950 space-y-2">
              <div className="font-bold flex items-center gap-2 text-amber-900">
                <i className="fa-solid fa-shield-halved text-amber-600"></i>
                <span>Lưu ý khi tìm bạn ghép trọ</span>
              </div>
              <ul className="list-disc pl-4 space-y-1 text-amber-800 m-0 leading-relaxed">
                <li>Trao đổi kỹ giờ giấc, chia tiền điện nước và quy tắc dọn dẹp trước khi ở chung.</li>
                <li>Gặp mặt xem phòng trực tiếp cùng chủ trọ, kiểm tra hợp đồng thuê rõ ràng.</li>
                <li>Không chuyển tiền cọc trước qua mạng khi chưa xác thực.</li>
              </ul>
            </div>
          </aside>
        </div>

        {/* Bài gợi ý cùng khu vực */}
        {relatedPosts.length > 0 && (
          <section className="pt-8 border-t border-[#E6DFD3] space-y-5">
            <h2 className="text-2xl font-serif font-bold text-[#1C1B19] m-0">
              Các bài tìm bạn ghép khác trong khu vực
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
              {relatedPosts.map((rp) => (
                <RoommateCard key={rp._id} post={rp} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
