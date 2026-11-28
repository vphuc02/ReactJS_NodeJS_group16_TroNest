import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { adminApi } from '../../api/adminApi';
import toast from 'react-hot-toast';
import {
  Search,
  Check,
  X,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  ShieldCheck,
  FileSearch,
  RefreshCw,
  Eye,
  Clock,
  Lock,
  Building2
} from 'lucide-react';

const OWNER_TYPE_LABELS = {
  INDIVIDUAL_OWNER: 'Chính chủ',
  SUBLESSOR: 'Cho thuê lại',
  AGENT: 'Môi giới',
  COMPANY: 'Doanh nghiệp'
};

const DECISION_BADGES = {
  AUTO_APPROVED: { label: 'Tự duyệt', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  APPROVED: { label: 'Đã duyệt KYC', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  MANUAL_REVIEW: { label: 'Cần duyệt tay', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  HIGH_RISK: { label: 'Rủi ro cao', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  REJECTED: { label: 'Từ chối KYC', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  UNSUBMITTED: { label: 'Chưa nộp KYC', cls: 'bg-slate-100 text-slate-500 border-slate-200' }
};

export const AdminLandlordListPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [landlords, setLandlords] = useState([]);
  const [counts, setCounts] = useState(null);
  const [paging, setPaging] = useState(null);
  const [loading, setLoading] = useState(true);

  // Modal thẩm định hồ sơ chi tiết
  const [inspectId, setInspectId] = useState(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectData, setInspectData] = useState(null);
  const [reEvaluating, setReEvaluating] = useState(false);

  const status = searchParams.get('status') || '';
  const decision = searchParams.get('decision') || '';
  const sort = searchParams.get('sort') || 'newest';
  const keyword = searchParams.get('keyword') || '';
  const page = parseInt(searchParams.get('page') || '1', 10);
  const [searchInput, setSearchInput] = useState(keyword);

  const fetchLandlords = useCallback(async () => {
    setLoading(true);
    try {
      const params = Object.fromEntries(searchParams.entries());
      const res = await adminApi.getLandlords(params);
      if (res.code === 200 && res.data) {
        setLandlords(res.data.landlords || []);
        setPaging(res.data.paging);
        setCounts(res.data.counts || null);
      }
    } catch (err) {
      console.error('Lỗi tải danh sách chủ trọ:', err);
      toast.error('Không thể tải danh sách chủ trọ!');
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  useEffect(() => {
    fetchLandlords();
  }, [fetchLandlords]);

  const openVerificationModal = async (landlordId) => {
    setInspectId(landlordId);
    setInspectLoading(true);
    setInspectData(null);
    try {
      const res = await adminApi.getLandlordVerification(landlordId);
      if (res.code === 200 && res.data) {
        setInspectData(res.data);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể tải hồ sơ xác minh!');
      setInspectId(null);
    } finally {
      setInspectLoading(false);
    }
  };

  const updateQueryParam = (key, value) => {
    const newParams = new URLSearchParams(searchParams);
    if (value) newParams.set(key, value);
    else newParams.delete(key);
    newParams.set('page', '1');
    setSearchParams(newParams);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    updateQueryParam('keyword', searchInput.trim());
  };

  const handlePageChange = (newPage) => {
    if (!paging || newPage < 1 || newPage > paging.totalPages) return;
    const newParams = new URLSearchParams(searchParams);
    newParams.set('page', String(newPage));
    setSearchParams(newParams);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleApprove = async (id) => {
    try {
      const res = await adminApi.approveLandlord(id);
      if (res.code === 200) {
        toast.success(res.message || 'Đã phê duyệt tài khoản Chủ trọ!');
        fetchLandlords();
        if (inspectId === id) openVerificationModal(id);
      }
    } catch {
      toast.error('Phê duyệt thất bại!');
    }
  };

  const handleReject = async (id) => {
    const reason = window.prompt(
      'Nhập lý do từ chối tài khoản Chủ trọ:',
      'Thông tin đăng ký hoặc ảnh CCCD chưa hợp lệ, vui lòng cập nhật lại.'
    );
    if (reason === null) return;
    try {
      const res = await adminApi.rejectLandlord(id, reason);
      if (res.code === 200) {
        toast.success(res.message || 'Đã từ chối tài khoản!');
        fetchLandlords();
        if (inspectId === id) openVerificationModal(id);
      }
    } catch {
      toast.error('Thao tác thất bại!');
    }
  };

  const handleReEvaluate = async (id) => {
    setReEvaluating(true);
    try {
      const res = await adminApi.reEvaluateLandlord(id);
      if (res.code === 200) {
        toast.success(res.message || 'Đã chấm điểm lại hồ sơ!');
        await openVerificationModal(id);
        fetchLandlords();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Chấm điểm lại thất bại!');
    } finally {
      setReEvaluating(false);
    }
  };

  const handleApproveProof = async (landlordId, proofId) => {
    try {
      const res = await adminApi.approvePropertyProof(landlordId, proofId);
      if (res.code === 200) {
        toast.success(res.message || 'Đã phê duyệt giấy tờ L2!');
        await openVerificationModal(landlordId);
        fetchLandlords();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Duyệt giấy tờ L2 thất bại!');
    }
  };

  const handleRejectProof = async (landlordId, proofId) => {
    const reason = window.prompt('Nhập lý do từ chối giấy tờ quyền cho thuê:', 'Ảnh giấy tờ mờ hoặc tên chủ sở hữu không trùng khớp.');
    if (reason === null) return;
    try {
      const res = await adminApi.rejectPropertyProof(landlordId, proofId, reason);
      if (res.code === 200) {
        toast.success(res.message || 'Đã từ chối giấy tờ!');
        await openVerificationModal(landlordId);
        fetchLandlords();
      }
    } catch {
      toast.error('Thao tác thất bại!');
    }
  };

  const renderRiskBadge = (ver) => {
    if (!ver || ver.decision === 'UNSUBMITTED') {
      return <span className="text-[11px] text-slate-400">Chưa nộp KYC</span>;
    }
    const score = ver.riskScore ?? 0;
    const scoreCls =
      score < 20
        ? 'bg-emerald-100 text-emerald-700'
        : score <= 60
          ? 'bg-amber-100 text-amber-700'
          : 'bg-rose-100 text-rose-700';
    const decMeta = DECISION_BADGES[ver.decision] || DECISION_BADGES.UNSUBMITTED;

    return (
      <div className="space-y-1">
        <div className="flex items-center gap-1.5">
          <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black ${scoreCls}`}>
            Risk {score}/100
          </span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${decMeta.cls}`}>
            {decMeta.label}
          </span>
        </div>
        {ver.faceMatchScore != null && ver.ekycProvider && (
          <p className="text-[10px] text-slate-400">
            eKYC Face: {ver.faceMatchScore}% • {ver.ekycProvider}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">
            eKYC & Hàng Chờ Rủi Ro
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-serif mt-0.5">
            Thẩm Định & Duyệt Chủ Trọ
          </h1>
        </div>
        <button
          type="button"
          onClick={() => updateQueryParam('sort', sort === 'risk_desc' ? 'newest' : 'risk_desc')}
          className={`px-3.5 py-2 rounded-2xl text-xs font-bold border cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
            sort === 'risk_desc'
              ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>{sort === 'risk_desc' ? 'Đang xếp: Rủi ro cao nhất' : 'Xếp ưu tiên theo Risk Score'}</span>
        </button>
      </div>

      {/* Risk Queue Summary Cards */}
      {counts && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => updateQueryParam('decision', decision === 'HIGH_RISK' ? '' : 'HIGH_RISK')}
            className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
              decision === 'HIGH_RISK'
                ? 'bg-rose-50 border-rose-400 ring-1 ring-rose-300'
                : 'bg-white border-slate-200 hover:border-rose-300'
            }`}
          >
            <p className="text-[11px] font-bold text-rose-600">Rủi ro cao (Ưu tiên)</p>
            <p className="text-2xl font-black font-serif text-rose-700 mt-0.5">{counts.highRisk || 0}</p>
          </button>
          <button
            type="button"
            onClick={() => updateQueryParam('decision', decision === 'MANUAL_REVIEW' ? '' : 'MANUAL_REVIEW')}
            className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
              decision === 'MANUAL_REVIEW'
                ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-300'
                : 'bg-white border-slate-200 hover:border-amber-300'
            }`}
          >
            <p className="text-[11px] font-bold text-amber-600">Cần duyệt tay</p>
            <p className="text-2xl font-black font-serif text-amber-700 mt-0.5">{counts.manualReview || 0}</p>
          </button>
          <button
            type="button"
            onClick={() => updateQueryParam('decision', decision === 'AUTO_APPROVED' ? '' : 'AUTO_APPROVED')}
            className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
              decision === 'AUTO_APPROVED'
                ? 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-300'
                : 'bg-white border-slate-200 hover:border-emerald-300'
            }`}
          >
            <p className="text-[11px] font-bold text-emerald-600">Tự động duyệt</p>
            <p className="text-2xl font-black font-serif text-emerald-700 mt-0.5">{counts.autoApproved || 0}</p>
          </button>
          <div className="p-4 rounded-2xl border bg-white border-slate-200">
            <p className="text-[11px] font-bold text-sky-600">Giấy tờ nhà đất (L2) chờ duyệt</p>
            <p className="text-2xl font-black font-serif text-sky-700 mt-0.5">{counts.pendingPropertyProofs || 0}</p>
          </div>
        </div>
      )}

      {/* Filter Tabs & Search */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-2 md:pb-0 scrollbar-none">
          {[
            { label: 'Tất cả', val: '' },
            { label: 'Chờ duyệt', val: 'PENDING' },
            { label: 'Đã duyệt', val: 'APPROVED' },
            { label: 'Từ chối', val: 'REJECTED' }
          ].map((tab) => (
            <button
              key={tab.val}
              type="button"
              onClick={() => updateQueryParam('status', tab.val)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                status === tab.val ? 'bg-emerald-600 text-white shadow-xs' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
          {decision && (
            <button
              type="button"
              onClick={() => updateQueryParam('decision', '')}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 text-white cursor-pointer whitespace-nowrap"
            >
              Bỏ lọc AI ({decision}) ×
            </button>
          )}
        </div>

        <form onSubmit={handleSearch} className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm theo họ tên, email, SĐT..."
            className="w-full pl-9 pr-3 py-2 text-xs font-medium text-slate-800 bg-slate-50 rounded-2xl border border-slate-200 focus:bg-white focus:border-emerald-600 outline-none"
          />
        </form>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 bg-slate-100 rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : landlords.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase font-bold text-[10px] tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-5">Chủ trọ</th>
                  <th className="py-3.5 px-4">Cấp & Chủ thể</th>
                  <th className="py-3.5 px-4">Đánh giá AI / Risk</th>
                  <th className="py-3.5 px-4">Trạng thái</th>
                  <th className="py-3.5 px-5 text-right">Thẩm định / Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {landlords.map((ll) => (
                  <tr key={ll._id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-4 px-5">
                      <div className="flex items-center gap-3">
                        <img
                          src={ll.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80'}
                          alt="Avatar"
                          className="w-10 h-10 rounded-xl object-cover shrink-0 border border-slate-200"
                        />
                        <div className="truncate max-w-[200px]">
                          <p className="font-bold text-slate-900 truncate">{ll.fullName}</p>
                          <p className="text-[11px] text-slate-400 truncate">{ll.email}</p>
                          <p className="text-[11px] text-slate-500">
                            {ll.phone || 'Chưa có SĐT'} • {ll.roomCount || 0} phòng
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-slate-100 text-slate-700">
                          L{ll.verification?.level ?? ll.verificationLevel ?? 0}
                        </span>
                        {ll.verification?.ownerType && (
                          <span className="text-[11px] font-semibold text-slate-600">
                            {OWNER_TYPE_LABELS[ll.verification.ownerType] || ll.verification.ownerType}
                          </span>
                        )}
                      </div>
                      {ll.pendingPropertyProofCount > 0 && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                          +{ll.pendingPropertyProofCount} hồ sơ L2 chờ duyệt
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-4">{renderRiskBadge(ll.verification)}</td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      {ll.status === 'APPROVED' && (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Đã duyệt
                        </span>
                      )}
                      {ll.status === 'PENDING' && (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          Chờ duyệt
                        </span>
                      )}
                      {ll.status === 'REJECTED' && (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          Bị từ chối
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openVerificationModal(ll._id)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] cursor-pointer inline-flex items-center gap-1"
                        title="Xem chi tiết hồ sơ KYC, ảnh CCCD & phân tích rủi ro AI"
                      >
                        <FileSearch className="w-3.5 h-3.5" />
                        <span>Hồ sơ KYC</span>
                      </button>

                      <Link
                        to={`/landlords/${ll._id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center transition-colors"
                        title="Xem trang công khai của chủ trọ"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>

                      {ll.status !== 'APPROVED' && (
                        <button
                          type="button"
                          onClick={() => handleApprove(ll._id)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Duyệt</span>
                        </button>
                      )}

                      {ll.status !== 'REJECTED' && (
                        <button
                          type="button"
                          onClick={() => handleReject(ll._id)}
                          className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 hover:bg-amber-600 hover:text-white font-bold text-[11px] cursor-pointer inline-flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Từ chối</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-16 text-slate-400 text-xs">Không tìm thấy tài khoản chủ trọ nào.</div>
        )}

        {/* Pagination Bar */}
        {paging && paging.totalPages > 1 && (
          <div className="p-4 sm:p-5 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs bg-slate-50/60">
            <span className="text-slate-500 text-[11px]">
              Hiển thị <strong className="text-slate-800">{landlords.length}</strong> trên tổng số{' '}
              <strong className="text-slate-800">{paging.total || 0}</strong> chủ trọ
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => handlePageChange(page - 1)}
                className="p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {Array.from({ length: paging.totalPages }, (_, i) => i + 1).map((p) => {
                if (p === 1 || p === paging.totalPages || (p >= page - 1 && p <= page + 1)) {
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handlePageChange(p)}
                      className={`min-w-8 h-8 px-2.5 rounded-xl font-bold transition-all cursor-pointer ${
                        page === p
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {p}
                    </button>
                  );
                } else if (p === page - 2 || p === page + 2) {
                  return <span key={p} className="px-1 text-slate-400">...</span>;
                }
                return null;
              })}

              <button
                type="button"
                disabled={page >= paging.totalPages}
                onClick={() => handlePageChange(page + 1)}
                className="p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Verification Inspection Modal */}
      {inspectId && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInspectId(null)}
        >
          <div
            className="bg-white rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-md px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                  Hồ Sơ Thẩm Định Chủ Trọ (Audit Logged)
                </p>
                <h2 className="text-lg font-extrabold text-slate-900 font-serif">
                  {inspectData?.landlord?.fullName || 'Đang tải hồ sơ...'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectId(null)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-6 text-xs">
              {inspectLoading ? (
                <div className="space-y-4">
                  <div className="h-24 bg-slate-100 rounded-2xl animate-pulse" />
                  <div className="h-44 bg-slate-100 rounded-2xl animate-pulse" />
                </div>
              ) : !inspectData?.verification ? (
                <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                  <Clock className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="font-bold text-slate-700">Chủ trọ này chưa nộp hồ sơ định danh KYC.</p>
                  <p className="text-slate-500">
                    Bạn vẫn có thể duyệt thủ công hoặc yêu cầu chủ trọ hoàn tất xác minh tại Kênh Chủ Trọ.
                  </p>
                </div>
              ) : (
                <>
                  {/* Panel phân tích AI & Risk Score */}
                  <div className="p-5 rounded-2xl bg-slate-900 text-white space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-14 h-14 rounded-2xl flex flex-col items-center justify-center font-black ${
                            inspectData.verification.riskScore < 20
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                              : inspectData.verification.riskScore <= 60
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                                : 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                          }`}
                        >
                          <span className="text-lg leading-none">{inspectData.verification.riskScore}</span>
                          <span className="text-[9px] font-bold opacity-80">/ 100</span>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase font-bold tracking-wider text-emerald-400">
                            Đề xuất tự động: {inspectData.verification.decision} (Cấp L{inspectData.verification.level})
                          </p>
                          <p className="text-xs text-slate-300 mt-1">
                            {inspectData.verification.ekyc?.summary || 'Chưa có nhận xét eKYC.'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={reEvaluating}
                        onClick={() => handleReEvaluate(inspectId)}
                        className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-[11px] cursor-pointer inline-flex items-center gap-1.5 shrink-0"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${reEvaluating ? 'animate-spin' : ''}`} />
                        <span>Chấm điểm lại</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-slate-800">
                      <div className="p-2.5 rounded-xl bg-slate-800/70">
                        <p className="text-[10px] text-slate-400">Face Match</p>
                        <p className="text-sm font-black text-white">
                          {inspectData.verification.ekyc?.faceMatchScore ?? 0}%
                        </p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-800/70">
                        <p className="text-[10px] text-slate-400">Liveness</p>
                        <p className="text-sm font-black text-white">
                          {inspectData.verification.ekyc?.livenessScore ?? 0}%
                        </p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-800/70">
                        <p className="text-[10px] text-slate-400">Khớp họ tên</p>
                        <p className="text-sm font-black text-white">
                          {inspectData.verification.ekyc?.nameMatchScore ?? 0}%
                        </p>
                      </div>
                    </div>

                    {inspectData.verification.riskReasons?.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[10px] font-bold uppercase text-slate-400">Chi tiết các yếu tố tính điểm:</p>
                        <ul className="space-y-1 text-[11px] text-slate-200">
                          {inspectData.verification.riskReasons.map((r, i) => (
                            <li key={i}>• {r}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Thông tin định danh (số CCCD đã che) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                    <div className="space-y-1.5">
                      <p className="font-bold text-slate-900">Thông tin CCCD (đã mã hóa AES-256)</p>
                      <p>Họ tên: <strong>{inspectData.verification.idCard?.fullName || '—'}</strong></p>
                      <p>
                        Số CCCD:{' '}
                        <strong className="font-mono">{inspectData.verification.idCard?.numberMasked || '—'}</strong>
                      </p>
                      <p>
                        Ngày sinh:{' '}
                        <strong>
                          {inspectData.verification.idCard?.dob
                            ? new Date(inspectData.verification.idCard.dob).toLocaleDateString('vi-VN')
                            : '—'}
                        </strong>
                      </p>
                      <p>
                        Hạn CCCD:{' '}
                        <strong>
                          {inspectData.verification.idCard?.expiryDate
                            ? new Date(inspectData.verification.idCard.expiryDate).toLocaleDateString('vi-VN')
                            : '—'}
                        </strong>
                      </p>
                      <p>Địa chỉ: <strong>{inspectData.verification.idCard?.address || '—'}</strong></p>
                    </div>
                    <div className="space-y-1.5">
                      <p className="font-bold text-slate-900">Liên hệ & Ngữ cảnh nộp hồ sơ</p>
                      <p>
                        Loại chủ thể:{' '}
                        <strong>{OWNER_TYPE_LABELS[inspectData.verification.ownerType] || '—'}</strong>
                      </p>
                      <p>
                        SĐT OTP: <strong>{inspectData.verification.phone?.number || '—'}</strong>{' '}
                        {inspectData.verification.phone?.verifiedAt ? (
                          <span className="text-emerald-600 font-bold">(Đã xác thực)</span>
                        ) : (
                          <span className="text-rose-600 font-bold">(Chưa xác thực)</span>
                        )}
                      </p>
                      {inspectData.verification.bankAccount?.accountHolderName && (
                        <p>
                          Ngân hàng: <strong>{inspectData.verification.bankAccount.bankName}</strong> —{' '}
                          {inspectData.verification.bankAccount.accountHolderName} (
                          {inspectData.verification.bankAccount.accountNumberMasked})
                        </p>
                      )}
                      <p className="text-slate-500">
                        IP nộp: {inspectData.verification.submittedIp || '—'} • Device:{' '}
                        {inspectData.verification.deviceFingerprint || '—'}
                      </p>
                    </div>
                  </div>

                  {/* Ảnh giấy tờ Private */}
                  <div className="space-y-2">
                    <p className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-emerald-600" />
                      Ảnh giấy tờ bảo mật (mọi lượt mở ảnh đều được ghi Audit Log)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {[
                        { label: 'CCCD Mặt Trước', file: inspectData.verification.idCard?.frontFile },
                        { label: 'CCCD Mặt Sau', file: inspectData.verification.idCard?.backFile },
                        { label: 'Ảnh Selfie', file: inspectData.verification.idCard?.selfieFile }
                      ].map((doc) => (
                        <div key={doc.label} className="p-2.5 rounded-2xl border border-slate-200 bg-white space-y-1.5">
                          <p className="font-bold text-[11px] text-slate-700">{doc.label}</p>
                          {doc.file?.key ? (
                            <>
                              <a
                                href={adminApi.getAdminPrivateFileUrl(inspectId, doc.file.key)}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <img
                                  src={adminApi.getAdminPrivateFileUrl(inspectId, doc.file.key)}
                                  alt={doc.label}
                                  className="w-full h-36 object-cover rounded-xl border border-slate-100"
                                />
                              </a>
                              <p className="text-[10px] text-slate-400">
                                {doc.file.width}×{doc.file.height}px • Sharpness: {doc.file.sharpness}
                              </p>
                            </>
                          ) : (
                            <div className="h-36 rounded-xl bg-slate-50 flex items-center justify-center text-slate-400">
                              Chưa tải lên
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Giấy tờ chứng minh quyền cho thuê L2 */}
                  <div className="space-y-2.5">
                    <p className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-sky-600" />
                      Giấy tờ chứng minh quyền cho thuê L2 ({inspectData.propertyProofs?.length || 0})
                    </p>
                    {inspectData.propertyProofs?.length > 0 ? (
                      <div className="space-y-2.5">
                        {inspectData.propertyProofs.map((proof) => (
                          <div key={proof._id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <p className="font-bold text-slate-900">
                                  {proof.address}, {proof.district ? `${proof.district}, ` : ''}{proof.province}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  Loại: <strong>{proof.docType}</strong> • Đứng tên: <strong>{proof.declaredOwnerName}</strong>
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {(proof.docFiles || []).map((f, idx) => (
                                  <a
                                    key={f.key}
                                    href={adminApi.getAdminPrivateFileUrl(inspectId, f.key)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1 no-underline"
                                  >
                                    <Eye className="w-3 h-3" /> Ảnh {idx + 1}
                                  </a>
                                ))}
                                {proof.status !== 'APPROVED' && (
                                  <button
                                    type="button"
                                    onClick={() => handleApproveProof(inspectId, proof._id)}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Duyệt L2
                                  </button>
                                )}
                                {proof.status !== 'REJECTED' && (
                                  <button
                                    type="button"
                                    onClick={() => handleRejectProof(inspectId, proof._id)}
                                    className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-600 hover:text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Từ chối
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="text-[11px] text-sky-800 bg-sky-50 border border-sky-200 rounded-xl px-3 py-1.5">
                              <strong>Đối chiếu AI:</strong> {proof.aiNote}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-400">Chưa nộp giấy tờ quyền cho thuê L2.</p>
                    )}
                  </div>

                  {/* Audit Logs */}
                  {inspectData.verification.accessLogs?.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-200">
                      <p className="font-bold text-slate-700 text-[11px]">
                        Nhật ký truy cập dữ liệu nhạy cảm gần đây (NĐ 13/2023)
                      </p>
                      <div className="max-h-28 overflow-y-auto space-y-1 text-[10px] text-slate-500">
                        {inspectData.verification.accessLogs.map((log, i) => (
                          <div key={i} className="flex items-center justify-between gap-2">
                            <span>
                              <strong>{log.adminName}</strong> — {log.action} {log.fileKey ? `(${log.fileKey})` : ''}
                            </span>
                            <span>{new Date(log.at).toLocaleString('vi-VN')}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Modal Footer Actions */}
              {inspectData?.landlord && (
                <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => handleReject(inspectId)}
                    className="px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-600 hover:text-white font-bold text-xs cursor-pointer"
                  >
                    Từ chối chủ trọ
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApprove(inspectId)}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Phê duyệt Chủ trọ</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
