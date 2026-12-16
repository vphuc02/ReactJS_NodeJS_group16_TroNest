import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { adminApi } from '../../api/adminApi';
import {
  ROOMMATE_STATUS_META,
  formatVndMonthly,
  GENDER_LABELS,
  OCCUPATION_LABELS,
  buildLifestyleHighlights
} from '../../utils/roommateLabels';
import { handleRoomImageError } from '../../utils/avatar';
import toast from 'react-hot-toast';
import { Search, Check, X, Trash2, Eye, ChevronLeft, ChevronRight, ArrowUpRight } from 'lucide-react';

export const AdminRoommateListPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [posts, setPosts] = useState([]);
  const [counts, setCounts] = useState({});
  const [paging, setPaging] = useState(null);
  const [loading, setLoading] = useState(true);
  const [inspectPost, setInspectPost] = useState(null);

  const status = searchParams.get('status') || '';
  const authorRole = searchParams.get('authorRole') || '';
  const keyword = searchParams.get('keyword') || '';
  const [searchInput, setSearchInput] = useState(keyword);

  const fetchRoommates = useCallback(async () => {
    setLoading(true);
    try {
      const params = Object.fromEntries(searchParams.entries());
      const res = await adminApi.getRoommates(params);
      if (res.code === 200 && res.data) {
        setPosts(res.data.posts || []);
        setCounts(res.data.counts || {});
        setPaging(res.data.paging);
      }
    } catch {
      toast.error('Không thể tải danh sách bài ghép trọ!');
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  useEffect(() => {
    fetchRoommates();
  }, [fetchRoommates]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.set('page', '1');
    setSearchParams(next);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    updateParam('keyword', searchInput.trim());
  };

  const handleApprove = async (id) => {
    try {
      const res = await adminApi.approveRoommate(id);
      if (res.code === 200) {
        toast.success(res.message);
        setInspectPost(null);
        fetchRoommates();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Duyệt bài thất bại!');
    }
  };

  const handleReject = async (id) => {
    const reason = window.prompt(
      'Nhập lý do từ chối bài tìm bạn ghép:',
      'Thông tin phòng hoặc yêu cầu sinh hoạt chưa rõ ràng.'
    );
    if (reason === null) return;
    try {
      const res = await adminApi.rejectRoommate(id, reason);
      if (res.code === 200) {
        toast.success(res.message);
        setInspectPost(null);
        fetchRoommates();
      }
    } catch {
      toast.error('Từ chối bài thất bại!');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Xóa vĩnh viễn bài tìm bạn ghép trọ này?')) return;
    try {
      const res = await adminApi.deleteRoommate(id);
      if (res.code === 200) {
        toast.success(res.message);
        setInspectPost(null);
        fetchRoommates();
      }
    } catch {
      toast.error('Xóa bài thất bại!');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">
          Kiểm Duyệt Cộng Đồng Ở Ghép
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-serif mt-0.5 m-0">
          Duyệt Bài Tìm Bạn Ghép Trọ
        </h1>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            {[
              { label: `Tất cả (${counts.all || 0})`, val: '' },
              { label: `Chờ duyệt (${counts.pending || 0})`, val: 'PENDING' },
              { label: `Đã duyệt (${counts.approved || 0})`, val: 'APPROVED' },
              { label: `Từ chối (${counts.rejected || 0})`, val: 'REJECTED' },
              { label: `Đã đủ (${counts.closed || 0})`, val: 'CLOSED' }
            ].map((tab) => (
              <button
                key={tab.val}
                type="button"
                onClick={() => updateParam('status', tab.val)}
                className={`px-3.5 py-2 rounded-2xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                  status === tab.val
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={authorRole}
              onChange={(e) => updateParam('authorRole', e.target.value)}
              className="px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="">Tất cả vai trò đăng</option>
              <option value="CUSTOMER">Khách hàng đăng</option>
              <option value="LANDLORD">Chủ trọ đăng</option>
            </select>

            <form onSubmit={handleSearch} className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm tiêu đề, người đăng..."
                className="w-full pl-9 pr-4 py-2.5 text-xs bg-slate-50 rounded-2xl border border-slate-200 outline-none focus:bg-white focus:border-emerald-500"
              />
            </form>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 bg-slate-100 rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : posts.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase font-bold text-[10px] tracking-wider border-b border-slate-100">
                <tr>
                  <th className="py-3.5 px-5">Bài đăng & Địa chỉ</th>
                  <th className="py-3.5 px-4">Người đăng</th>
                  <th className="py-3.5 px-4">Chi phí / Cần</th>
                  <th className="py-3.5 px-4">Trạng thái</th>
                  <th className="py-3.5 px-5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {posts.map((post) => {
                  const meta = ROOMMATE_STATUS_META[post.status] || ROOMMATE_STATUS_META.PENDING;
                  const author = post.authorId || {};
                  return (
                    <tr key={post._id} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-5 max-w-xs">
                        <div className="flex items-start gap-3">
                          <img
                            src={post.thumbnail || post.images?.[0] || '/client/assets/images/product-1.jpg'}
                            alt={post.title}
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                            onError={handleRoomImageError}
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 line-clamp-1 m-0">{post.title}</p>
                            <p className="text-[11px] text-slate-500 line-clamp-1 m-0 mt-0.5">
                              {[post.address, post.ward, post.province].filter(Boolean).join(', ')}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-bold text-slate-800 m-0">{author.fullName || 'N/A'}</p>
                        <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                          {post.authorRole === 'LANDLORD' ? 'Chủ trọ' : 'Khách hàng'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-bold text-emerald-700 m-0">{formatVndMonthly(post.rentPerPerson)}</p>
                        <span className="text-[11px] text-slate-500">Cần {post.neededSlots} người</span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => setInspectPost(post)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-[11px] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Chi tiết</span>
                        </button>

                        {post.status === 'APPROVED' && (
                          <Link
                            to={`/roommates/detail/${post._id}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                            title="Mở trang công khai"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                        )}

                        {post.status !== 'APPROVED' && (
                          <button
                            type="button"
                            onClick={() => handleApprove(post._id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Duyệt</span>
                          </button>
                        )}

                        {post.status !== 'REJECTED' && (
                          <button
                            type="button"
                            onClick={() => handleReject(post._id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-700 font-bold text-[11px] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Từ chối</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleDelete(post._id)}
                          className="inline-flex items-center p-1.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 cursor-pointer"
                          title="Xóa bài"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-14 text-center text-slate-400 text-xs">
            Không có bài đăng tìm bạn ghép nào phù hợp.
          </div>
        )}
      </div>

      {/* Pagination */}
      {paging && paging.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={paging.currentPage <= 1}
            onClick={() => updateParam('page', String(paging.currentPage - 1))}
            className="p-2 rounded-xl bg-white border border-slate-200 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold text-slate-600 px-2">
            Trang {paging.currentPage} / {paging.totalPages}
          </span>
          <button
            type="button"
            disabled={paging.currentPage >= paging.totalPages}
            onClick={() => updateParam('page', String(paging.currentPage + 1))}
            className="p-2 rounded-xl bg-white border border-slate-200 disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Modal Xem Chi Tiết để Admin thẩm định */}
      {inspectPost && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInspectPost(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <span className="text-[11px] font-bold uppercase text-emerald-600">
                  Chi Tiết Thẩm Định Bài Ghép Trọ
                </span>
                <h2 className="text-xl font-serif font-bold text-slate-900 m-0 mt-0.5">
                  {inspectPost.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectPost(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Hình ảnh */}
            <div className="grid grid-cols-3 gap-2">
              {(inspectPost.images?.length ? inspectPost.images : [inspectPost.thumbnail]).map((img, i) => (
                <img
                  key={i}
                  src={img}
                  alt="Preview"
                  className="h-28 w-full object-cover rounded-xl border border-slate-200"
                  onError={handleRoomImageError}
                />
              ))}
            </div>

            {/* Thông tin phòng & Người đăng */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                <strong className="block text-slate-900">Thông tin phòng</strong>
                <p className="m-0">Giá/người: <strong>{formatVndMonthly(inspectPost.rentPerPerson)}</strong></p>
                <p className="m-0">Địa chỉ: {[inspectPost.address, inspectPost.ward, inspectPost.province].filter(Boolean).join(', ')}</p>
                <p className="m-0">Diện tích: {inspectPost.area} m² • Cần {inspectPost.neededSlots} người</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                <strong className="block text-slate-900">Người đăng tìm ghép</strong>
                <p className="m-0">Họ tên: <strong>{inspectPost.authorId?.fullName}</strong> ({inspectPost.authorRole})</p>
                <p className="m-0">
                  {GENDER_LABELS[inspectPost.posterInfo?.gender] || 'Khác'} •{' '}
                  {OCCUPATION_LABELS[inspectPost.posterInfo?.occupation] || 'Thành viên'}
                </p>
                {inspectPost.posterInfo?.workplaceOrSchool && (
                  <p className="m-0">Nơi học/làm: {inspectPost.posterInfo.workplaceOrSchool}</p>
                )}
              </div>
            </div>

            {/* Thói quen sinh hoạt */}
            <div className="space-y-2">
              <strong className="text-xs text-slate-900 block">Thói quen ăn ở & Giờ giấc sinh hoạt</strong>
              <div className="flex flex-wrap gap-1.5">
                {buildLifestyleHighlights(inspectPost.lifestyle).map((h) => (
                  <span
                    key={h.key}
                    className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-medium"
                  >
                    {h.label}
                  </span>
                ))}
              </div>
              {inspectPost.lifestyle?.curfewNote && (
                <p className="text-xs text-slate-600 m-0">Giờ giấc: {inspectPost.lifestyle.curfewNote}</p>
              )}
              {inspectPost.roomDescription && (
                <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl m-0 whitespace-pre-line">
                  {inspectPost.roomDescription}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => handleReject(inspectPost._id)}
                className="px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold cursor-pointer"
              >
                Từ chối bài
              </button>
              <button
                type="button"
                onClick={() => handleApprove(inspectPost._id)}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Phê duyệt công khai
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
