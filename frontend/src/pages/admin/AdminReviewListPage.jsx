import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Star,
  Check,
  X,
  Trash2,
  Pin,
  PinOff,
  Search,
  ChevronLeft,
  ChevronRight,
  MessageSquareQuote
} from 'lucide-react';
import { adminApi } from '../../api/adminApi';

const STATUS_TABS = [
  { value: '', label: 'Tất cả' },
  { value: 'PENDING', label: 'Chờ duyệt' },
  { value: 'APPROVED', label: 'Đã duyệt' },
  { value: 'REJECTED', label: 'Từ chối' }
];

const STATUS_BADGE = {
  PENDING: { label: 'Chờ duyệt', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  APPROVED: { label: 'Đã duyệt', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  REJECTED: { label: 'Từ chối', className: 'bg-rose-50 text-rose-700 border-rose-200' }
};

export const AdminReviewListPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [reviews, setReviews] = useState([]);
  const [counts, setCounts] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    averageRating: 0
  });
  const [paging, setPaging] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const status = searchParams.get('status') || '';
  const role = searchParams.get('role') || '';
  const keyword = searchParams.get('keyword') || '';
  const [searchInput, setSearchInput] = useState(keyword);

  // Reject Modal
  const [rejectModalId, setRejectModalId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [submittingId, setSubmittingId] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const params = Object.fromEntries(searchParams.entries());
        const res = await adminApi.getReviews(params);
        if (!active) return;
        if (res.code === 200 && res.data) {
          setReviews(res.data.reviews || []);
          if (res.data.counts) setCounts(res.data.counts);
          setPaging(res.data.paging || null);
        }
      } catch {
        if (active) toast.error('Không thể tải danh sách đánh giá!');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [searchParams, reloadTick]);

  const triggerReload = () => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  };

  const updateFilter = (key, value) => {
    setLoading(true);
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.set('page', '1');
    setSearchParams(next);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    updateFilter('keyword', searchInput.trim());
  };

  const handlePageChange = (newPage) => {
    if (!paging || newPage < 1 || newPage > paging.totalPages) return;
    setLoading(true);
    const next = new URLSearchParams(searchParams);
    next.set('page', String(newPage));
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleApprove = async (id) => {
    setSubmittingId(id);
    try {
      const res = await adminApi.approveReview(id);
      if (res.code === 200) {
        toast.success(res.message || 'Đã phê duyệt đánh giá!');
        triggerReload();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Phê duyệt thất bại!');
    } finally {
      setSubmittingId(null);
    }
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectModalId) return;
    if (rejectReason.trim().length < 3) {
      toast.error('Lý do từ chối phải có ít nhất 3 ký tự!');
      return;
    }

    setSubmittingId(rejectModalId);
    try {
      const res = await adminApi.rejectReview(rejectModalId, rejectReason.trim());
      if (res.code === 200) {
        toast.success(res.message || 'Đã từ chối đánh giá!');
        setRejectModalId(null);
        setRejectReason('');
        triggerReload();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Từ chối đánh giá thất bại!');
    } finally {
      setSubmittingId(null);
    }
  };

  const handleToggleFeatured = async (rev) => {
    setSubmittingId(rev._id);
    try {
      const res = await adminApi.toggleReviewFeatured(rev._id, !rev.isFeatured);
      if (res.code === 200) {
        toast.success(res.message || 'Đã cập nhật trạng thái ghim!');
        triggerReload();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể cập nhật ghim nổi bật!');
    } finally {
      setSubmittingId(null);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Bạn có chắc muốn xóa đánh giá này?')) return;
    setSubmittingId(id);
    try {
      const res = await adminApi.deleteReview(id);
      if (res.code === 200) {
        toast.success(res.message || 'Đã xóa đánh giá!');
        triggerReload();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Xóa đánh giá thất bại!');
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">
            Kiểm Duyệt Phản Hồi
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-serif mt-0.5">
            Đánh Giá Nền Tảng TroNest
          </h1>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Tổng đánh giá</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{counts.total}</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-amber-200/80 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-600">Chờ duyệt</div>
          <div className="text-2xl font-extrabold text-amber-700 mt-1">{counts.pending}</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-emerald-200/80 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Đã duyệt</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">{counts.approved}</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Điểm trung bình</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1 flex items-center gap-1.5">
            <span>{counts.averageRating ? counts.averageRating.toFixed(1) : '0.0'}</span>
            <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value || 'ALL'}
              type="button"
              onClick={() => updateFilter('status', tab.value)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                status === tab.value
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={role}
            onChange={(e) => updateFilter('role', e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600"
          >
            <option value="">Tất cả vai trò</option>
            <option value="CUSTOMER">Khách thuê</option>
            <option value="LANDLORD">Chủ trọ</option>
          </select>

          <form onSubmit={handleSearch} className="flex items-center gap-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm tên, email, nội dung..."
                className="pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 outline-none focus:bg-white focus:border-emerald-600 w-52"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              Lọc
            </button>
          </form>
        </div>
      </div>

      {/* Reviews List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 bg-white/70 rounded-3xl animate-pulse border border-slate-200/60" />
          ))}
        </div>
      ) : reviews.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {reviews.map((rev) => {
            const badge = STATUS_BADGE[rev.status] || STATUS_BADGE.PENDING;
            const authorName = rev.userId?.fullName || 'Người dùng đã xóa';
            const authorEmail = rev.userId?.email || '';
            const busy = submittingId === rev._id;

            return (
              <div
                key={rev._id}
                className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 truncate">{authorName}</span>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                            rev.userRole === 'LANDLORD'
                              ? 'bg-indigo-50 text-indigo-700'
                              : 'bg-sky-50 text-sky-700'
                          }`}
                        >
                          {rev.userRole === 'LANDLORD' ? 'Chủ trọ' : 'Khách thuê'}
                        </span>
                        {rev.isFeatured && (
                          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                            Ghim Trang chủ
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {authorEmail}
                        {rev.authorLabel ? ` • ${rev.authorLabel}` : ''}
                      </div>
                    </div>

                    <span
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full border shrink-0 ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  {/* Stars */}
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-4 h-4 ${
                          s <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'
                        }`}
                      />
                    ))}
                    <span className="text-xs font-bold text-slate-600 ml-1">{rev.rating}/5</span>
                  </div>

                  {/* Content */}
                  <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3.5 rounded-2xl border border-slate-100 m-0">
                    "{rev.content}"
                  </p>

                  {rev.status === 'REJECTED' && rev.rejectReason && (
                    <div className="text-[11px] text-rose-600 bg-rose-50 px-3 py-2 rounded-xl border border-rose-100">
                      <strong>Lý do từ chối:</strong> {rev.rejectReason}
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">
                    {rev.createdAt ? new Date(rev.createdAt).toLocaleDateString('vi-VN') : ''}
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {rev.status !== 'APPROVED' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleApprove(rev._id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Duyệt</span>
                      </button>
                    )}

                    {rev.status !== 'REJECTED' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setRejectModalId(rev._id);
                          setRejectReason(rev.rejectReason || '');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Từ chối</span>
                      </button>
                    )}

                    {rev.status === 'APPROVED' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleFeatured(rev)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 border ${
                          rev.isFeatured
                            ? 'bg-slate-800 text-white border-slate-800 hover:bg-slate-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {rev.isFeatured ? (
                          <>
                            <PinOff className="w-3.5 h-3.5" />
                            <span>Bỏ ghim</span>
                          </>
                        ) : (
                          <>
                            <Pin className="w-3.5 h-3.5" />
                            <span>Ghim trang chủ</span>
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDelete(rev._id)}
                      title="Xóa đánh giá"
                      className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-16 bg-white rounded-3xl border border-slate-200/80 text-slate-400 text-xs space-y-2">
          <MessageSquareQuote className="w-8 h-8 mx-auto text-slate-300" />
          <p className="m-0">Chưa có đánh giá nào khớp bộ lọc hiện tại.</p>
        </div>
      )}

      {/* Pagination */}
      {paging && paging.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => handlePageChange(paging.currentPage - 1)}
            disabled={paging.currentPage <= 1}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold text-slate-600 px-3">
            Trang {paging.currentPage} / {paging.totalPages}
          </span>
          <button
            type="button"
            onClick={() => handlePageChange(paging.currentPage + 1)}
            disabled={paging.currentPage >= paging.totalPages}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectModalId && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4 z-50"
          onClick={() => setRejectModalId(null)}
        >
          <div
            className="bg-white max-w-md w-full p-6 rounded-3xl shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold font-serif text-slate-900 m-0">Từ Chối Đánh Giá</h3>
            <form onSubmit={handleConfirmReject} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Lý do từ chối (*)
                </label>
                <textarea
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  required
                  minLength={3}
                  maxLength={300}
                  placeholder="VD: Nội dung chứa ngôn từ không phù hợp hoặc thông tin quảng cáo..."
                  className="w-full p-3 text-xs font-medium text-slate-800 bg-slate-50 rounded-2xl border border-slate-200 focus:bg-white focus:border-emerald-600 outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectModalId(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingId === rejectModalId}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {submittingId === rejectModalId ? 'Đang xử lý...' : 'Xác Nhận Từ Chối'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

