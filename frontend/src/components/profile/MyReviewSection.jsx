import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Star, Trash2, Send, Loader2, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { reviewApi } from '../../api/reviewApi';
import { useAuth } from '../../context/AuthContext';

const RATING_LABELS = {
  1: 'Rất tệ',
  2: 'Chưa hài lòng',
  3: 'Bình thường',
  4: 'Hài lòng',
  5: 'Tuyệt vời'
};

const STATUS_META = {
  PENDING: {
    label: 'Đang chờ Admin duyệt',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: Clock
  },
  APPROVED: {
    label: 'Đã duyệt & hiển thị công khai',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: CheckCircle2
  },
  REJECTED: {
    label: 'Bị từ chối — vui lòng chỉnh sửa',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
    Icon: XCircle
  }
};

export const MyReviewSection = ({ inModal = false, onSaved, onCancel }) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [existingReview, setExistingReview] = useState(null);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [authorLabel, setAuthorLabel] = useState('');
  const [content, setContent] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await reviewApi.getMyReview();
        if (!active) return;
        if (res.code === 200) {
          const rev = res.data?.review || null;
          setExistingReview(rev);
          if (rev) {
            setRating(rev.rating || 5);
            setAuthorLabel(rev.authorLabel || '');
            setContent(rev.content || '');
          }
        }
      } catch {
        if (active) {
          toast.error('Không thể tải đánh giá của bạn!');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedContent = content.trim();
    if (trimmedContent.length < 10) {
      toast.error('Nội dung đánh giá phải có ít nhất 10 ký tự!');
      return;
    }

    setSubmitting(true);
    try {
      const res = await reviewApi.saveMyReview({
        rating,
        authorLabel: authorLabel.trim(),
        content: trimmedContent
      });
      if (res.code === 200) {
        const saved = res.data?.review || null;
        setExistingReview(saved);
        toast.success(res.message || 'Đã gửi đánh giá thành công!');
        onSaved?.(saved);
      } else {
        toast.error(res.message || 'Không thể gửi đánh giá!');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Có lỗi xảy ra khi gửi đánh giá!');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!existingReview) return;
    if (!window.confirm('Bạn có chắc muốn xóa đánh giá của mình khỏi TroNest?')) return;

    setDeleting(true);
    try {
      const res = await reviewApi.deleteMyReview();
      if (res.code === 200) {
        setExistingReview(null);
        setRating(5);
        setAuthorLabel('');
        setContent('');
        toast.success(res.message || 'Đã xóa đánh giá của bạn!');
        onSaved?.(null);
      } else {
        toast.error(res.message || 'Không thể xóa đánh giá!');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Có lỗi xảy ra khi xóa đánh giá!');
    } finally {
      setDeleting(false);
    }
  };

  const activeStar = hoverRating || rating;
  const statusInfo = existingReview ? STATUS_META[existingReview.status] : null;
  const roleLabel = user?.role === 'LANDLORD' ? 'Chủ trọ' : 'Khách thuê';
  const labelPlaceholder =
    user?.role === 'LANDLORD'
      ? 'VD: Chủ hệ thống Căn hộ Studio Cầu Giấy'
      : 'VD: Sinh viên Đại học Quốc gia Hà Nội';

  const body = loading ? (
    <div className="py-10 flex items-center justify-center gap-2 text-xs font-medium text-[#6E6A63]">
      <Loader2 className="w-4 h-4 animate-spin text-[#A67C52]" />
      <span>Đang tải đánh giá của bạn...</span>
    </div>
  ) : (
    <form onSubmit={handleSubmit} className="space-y-4">
      {statusInfo && (
        <div className={`p-3.5 rounded-2xl border text-xs space-y-1 ${statusInfo.className}`}>
          <div className="flex items-center gap-2 font-bold">
            <statusInfo.Icon className="w-4 h-4 shrink-0" />
            <span>Trạng thái: {statusInfo.label}</span>
          </div>
          {existingReview.status === 'REJECTED' && existingReview.rejectReason && (
            <p className="m-0 pl-6 text-[11px]">
              Lý do từ Admin: <strong>{existingReview.rejectReason}</strong>
            </p>
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3]">
        <div className="min-w-0">
          <div className="text-xs font-bold text-[#1C1B19] truncate">{user?.fullName}</div>
          <div className="text-[11px] text-[#6E6A63]">
            Đánh giá với vai trò <strong className="text-[#8C6239]">{roleLabel}</strong>
          </div>
        </div>
        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white border border-[#E6DFD3] text-[#8C6239] shrink-0">
          1 đánh giá / tài khoản
        </span>
      </div>

      {/* Star Picker */}
      <div>
        <label className="block text-xs font-bold text-[#1C1B19] mb-2">Mức độ hài lòng (*)</label>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1" onMouseLeave={() => setHoverRating(0)}>
            {[1, 2, 3, 4, 5].map((star) => {
              const filled = star <= activeStar;
              return (
                <button
                  key={star}
                  type="button"
                  onMouseEnter={() => setHoverRating(star)}
                  onClick={() => setRating(star)}
                  aria-label={`Chọn ${star} sao`}
                  className="p-1 cursor-pointer transition-transform hover:scale-110 bg-transparent border-0"
                >
                  <Star
                    className={`w-7 h-7 transition-colors ${
                      filled ? 'fill-amber-400 text-amber-400' : 'text-[#D6CEC2]'
                    }`}
                  />
                </button>
              );
            })}
          </div>
          <span className="text-xs font-bold text-[#8C6239] bg-[#F5EFE6] px-3 py-1 rounded-full">
            {activeStar}/5 — {RATING_LABELS[activeStar]}
          </span>
        </div>
      </div>

      {/* Author Label */}
      <div>
        <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">
          Mô tả ngắn về bạn (không bắt buộc)
        </label>
        <input
          type="text"
          value={authorLabel}
          onChange={(e) => setAuthorLabel(e.target.value)}
          maxLength={80}
          placeholder={labelPlaceholder}
          className="w-full px-4 py-2.5 rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] text-xs font-medium text-[#1C1B19] outline-none focus:border-[#A67C52] focus:bg-white transition-all"
        />
      </div>

      {/* Content */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="block text-xs font-bold text-[#1C1B19]">
            Cảm nhận của bạn về TroNest (*)
          </label>
          <span className="text-[11px] text-[#8C867A]">{content.trim().length}/600</span>
        </div>
        <textarea
          rows={4}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          minLength={10}
          maxLength={600}
          required
          placeholder="Chia sẻ trải nghiệm tìm phòng, đăng tin, tính minh bạch hoặc hỗ trợ từ TroNest (tối thiểu 10 ký tự)..."
          className="w-full p-4 rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] text-xs font-medium text-[#1C1B19] outline-none focus:border-[#A67C52] focus:bg-white transition-all resize-none leading-relaxed"
        />
        <p className="text-[11px] text-[#8C867A] mt-1">
          Đánh giá sau khi gửi hoặc chỉnh sửa sẽ được Quản trị viên kiểm duyệt trước khi hiển thị công khai trên Trang chủ.
        </p>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <div>
          {existingReview && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting || submitting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold cursor-pointer disabled:opacity-50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{deleting ? 'Đang xóa...' : 'Xóa đánh giá'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {inModal && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-xl border border-[#E6DFD3] text-xs font-bold text-[#6E6A63] hover:bg-[#FAF7F2] cursor-pointer"
            >
              Đóng
            </button>
          )}
          <button
            type="submit"
            disabled={submitting || deleting}
            className="btn-hotelier btn-hotelier-bronze cursor-pointer disabled:opacity-50"
          >
            <span>
              {submitting
                ? 'Đang gửi...'
                : existingReview
                  ? 'Cập Nhật Đánh Giá'
                  : 'Gửi Đánh Giá'}
            </span>
            <span className="btn-hotelier-icon">
              <Send className="w-3.5 h-3.5" />
            </span>
          </button>
        </div>
      </div>
    </form>
  );

  if (inModal) {
    return body;
  }

  return (
    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-[#E6DFD3] shadow-sm space-y-6">
      <div className="pb-4 border-b border-[#E6DFD3]">
        <h2 className="font-serif text-2xl font-bold text-[#1C1B19] flex items-center gap-2 m-0">
          <Star className="w-5 h-5 text-[#A67C52] fill-[#A67C52]" />
          <span>Đánh Giá Nền Tảng TroNest</span>
        </h2>
        <p className="text-xs text-[#6E6A63] mt-1 mb-0">
          Chia sẻ nhận xét thực tế của bạn để giúp cộng đồng khách thuê và chủ trọ tin chọn TroNest.
        </p>
      </div>
      {body}
    </div>
  );
};

