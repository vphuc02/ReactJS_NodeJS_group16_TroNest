import React, { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { roommateApi } from '../../api/roommateApi';
import { ROOMMATE_STATUS_META, formatVndMonthly } from '../../utils/roommateLabels';
import { handleRoomImageError } from '../../utils/avatar';
import toast from 'react-hot-toast';
import { PlusCircle, Search, FileEdit, Trash2, CheckCircle2, Send, Eye, AlertCircle, Lock, ArrowLeft } from 'lucide-react';

export const MyRoommatesPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const [posts, setPosts] = useState([]);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);

  const status = searchParams.get('status') || '';
  const keyword = searchParams.get('keyword') || '';
  const [searchInput, setSearchInput] = useState(keyword);

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    try {
      const params = Object.fromEntries(searchParams.entries());
      const res = await roommateApi.getMyPosts(params);
      if (res.code === 200 && res.data) {
        setPosts(res.data.posts || []);
        setCounts(res.data.counts || {});
      }
    } catch {
      toast.error('Không thể tải danh sách bài tìm bạn ghép!');
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  const handleStatusTab = (val) => {
    const next = new URLSearchParams(searchParams);
    if (val) next.set('status', val);
    else next.delete('status');
    next.set('page', '1');
    setSearchParams(next);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    const next = new URLSearchParams(searchParams);
    if (searchInput.trim()) next.set('keyword', searchInput.trim());
    else next.delete('keyword');
    next.set('page', '1');
    setSearchParams(next);
  };

  const handleSubmitForApproval = async (id) => {
    try {
      const res = await roommateApi.submitPost(id);
      if (res.code === 200) {
        toast.success(res.message);
        fetchPosts();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gửi duyệt thất bại!');
    }
  };

  const handleClosePost = async (id) => {
    if (!window.confirm('Đánh dấu bài đăng này là đã tìm đủ bạn ghép?')) return;
    try {
      const res = await roommateApi.closePost(id);
      if (res.code === 200) {
        toast.success(res.message);
        fetchPosts();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Thao tác thất bại!');
    }
  };

  const handleDelete = async (id, title) => {
    if (!window.confirm(`Xóa bài tìm bạn ghép "${title}"?`)) return;
    try {
      const res = await roommateApi.deletePost(id);
      if (res.code === 200) {
        toast.success(res.message);
        fetchPosts();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Xóa bài thất bại!');
    }
  };

  const createLink = '/roommates/create';
  const editPrefix = '/roommates/edit';

  return (
    <div className="max-w-6xl mx-auto px-4 pt-4 pb-16 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            to="/roommates"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8C6239] hover:underline no-underline mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Trang Tìm Bạn Ghép Trọ</span>
          </Link>
          <span className="block text-[11px] font-bold uppercase tracking-wider text-[#A67C52]">
            Quản Lý Tìm Bạn Ghép Trọ
          </span>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#1C1B19] mt-0.5 m-0">
            Bài Tìm Bạn Ghép Của Tôi
          </h1>
        </div>

        <Link
          to={createLink}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#8C6239] hover:bg-[#6E4B26] text-white text-xs font-bold no-underline shadow-md shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Đăng Bài Tìm Bạn Ghép</span>
        </Link>
      </div>

      {/* Filter bar */}
      <div className="bg-white p-4 rounded-3xl border border-[#E6DFD3] shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          {[
            { label: `Tất cả (${counts.all || 0})`, val: '' },
            { label: `Đã duyệt (${counts.approved || 0})`, val: 'APPROVED' },
            { label: `Chờ duyệt (${counts.pending || 0})`, val: 'PENDING' },
            { label: `Cần sửa (${counts.rejected || 0})`, val: 'REJECTED' },
            { label: `Bản nháp (${counts.draft || 0})`, val: 'DRAFT' },
            { label: `Đã đủ (${counts.closed || 0})`, val: 'CLOSED' }
          ].map((tab) => (
            <button
              key={tab.val}
              type="button"
              onClick={() => handleStatusTab(tab.val)}
              className={`px-3.5 py-2 rounded-2xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                status === tab.val
                  ? 'bg-[#A67C52] text-white shadow-xs'
                  : 'bg-[#FAF7F2] text-slate-600 hover:bg-[#EFE9DF]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearch} className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm bài đăng..."
            className="w-full pl-9 pr-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none focus:bg-white focus:border-[#A67C52]"
          />
        </form>
      </div>

      {/* List */}
      <div className="bg-white rounded-3xl border border-[#E6DFD3] shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 bg-slate-100 rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : posts.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {posts.map((post) => {
              const meta = ROOMMATE_STATUS_META[post.status] || ROOMMATE_STATUS_META.PENDING;
              return (
                <div key={post._id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#FAF7F2]/40">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <img
                      src={post.thumbnail || post.images?.[0] || '/client/assets/images/product-1.jpg'}
                      alt={post.title}
                      className="w-16 h-16 rounded-2xl object-cover border border-[#E6DFD3] shrink-0"
                      onError={handleRoomImageError}
                    />
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                        <span className="text-xs font-bold text-[#8C6239]">
                          {formatVndMonthly(post.rentPerPerson)}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          • Cần {post.neededSlots} người • {post.views || 0} lượt xem
                        </span>
                      </div>

                      <Link
                        to={`/roommates/detail/${post._id}`}
                        className="text-sm font-bold text-[#1C1B19] hover:text-[#8C6239] no-underline block truncate"
                      >
                        {post.title}
                      </Link>
                      <p className="text-xs text-slate-500 m-0 truncate">
                        {[post.address, post.ward, post.province].filter(Boolean).join(', ')}
                      </p>

                      {post.status === 'REJECTED' && post.rejectReason && (
                        <div className="mt-1.5 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span><strong>Lý do từ chối:</strong> {post.rejectReason}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      to={`/roommates/detail/${post._id}`}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-[#FAF7F2] text-slate-700 text-xs font-bold flex items-center gap-1 no-underline"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Xem</span>
                    </Link>

                    {(post.status === 'DRAFT' || post.status === 'REJECTED') && (
                      <button
                        type="button"
                        onClick={() => handleSubmitForApproval(post._id)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Gửi duyệt</span>
                      </button>
                    )}

                    {post.status === 'APPROVED' && (
                      <button
                        type="button"
                        onClick={() => handleClosePost(post._id)}
                        className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Đã đủ người</span>
                      </button>
                    )}

                    <Link
                      to={`${editPrefix}/${post._id}`}
                      className="px-3 py-1.5 rounded-xl border border-[#A67C52]/30 bg-white hover:bg-[#FAF7F2] text-[#A67C52] text-xs font-bold flex items-center gap-1 no-underline"
                    >
                      <FileEdit className="w-3.5 h-3.5" />
                      <span>Sửa</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => handleDelete(post._id, post.title)}
                      className="p-2 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 cursor-pointer"
                      title="Xóa bài"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-14 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700 m-0">Bạn chưa có bài tìm bạn ghép trọ nào</p>
            <Link
              to={createLink}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-[#8C6239] text-white text-xs font-bold no-underline"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Đăng bài tìm bạn ghép ngay</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};
