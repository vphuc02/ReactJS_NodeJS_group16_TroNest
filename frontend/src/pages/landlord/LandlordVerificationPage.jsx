import React, { useState, useEffect, useCallback } from 'react';
import { landlordApi } from '../../api/landlordApi';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';
import {
  ShieldCheck,
  Phone,
  Upload,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building2,
  Lock,
  Sparkles,
  FileText,
  Eye,
  XCircle,
  ScanLine
} from 'lucide-react';

const OWNER_TYPE_OPTIONS = [
  { value: 'INDIVIDUAL_OWNER', label: 'Chính chủ sở hữu', desc: 'Đứng tên trên sổ đỏ / hợp đồng mua bán' },
  { value: 'SUBLESSOR', label: 'Thuê nguyên căn cho thuê lại', desc: 'Có hợp đồng cho phép cho thuê lại' },
  { value: 'AGENT', label: 'Môi giới / Quản lý hộ', desc: 'Được chủ nhà ủy quyền quản lý' },
  { value: 'COMPANY', label: 'Doanh nghiệp / Công ty', desc: 'Có Giấy phép kinh doanh & MST (L3)' }
];

const PROPERTY_DOC_OPTIONS = [
  { value: 'RED_BOOK', label: 'Sổ đỏ / Sổ hồng (GCN QSDĐ)' },
  { value: 'SALE_CONTRACT', label: 'Hợp đồng mua bán nhà đất' },
  { value: 'AUTHORIZATION', label: 'Giấy ủy quyền cho thuê' },
  { value: 'SUBLEASE_CONTRACT', label: 'Hợp đồng thuê nguyên căn cho phép cho thuê lại' },
  { value: 'UTILITY_BILL', label: 'Hóa đơn điện / nước đứng tên địa chỉ cho thuê' }
];

const DECISION_META = {
  UNSUBMITTED: {
    label: 'Chưa nộp hồ sơ',
    cls: 'bg-slate-100 text-slate-600 border-slate-200'
  },
  AUTO_APPROVED: {
    label: 'Đã duyệt tự động (eKYC)',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  },
  APPROVED: {
    label: 'Admin đã phê duyệt',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  },
  MANUAL_REVIEW: {
    label: 'Đang chờ Admin thẩm định',
    cls: 'bg-amber-50 text-amber-700 border-amber-200'
  },
  HIGH_RISK: {
    label: 'Đang kiểm tra tăng cường',
    cls: 'bg-rose-50 text-rose-700 border-rose-200'
  },
  REJECTED: {
    label: 'Cần bổ sung / Bị từ chối',
    cls: 'bg-rose-50 text-rose-700 border-rose-200'
  }
};

const getSimpleDeviceFingerprint = () => {
  try {
    const raw = [
      navigator.userAgent,
      navigator.language,
      window.screen?.width,
      window.screen?.height,
      Intl.DateTimeFormat().resolvedOptions().timeZone
    ].join('|');
    let hash = 0;
    for (let i = 0; i < raw.length; i += 1) {
      hash = (hash << 5) - hash + raw.charCodeAt(i);
      hash |= 0;
    }
    return `web-${Math.abs(hash).toString(16)}`;
  } catch {
    return 'web-unknown';
  }
};

export const LandlordVerificationPage = () => {
  const { user, refreshUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [statusData, setStatusData] = useState(null);

  // Bước 1: OTP SĐT
  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpPreview, setDevOtpPreview] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);

  // Bước 2: Hồ sơ L1 (CCCD + Selfie)
  const [uploadingSlot, setUploadingSlot] = useState('');
  const [extractingOcr, setExtractingOcr] = useState(false);
  const [ocrInfo, setOcrInfo] = useState(null);
  const [autoFilledFields, setAutoFilledFields] = useState({});
  const [submittingKyc, setSubmittingKyc] = useState(false);
  const [failedHardChecks, setFailedHardChecks] = useState([]);
  const [form, setForm] = useState({
    ownerType: 'INDIVIDUAL_OWNER',
    fullName: '',
    idNumber: '',
    dob: '',
    address: '',
    issueDate: '',
    expiryDate: '',
    bankName: '',
    accountNumber: '',
    accountHolderName: '',
    taxCode: '',
    companyName: '',
    representativeName: '',
    consentAccepted: false
  });

  // Bước 3: Giấy tờ quyền cho thuê L2
  const [proofForm, setProofForm] = useState({
    province: 'Hà Nội',
    district: '',
    ward: '',
    address: '',
    docType: 'RED_BOOK',
    declaredOwnerName: ''
  });
  const [proofFiles, setProofFiles] = useState([]);
  const [submittingProof, setSubmittingProof] = useState(false);

  const loadVerification = useCallback(async () => {
    setLoading(true);
    try {
      const res = await landlordApi.getVerification();
      if (res.code === 200 && res.data) {
        setStatusData(res.data);
        const ver = res.data.verification;
        if (ver) {
          setPhoneInput(ver.phone?.number || user?.phone || '');
          setForm((prev) => ({
            ...prev,
            ownerType: ver.ownerType || 'INDIVIDUAL_OWNER',
            fullName: ver.idCard?.fullName || user?.fullName || '',
            dob: ver.idCard?.dob ? String(ver.idCard.dob).slice(0, 10) : '',
            address: ver.idCard?.address || user?.address || '',
            issueDate: ver.idCard?.issueDate ? String(ver.idCard.issueDate).slice(0, 10) : '',
            expiryDate: ver.idCard?.expiryDate ? String(ver.idCard.expiryDate).slice(0, 10) : '',
            bankName: ver.bankAccount?.bankName || '',
            accountHolderName: ver.bankAccount?.accountHolderName || '',
            taxCode: ver.businessLicense?.taxCode || '',
            companyName: ver.businessLicense?.companyName || '',
            representativeName: ver.businessLicense?.representativeName || '',
            consentAccepted: Boolean(ver.consentAt)
          }));
          setProofForm((prev) => ({
            ...prev,
            declaredOwnerName: prev.declaredOwnerName || ver.idCard?.fullName || user?.fullName || ''
          }));
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể tải trạng thái xác minh chủ trọ!');
    } finally {
      setLoading(false);
    }
  }, [user?.fullName, user?.phone, user?.address]);

  useEffect(() => {
    loadVerification();
  }, [loadVerification]);

  const handleSendOtp = async () => {
    if (!phoneInput.trim()) {
      toast.error('Vui lòng nhập số điện thoại!');
      return;
    }
    setOtpLoading(true);
    try {
      const res = await landlordApi.sendPhoneOtp(phoneInput.trim());
      if (res.code === 200) {
        setOtpSent(true);
        setDevOtpPreview(res.devOtp || '');
        toast.success(res.message || 'Đã gửi mã OTP!');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gửi mã OTP thất bại!');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpInput.trim()) {
      toast.error('Vui lòng nhập mã OTP 6 chữ số!');
      return;
    }
    setOtpLoading(true);
    try {
      const res = await landlordApi.verifyPhoneOtp(phoneInput.trim(), otpInput.trim());
      if (res.code === 200) {
        toast.success(res.message || 'Xác thực số điện thoại thành công!');
        setOtpSent(false);
        setOtpInput('');
        setDevOtpPreview('');
        await loadVerification();
        await refreshUser();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Mã OTP không chính xác!');
    } finally {
      setOtpLoading(false);
    }
  };

  const applyOcrResult = (ocr) => {
    if (!ocr) return;
    setOcrInfo(ocr);
    if (ocr.status === 'EXTRACTED' && ocr.fields) {
      const f = ocr.fields;
      const filledMap = {};
      setForm((prev) => {
        const next = { ...prev };
        ['fullName', 'idNumber', 'dob', 'address', 'issueDate', 'expiryDate'].forEach((key) => {
          if (f[key]) {
            next[key] = f[key];
            filledMap[key] = true;
          }
        });
        return next;
      });
      setAutoFilledFields((prev) => ({ ...prev, ...filledMap }));
      if (f.fullName) {
        setProofForm((prev) => ({ ...prev, declaredOwnerName: f.fullName }));
      }
    }
  };

  const handleUploadDoc = async (docType, file) => {
    if (!file) return;
    setUploadingSlot(docType);
    try {
      const res = await landlordApi.uploadKycDoc(docType, file);
      if (res.code === 200) {
        toast.success(res.message || 'Đã tải ảnh lên kho bảo mật!');
        if (res.warning) {
          toast(res.warning, { icon: '⚠️' });
        }
        // Cập nhật lại danh sách file mà không ghi đè mất các trường user / AI đang điền
        const refreshed = await landlordApi.getVerification();
        if (refreshed.code === 200 && refreshed.data) {
          setStatusData(refreshed.data);
        }
        if (res.ocr) {
          applyOcrResult(res.ocr);
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Tải ảnh thất bại!');
    } finally {
      setUploadingSlot('');
    }
  };

  const handleExtractFromIdCard = async () => {
    setExtractingOcr(true);
    try {
      const res = await landlordApi.extractIdCard();
      if (res.code === 200 && res.ocr) {
        applyOcrResult(res.ocr);
        if (res.ocr.status === 'EXTRACTED') {
          toast.success(res.ocr.message || 'Đã tự động điền thông tin từ ảnh CCCD!');
        } else {
          toast(res.ocr.message || 'Chưa đọc được thông tin từ ảnh CCCD.', { icon: 'ℹ️' });
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể trích xuất thông tin từ ảnh CCCD!');
    } finally {
      setExtractingOcr(false);
    }
  };

  const updateFormField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (autoFilledFields[key]) {
      setAutoFilledFields((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSubmitKyc = async (e) => {
    e.preventDefault();
    setSubmittingKyc(true);
    setFailedHardChecks([]);
    try {
      const payload = {
        ...form,
        deviceFingerprint: getSimpleDeviceFingerprint()
      };
      const res = await landlordApi.submitVerification(payload);
      if (res.code === 200) {
        toast.success(res.message || 'Đã nộp hồ sơ xác minh!');
        await loadVerification();
        await refreshUser();
      }
    } catch (err) {
      const resp = err.response?.data;
      if (Array.isArray(resp?.failedChecks)) {
        setFailedHardChecks(resp.failedChecks);
      }
      toast.error(resp?.message || 'Nộp hồ sơ thất bại, vui lòng kiểm tra lại thông tin!');
    } finally {
      setSubmittingKyc(false);
    }
  };

  const handleSubmitPropertyProof = async (e) => {
    e.preventDefault();
    if (!proofFiles.length) {
      toast.error('Vui lòng chọn ít nhất 1 ảnh giấy tờ chứng minh quyền cho thuê!');
      return;
    }
    setSubmittingProof(true);
    try {
      const fd = new FormData();
      fd.append('province', proofForm.province);
      fd.append('district', proofForm.district);
      fd.append('ward', proofForm.ward);
      fd.append('address', proofForm.address);
      fd.append('docType', proofForm.docType);
      fd.append('declaredOwnerName', proofForm.declaredOwnerName);
      proofFiles.forEach((f) => fd.append('documents', f));

      const res = await landlordApi.createPropertyProof(fd);
      if (res.code === 200) {
        toast.success(res.message || 'Đã nộp giấy tờ quyền cho thuê!');
        setProofFiles([]);
        setProofForm((prev) => ({ ...prev, address: '', ward: '' }));
        await loadVerification();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Nộp giấy tờ quyền cho thuê thất bại!');
    } finally {
      setSubmittingProof(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-24 bg-white/70 rounded-3xl animate-pulse" />
        <div className="h-64 bg-white/70 rounded-3xl animate-pulse" />
      </div>
    );
  }

  const verification = statusData?.verification;
  const quota = statusData?.quota;
  const propertyProofs = statusData?.propertyProofs || [];
  const decision = verification?.decision || 'UNSUBMITTED';
  const decisionMeta = DECISION_META[decision] || DECISION_META.UNSUBMITTED;
  const isPhoneVerified = Boolean(verification?.phone?.verifiedAt);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#A67C52]">
            eKYC & Duyệt Tự Động
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-serif mt-0.5">
            Xác Minh Tài Khoản Chủ Trọ
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Hoàn tất định danh để hệ thống chấm điểm tự động, kích hoạt quyền đăng phòng và tăng độ tin cậy với khách thuê.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-[#FAF7F2] text-[#8C6239] border border-[#E6DFD3]">
            Cấp hiện tại: L{quota?.level || 0}
          </span>
          <span className={`px-3 py-1.5 rounded-full text-xs font-bold border ${decisionMeta.cls}`}>
            {decisionMeta.label}
          </span>
        </div>
      </div>

      {/* Progress & Quota Overview */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {[
          {
            step: 'L0',
            title: 'Xác thực SĐT OTP',
            done: isPhoneVerified,
            desc: 'Bảo vệ tài khoản & chống tin ảo'
          },
          {
            step: 'L1',
            title: 'Định danh CCCD + eKYC',
            done: (quota?.level || 0) >= 1,
            desc: 'Tự duyệt rủi ro thấp • Tối đa 5 tin'
          },
          {
            step: 'L2',
            title: 'Quyền cho thuê nhà',
            done: (quota?.level || 0) >= 2,
            desc: 'Sổ đỏ / Ủy quyền • Tự duyệt tin đăng'
          },
          {
            step: 'L3',
            title: 'Doanh nghiệp',
            done: (quota?.level || 0) >= 3,
            desc: 'GPKD / MST • Quản lý nhiều tòa nhà'
          }
        ].map((item) => (
          <div
            key={item.step}
            className={`p-4 rounded-2xl border transition-colors ${
              item.done
                ? 'bg-emerald-50/70 border-emerald-200'
                : 'bg-white border-[#E6DFD3]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-[#A67C52]">
                Cấp {item.step}
              </span>
              {item.done ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <Clock className="w-4 h-4 text-slate-300" />
              )}
            </div>
            <p className="text-xs font-bold text-slate-900 mt-1.5">{item.title}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">{item.desc}</p>
          </div>
        ))}
      </div>

      {/* Evaluation Result Banner */}
      {decision !== 'UNSUBMITTED' && (
        <div className="bg-white rounded-3xl border border-[#E6DFD3] p-5 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#A67C52]" />
              <h2 className="text-sm font-bold text-slate-900">Kết quả chấm điểm thẩm định tự động</h2>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">Điểm rủi ro:</span>
              <span
                className={`px-2.5 py-0.5 rounded-full font-extrabold ${
                  (verification?.riskScore || 0) < 20
                    ? 'bg-emerald-100 text-emerald-700'
                    : (verification?.riskScore || 0) <= 60
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-rose-100 text-rose-700'
                }`}
              >
                {verification?.riskScore ?? 0}/100
              </span>
              {quota && (
                <span className="text-slate-500">
                  • Hạn mức: <strong className="text-slate-900">{quota.currentRooms}/{quota.maxRooms} tin</strong>
                </span>
              )}
            </div>
          </div>

          {statusData?.rejectReason && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Lý do cần chỉnh sửa / từ chối:</p>
                <p>{statusData.rejectReason}</p>
              </div>
            </div>
          )}

          {quota?.inProbation && (
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <strong>Chế độ hậu kiểm 30 ngày:</strong> Tài khoản duyệt tự động L1 được giới hạn tối đa{' '}
              <strong>{quota.maxRooms} tin</strong> đến hết ngày{' '}
              <strong>{new Date(quota.probationEndsAt).toLocaleDateString('vi-VN')}</strong>. Bạn có thể nộp thêm giấy tờ quyền cho thuê (L2) bên dưới để mở khóa ngay hạn mức lớn và tính năng tự duyệt bài đăng.
            </div>
          )}

          {verification?.ekyc?.summary && (
            <p className="text-xs text-slate-600">
              <strong>Nhận xét hệ thống ({verification.ekyc.provider}):</strong> {verification.ekyc.summary}
            </p>
          )}
        </div>
      )}

      {/* BƯỚC 1: XÁC THỰC SĐT OTP (L0) */}
      <section className="bg-white rounded-3xl border border-[#E6DFD3] p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#FAF7F2] text-[#A67C52] flex items-center justify-center">
              <Phone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Bước 1 (L0): Xác thực Số điện thoại qua OTP
              </h2>
              <p className="text-[11px] text-slate-500">
                Số điện thoại đã xác thực sẽ hiển thị cho khách thuê liên hệ trực tiếp.
              </p>
            </div>
          </div>
          {isPhoneVerified && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5" /> Đã xác thực
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="Nhập SĐT di động VN (VD: 0987654321)"
            className="flex-1 px-4 py-2.5 rounded-2xl border border-slate-200 text-xs font-semibold focus:border-[#A67C52] outline-none"
          />
          <button
            type="button"
            disabled={otpLoading}
            onClick={handleSendOtp}
            className="px-5 py-2.5 rounded-2xl bg-[#8C6239] hover:bg-[#6E4B26] text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
          >
            {otpLoading ? 'Đang gửi...' : isPhoneVerified ? 'Đổi SĐT / Gửi lại OTP' : 'Gửi mã OTP'}
          </button>
        </div>

        {otpSent && (
          <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] space-y-3">
            {devOtpPreview && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                <strong>Dev Preview OTP:</strong> Mã xác thực của bạn là{' '}
                <span className="font-mono font-black tracking-widest text-sm">{devOtpPreview}</span>
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                maxLength={6}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Nhập 6 chữ số OTP"
                className="flex-1 px-4 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs font-bold tracking-widest focus:border-[#A67C52] outline-none"
              />
              <button
                type="button"
                disabled={otpLoading}
                onClick={handleVerifyOtp}
                className="px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Xác nhận OTP
              </button>
            </div>
          </div>
        )}
      </section>

      {/* BƯỚC 2: ĐỊNH DANH CCCD & eKYC TỰ ĐỘNG (L1) */}
      <form
        onSubmit={handleSubmitKyc}
        className="bg-white rounded-3xl border border-[#E6DFD3] p-5 sm:p-6 shadow-xs space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#FAF7F2] text-[#A67C52] flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Bước 2 (L1): Định danh CCCD gắn chip & Chấm điểm tự động
              </h2>
              <p className="text-[11px] text-slate-500">
                Ảnh giấy tờ được lưu trong kho bảo mật riêng tư (Private Storage) và số CCCD được mã hóa AES-256-GCM.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full shrink-0">
            <Lock className="w-3 h-3" /> Bảo mật NĐ 13/2023
          </span>
        </div>

        {/* Loại hình chủ thể */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-700 block">
            Vai trò cho thuê của bạn (hiển thị minh bạch với khách thuê) *
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {OWNER_TYPE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, ownerType: opt.value }))}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  form.ownerType === opt.value
                    ? 'border-[#A67C52] bg-[#FAF7F2] ring-1 ring-[#A67C52]'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <p className="text-xs font-bold text-slate-900">{opt.label}</p>
                <p className="text-[10px] text-slate-500 mt-0.5">{opt.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Upload 3 ảnh giấy tờ private */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-700 block">
            Tải ảnh CCCD gắn chip & Ảnh chân dung Selfie (rõ nét, không lóa sáng) *
          </label>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { slot: 'front', title: 'CCCD Mặt Trước', meta: verification?.idCard?.frontFile },
              { slot: 'back', title: 'CCCD Mặt Sau', meta: verification?.idCard?.backFile },
              { slot: 'selfie', title: 'Ảnh Selfie cầm CCCD', meta: verification?.idCard?.selfieFile }
            ].map((item) => (
              <div
                key={item.slot}
                className="p-4 rounded-2xl border border-dashed border-[#D8CBB8] bg-[#FAF7F2]/50 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">{item.title}</span>
                  {item.meta?.key ? (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      Đã tải
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                      Bắt buộc
                    </span>
                  )}
                </div>

                {item.meta?.key && (
                  <div className="space-y-1.5">
                    <img
                      src={landlordApi.getPrivateFileUrl(item.meta.key)}
                      alt={item.title}
                      className="w-full h-32 object-cover rounded-xl border border-slate-200 bg-white"
                    />
                    <p className="text-[10px] text-slate-500">
                      {item.meta.width}×{item.meta.height}px • Độ nét:{' '}
                      <strong className={item.meta.sharpness < 20 ? 'text-amber-600' : 'text-emerald-700'}>
                        {item.meta.sharpness}
                      </strong>
                    </p>
                  </div>
                )}

                <label className="flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-xl bg-white border border-slate-200 hover:border-[#A67C52] text-xs font-bold text-slate-700 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#A67C52]" />
                  <span>
                    {uploadingSlot === item.slot
                      ? 'Đang mã hóa & tải...'
                      : item.meta?.key
                        ? 'Thay ảnh khác'
                        : 'Chọn ảnh'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    disabled={Boolean(uploadingSlot)}
                    onChange={(e) => handleUploadDoc(item.slot, e.target.files?.[0])}
                  />
                </label>
              </div>
            ))}
          </div>
        </div>

        {/* Thanh trạng thái OCR tự động điền từ ảnh CCCD */}
        <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 text-xs">
            <p className="font-bold text-slate-900 flex items-center gap-1.5">
              <ScanLine className="w-4 h-4 text-[#8C6239]" />
              <span>Tự động trích xuất thông tin từ ảnh CCCD (OCR AI)</span>
            </p>
            <p className="text-[11px] text-slate-600">
              {uploadingSlot === 'front' || uploadingSlot === 'back' || extractingOcr
                ? 'Đang phân tích ảnh CCCD và tự động điền thông tin...'
                : ocrInfo?.message ||
                  'Khi bạn tải ảnh CCCD mặt trước/mặt sau, hệ thống sẽ tự động đọc và điền thông tin bên dưới. Bạn luôn có thể kiểm tra và chỉnh sửa lại.'}
            </p>
            {ocrInfo?.warnings?.length > 0 && (
              <p className="text-[11px] text-amber-700 font-medium pt-0.5">
                ⚠️ {ocrInfo.warnings.join(' ')}
              </p>
            )}
          </div>
          {(verification?.idCard?.frontFile?.key || verification?.idCard?.backFile?.key) && (
            <button
              type="button"
              disabled={extractingOcr || Boolean(uploadingSlot)}
              onClick={handleExtractFromIdCard}
              className="px-4 py-2 rounded-xl bg-white border border-[#A67C52] text-[#8C6239] hover:bg-[#8C6239] hover:text-white text-xs font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{extractingOcr ? 'Đang quét CCCD...' : 'Quét & tự điền lại'}</span>
            </button>
          )}
        </div>

        {/* Form thông tin CCCD */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="text-[11px] font-bold text-slate-600 flex items-center justify-between mb-1">
              <span>Họ và tên trên CCCD *</span>
              {autoFilledFields.fullName && (
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md">
                  ✨ AI tự điền
                </span>
              )}
            </label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => updateFormField('fullName', e.target.value)}
              className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs font-semibold focus:border-[#A67C52] outline-none ${
                autoFilledFields.fullName ? 'border-emerald-400 bg-emerald-50/40' : 'border-slate-200'
              }`}
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 flex items-center justify-between mb-1">
              <span>
                Số CCCD gắn chip (12 số) *{' '}
                {verification?.idCard?.numberMasked && (
                  <span className="text-slate-400 font-normal">({verification.idCard.numberMasked})</span>
                )}
              </span>
              {autoFilledFields.idNumber && (
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md">
                  ✨ AI tự điền
                </span>
              )}
            </label>
            <input
              type="text"
              required
              maxLength={12}
              value={form.idNumber}
              onChange={(e) => updateFormField('idNumber', e.target.value.replace(/\D/g, ''))}
              placeholder="VD: 001095001234"
              className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs font-semibold font-mono focus:border-[#A67C52] outline-none ${
                autoFilledFields.idNumber ? 'border-emerald-400 bg-emerald-50/40' : 'border-slate-200'
              }`}
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 flex items-center justify-between mb-1">
              <span>Ngày sinh *</span>
              {autoFilledFields.dob && (
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md">
                  ✨ AI tự điền
                </span>
              )}
            </label>
            <input
              type="date"
              required
              value={form.dob}
              onChange={(e) => updateFormField('dob', e.target.value)}
              className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs font-semibold focus:border-[#A67C52] outline-none ${
                autoFilledFields.dob ? 'border-emerald-400 bg-emerald-50/40' : 'border-slate-200'
              }`}
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 flex items-center justify-between mb-1">
              <span>Ngày cấp CCCD</span>
              {autoFilledFields.issueDate && (
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md">
                  ✨ AI tự điền
                </span>
              )}
            </label>
            <input
              type="date"
              value={form.issueDate}
              onChange={(e) => updateFormField('issueDate', e.target.value)}
              className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs font-semibold focus:border-[#A67C52] outline-none ${
                autoFilledFields.issueDate ? 'border-emerald-400 bg-emerald-50/40' : 'border-slate-200'
              }`}
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 flex items-center justify-between mb-1">
              <span>Ngày hết hạn CCCD *</span>
              {autoFilledFields.expiryDate && (
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md">
                  ✨ AI tự điền
                </span>
              )}
            </label>
            <input
              type="date"
              required
              value={form.expiryDate}
              onChange={(e) => updateFormField('expiryDate', e.target.value)}
              className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs font-semibold focus:border-[#A67C52] outline-none ${
                autoFilledFields.expiryDate ? 'border-emerald-400 bg-emerald-50/40' : 'border-slate-200'
              }`}
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 flex items-center justify-between mb-1">
              <span>Địa chỉ thường trú *</span>
              {autoFilledFields.address && (
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md">
                  ✨ AI tự điền
                </span>
              )}
            </label>
            <input
              type="text"
              required
              value={form.address}
              onChange={(e) => updateFormField('address', e.target.value)}
              placeholder="Ghi đúng theo mặt trước CCCD"
              className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs font-semibold focus:border-[#A67C52] outline-none ${
                autoFilledFields.address ? 'border-emerald-400 bg-emerald-50/40' : 'border-slate-200'
              }`}
            />
          </div>
        </div>

        {/* Tài khoản ngân hàng nhận cọc (tùy chọn đối chiếu) */}
        <div className="pt-2 border-t border-slate-100 space-y-3">
          <p className="text-xs font-bold text-slate-700">
            Thông tin tài khoản ngân hàng nhận cọc (tùy chọn — tên chủ TK cần trùng tên CCCD)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input
              type="text"
              value={form.bankName}
              onChange={(e) => setForm((p) => ({ ...p, bankName: e.target.value }))}
              placeholder="Tên ngân hàng (VD: Vietcombank)"
              className="px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs focus:border-[#A67C52] outline-none"
            />
            <input
              type="text"
              value={form.accountNumber}
              onChange={(e) => setForm((p) => ({ ...p, accountNumber: e.target.value }))}
              placeholder="Số tài khoản"
              className="px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs focus:border-[#A67C52] outline-none"
            />
            <input
              type="text"
              value={form.accountHolderName}
              onChange={(e) => setForm((p) => ({ ...p, accountHolderName: e.target.value }))}
              placeholder="Tên chủ tài khoản (trùng CCCD)"
              className="px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs focus:border-[#A67C52] outline-none"
            />
          </div>
        </div>

        {/* Thông tin doanh nghiệp nếu chọn COMPANY */}
        {form.ownerType === 'COMPANY' && (
          <div className="pt-2 border-t border-slate-100 space-y-3">
            <p className="text-xs font-bold text-slate-700">Thông tin Doanh nghiệp (nâng cấp L3)</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <input
                type="text"
                value={form.companyName}
                onChange={(e) => setForm((p) => ({ ...p, companyName: e.target.value }))}
                placeholder="Tên công ty / đơn vị vận hành"
                className="px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs focus:border-[#A67C52] outline-none"
              />
              <input
                type="text"
                value={form.taxCode}
                onChange={(e) => setForm((p) => ({ ...p, taxCode: e.target.value }))}
                placeholder="Mã số thuế"
                className="px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs focus:border-[#A67C52] outline-none"
              />
              <input
                type="text"
                value={form.representativeName}
                onChange={(e) => setForm((p) => ({ ...p, representativeName: e.target.value }))}
                placeholder="Người đại diện pháp luật"
                className="px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs focus:border-[#A67C52] outline-none"
              />
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#A67C52]" />
              <span>
                {verification?.businessLicense?.docFile?.key
                  ? 'Đã tải ảnh Giấy phép kinh doanh (bấm để thay)'
                  : 'Tải lên ảnh Giấy phép kinh doanh'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleUploadDoc('business_license', e.target.files?.[0])}
              />
            </label>
          </div>
        )}

        {/* Hard check errors */}
        {failedHardChecks.length > 0 && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-1.5">
            <p className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" /> Hồ sơ chưa đạt các điều kiện bắt buộc:
            </p>
            <ul className="list-disc pl-5 text-xs text-rose-700 space-y-1">
              {failedHardChecks.map((item) => (
                <li key={item.code}>{item.message}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Consent checkbox */}
        <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] cursor-pointer">
          <input
            type="checkbox"
            checked={form.consentAccepted}
            onChange={(e) => setForm((p) => ({ ...p, consentAccepted: e.target.checked }))}
            className="mt-0.5 accent-[#8C6239]"
          />
          <span className="text-[11px] text-slate-700 leading-relaxed">
            Tôi cam kết toàn bộ giấy tờ định danh là trung thực, hợp pháp và đồng ý cho TroNest xử lý, mã hóa dữ liệu cá nhân nhạy cảm phục vụ xác minh chủ trọ theo{' '}
            <strong>Nghị định 13/2023/NĐ-CP</strong>.
          </span>
        </label>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submittingKyc}
            className="px-6 py-3 rounded-2xl bg-[#8C6239] hover:bg-[#6E4B26] text-white text-xs font-bold shadow-md shadow-[#8C6239]/20 cursor-pointer disabled:opacity-50 inline-flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            <span>{submittingKyc ? 'Đang thẩm định tự động...' : 'Nộp hồ sơ & Chấm điểm tự động'}</span>
          </button>
        </div>
      </form>

      {/* BƯỚC 3: GIẤY TỜ CHỨNG MINH QUYỀN CHO THUÊ (L2) */}
      <section className="bg-white rounded-3xl border border-[#E6DFD3] p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-[#FAF7F2] text-[#A67C52] flex items-center justify-center">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              Bước 3 (L2): Chứng minh Quyền cho thuê theo từng địa chỉ
            </h2>
            <p className="text-[11px] text-slate-500">
              Nộp Sổ đỏ, Hợp đồng mua bán, Giấy ủy quyền hoặc Hóa đơn điện/nước để mở khóa huy hiệu "Chủ nhà xác minh" & duyệt bài tự động.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmitPropertyProof} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Loại giấy tờ *</label>
              <select
                value={proofForm.docType}
                onChange={(e) => setProofForm((p) => ({ ...p, docType: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs font-semibold bg-white focus:border-[#A67C52] outline-none"
              >
                {PROPERTY_DOC_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Tên đứng tên trên giấy tờ *</label>
              <input
                type="text"
                required
                value={proofForm.declaredOwnerName}
                onChange={(e) => setProofForm((p) => ({ ...p, declaredOwnerName: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs font-semibold focus:border-[#A67C52] outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Tỉnh / Thành phố *</label>
              <input
                type="text"
                required
                value={proofForm.province}
                onChange={(e) => setProofForm((p) => ({ ...p, province: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs font-semibold focus:border-[#A67C52] outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Quận / Huyện</label>
              <input
                type="text"
                value={proofForm.district}
                onChange={(e) => setProofForm((p) => ({ ...p, district: e.target.value }))}
                placeholder="VD: Cầu Giấy"
                className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs font-semibold focus:border-[#A67C52] outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Phường / Xã</label>
              <input
                type="text"
                value={proofForm.ward}
                onChange={(e) => setProofForm((p) => ({ ...p, ward: e.target.value }))}
                placeholder="VD: Dịch Vọng Hậu"
                className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs font-semibold focus:border-[#A67C52] outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Địa chỉ cụ thể tòa nhà *</label>
              <input
                type="text"
                required
                value={proofForm.address}
                onChange={(e) => setProofForm((p) => ({ ...p, address: e.target.value }))}
                placeholder="Số nhà, ngõ, đường..."
                className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs font-semibold focus:border-[#A67C52] outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl border border-dashed border-[#A67C52] bg-[#FAF7F2] text-xs font-bold text-[#8C6239] cursor-pointer">
              <FileText className="w-4 h-4" />
              <span>
                {proofFiles.length > 0
                  ? `Đã chọn ${proofFiles.length} ảnh giấy tờ`
                  : 'Chọn ảnh giấy tờ nhà đất (tối đa 4 ảnh)'}
              </span>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => setProofFiles(Array.from(e.target.files || []).slice(0, 4))}
              />
            </label>

            <button
              type="submit"
              disabled={submittingProof}
              className="px-5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {submittingProof ? 'Đang tải & đối chiếu...' : 'Nộp giấy tờ nâng cấp L2'}
            </button>
          </div>
        </form>

        {/* Danh sách giấy tờ L2 đã nộp */}
        {propertyProofs.length > 0 && (
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <h3 className="text-xs font-bold text-slate-700">Giấy tờ địa chỉ đã nộp ({propertyProofs.length})</h3>
            <div className="space-y-2.5">
              {propertyProofs.map((proof) => (
                <div
                  key={proof._id}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">
                        {proof.address}, {proof.district ? `${proof.district}, ` : ''}{proof.province}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          proof.status === 'APPROVED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : proof.status === 'REJECTED'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {proof.status === 'APPROVED'
                          ? 'Đã duyệt L2'
                          : proof.status === 'REJECTED'
                            ? 'Từ chối'
                            : 'Chờ Admin duyệt'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Đứng tên: <strong>{proof.declaredOwnerName}</strong> • {proof.aiNote}
                    </p>
                    {proof.reviewNote && (
                      <p className="text-[11px] text-slate-600">
                        Ghi chú Admin: <strong>{proof.reviewNote}</strong>
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(proof.docFiles || []).map((f, idx) => (
                      <a
                        key={f.key}
                        href={landlordApi.getPrivateFileUrl(f.key)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#A67C52] text-[11px] font-bold text-slate-700 no-underline"
                      >
                        <Eye className="w-3 h-3" /> Ảnh {idx + 1}
                      </a>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
