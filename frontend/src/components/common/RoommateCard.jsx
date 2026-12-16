import React from 'react';
import { Link } from 'react-router-dom';
import {
  formatVndMonthly,
  PREFERRED_GENDER_LABELS,
  OCCUPATION_LABELS,
  buildLifestyleHighlights
} from '../../utils/roommateLabels';
import { resolveAvatar, handleAvatarError, handleRoomImageError } from '../../utils/avatar';

export const RoommateCard = ({ post }) => {
  if (!post) return null;

  const thumbnail = post.thumbnail || post.images?.[0] || '/client/assets/images/product-1.jpg';
  const authorName = post.authorId?.fullName
    ? post.authorId.fullName.replace(/\s*\([^)]*\)/g, '')
    : 'Thành viên TroNest';
  const authorAvatar = resolveAvatar(post.authorId?.avatar);
  const isLandlordPost = post.authorRole === 'LANDLORD' || post.authorId?.role === 'LANDLORD';
  const isVerifiedId = Boolean(post.authorId?.identity?.isVerified);
  const displayAddress =
    [post.ward, post.district, post.province].filter(Boolean).join(', ') ||
    post.address ||
    'Chưa cập nhật';
  const highlights = buildLifestyleHighlights(post.lifestyle).slice(0, 3);
  const occupationLabel = OCCUPATION_LABELS[post.posterInfo?.occupation] || 'Thành viên';

  return (
    <Link
      to={`/roommates/detail/${post._id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-[#E6DFD3] bg-white transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_20px_38px_rgba(28,27,25,0.09)] hover:border-[#D4C2AA] no-underline"
    >
      {/* Ảnh phòng & Badges */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F5EFE6] shrink-0">
        <img
          src={thumbnail}
          alt={post.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          onError={handleRoomImageError}
        />

        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/15 pointer-events-none" />

        <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-1.5">
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-bold backdrop-blur-md shadow-xs ${
              isLandlordPost
                ? 'bg-[#8C6239]/95 text-white'
                : 'bg-[#1C1B19]/80 text-[#FAF7F2] border border-white/15'
            }`}
          >
            {isLandlordPost ? 'Chủ trọ tìm ghép' : 'Khách tìm bạn ghép'}
          </span>

          {post.neededSlots > 0 && (
            <span className="rounded-full bg-emerald-600/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs">
              Cần {post.neededSlots} người
            </span>
          )}
        </div>

        <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between text-white pointer-events-none">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-white/80 block">
              Chi phí dự kiến
            </span>
            <span className="text-lg font-serif font-extrabold tracking-tight">
              {formatVndMonthly(post.rentPerPerson)}
            </span>
          </div>
          {post.area > 0 && (
            <span className="rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-sm">
              {post.area} m²
            </span>
          )}
        </div>
      </div>

      {/* Nội dung */}
      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5 space-y-3.5">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#8C6239] font-semibold">
            <span className="inline-flex items-center gap-1 truncate">
              <i className="fa-solid fa-venus-mars text-[#A67C52]"></i>
              {PREFERRED_GENDER_LABELS[post.lifestyle?.preferredGender] || 'Không yêu cầu giới tính'}
            </span>
            {post.moveInDate && (
              <span className="shrink-0 text-[#6E6A63]">Vào: {post.moveInDate}</span>
            )}
          </div>

          <h3 className="text-base font-serif font-bold text-[#1C1B19] group-hover:text-[#8C6239] transition-colors line-clamp-2 leading-snug m-0">
            {post.title}
          </h3>

          <p className="text-xs text-[#6E6A63] flex items-center gap-1.5 line-clamp-1 m-0">
            <i className="fa-solid fa-location-dot text-[#A67C52] shrink-0"></i>
            <span className="truncate">{displayAddress}</span>
          </p>

          {/* Tag lối sống nổi bật */}
          {highlights.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {highlights.map((h) => (
                <span
                  key={h.key}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF7F2] border border-[#E6DFD3] text-[11px] font-medium text-[#2A2825]"
                >
                  <i className={`${h.icon} text-[10px] text-[#A67C52]`}></i>
                  <span>{h.shortLabel}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Footer: Người tìm ghép */}
        <div className="pt-3 border-t border-[#F0EAE0] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={authorAvatar}
              alt={authorName}
              className="w-8 h-8 rounded-full object-cover border border-[#E6DFD3] shrink-0"
              onError={handleAvatarError}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold text-[#1C1B19] truncate">{authorName}</span>
                {isVerifiedId && (
                  <i
                    className="fa-solid fa-circle-check text-emerald-600 text-[11px] shrink-0"
                    title="Đã xác minh danh tính CCCD"
                  ></i>
                )}
              </div>
              <span className="text-[11px] text-[#6E6A63] block truncate">
                {occupationLabel}
                {post.posterInfo?.workplaceOrSchool ? ` • ${post.posterInfo.workplaceOrSchool}` : ''}
              </span>
            </div>
          </div>

          <span className="px-3 py-1.5 rounded-full bg-[#F5EFE6] group-hover:bg-[#A67C52] text-[#8C6239] group-hover:text-white text-[11px] font-bold transition-colors shrink-0">
            Xem & Nhắn tin
          </span>
        </div>
      </div>
    </Link>
  );
};
