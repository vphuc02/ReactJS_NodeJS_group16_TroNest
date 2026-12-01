import React, { useState, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  ScanLine,
  Upload,
  Sparkles,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Loader2,
  Image as ImageIcon,
  Save
} from 'lucide-react';
import { profileApi } from '../../api/profileApi';
import { useAuth } from '../../context/AuthContext';

const buildInitialCccdData = (identity) => ({
  cccdNumber: identity?.cccdNumber || '',
  fullName: identity?.fullNameOnCard || '',
  dateOfBirth: identity?.dateOfBirth || '',
  gender: identity?.gender || '',
  nationality: identity?.nationality || '',
  placeOfOrigin: identity?.placeOfOrigin || '',
  placeOfResidence: identity?.placeOfResidence || '',
  issueDate: identity?.issueDate || '',
  expiryDate: identity?.expiryDate || ''
});

export const CccdScanSection = ({ onApplyToProfile }) => {
  const { user, updateUser } = useAuth();
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scanResult, setScanResult] = useState(() => buildInitialCccdData(user?.identity));
  const [hasScanned, setHasScanned] = useState(false);
  const [scanMethod, setScanMethod] = useState(user?.identity?.scanMethod || 'manual');
  const [syncToProfile, setSyncToProfile] = useState(true);
  const [modelUsed, setModelUsed] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const fileInputRef = useRef(null);

  const isVerified = Boolean(user?.identity?.isVerified);

  const handleFileSelect = (file) => {
    if (!file) return;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Chỉ chấp nhận ảnh CCCD định dạng JPG, PNG hoặc WEBP!');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Dung lượng ảnh CCCD không được vượt quá 5 MB!');
      return;
    }

    setSelectedFile(file);
    setErrorMessage('');
    setHasScanned(false);
    setModelUsed('');

    const reader = new FileReader();
    reader.onloadend = () => {
      setPreviewUrl(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  const handleInputChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    handleFileSelect(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    handleFileSelect(file);
  };

  const handleScan = async () => {
    if (!selectedFile) {
      toast.error('Vui lòng chọn ảnh mặt trước CCCD trước khi quét!');
      return;
    }

    setScanning(true);
    setErrorMessage('');

    try {
      const formData = new FormData();
      formData.append('cccdImage', selectedFile);

      const res = await profileApi.scanCccd(formData);
      if (res.code === 200 && res.data) {
        setScanResult({
          cccdNumber: res.data.cccdNumber || '',
          fullName: res.data.fullName || '',
          dateOfBirth: res.data.dateOfBirth || '',
          gender: res.data.gender || '',
          nationality: res.data.nationality || '',
          placeOfOrigin: res.data.placeOfOrigin || '',
          placeOfResidence: res.data.placeOfResidence || '',
          issueDate: res.data.issueDate || '',
          expiryDate: res.data.expiryDate || ''
        });
        setScanMethod('ai');
        setModelUsed(res.modelUsed || '');
        setHasScanned(true);
        toast.success(res.message || 'Quét thông tin CCCD thành công!');
      } else {
        const msg = res.message || 'Không thể trích xuất thông tin CCCD.';
        setErrorMessage(msg);
        toast.error(msg);
      }
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Có lỗi xảy ra khi gọi AI quét CCCD. Vui lòng thử lại!';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setScanning(false);
    }
  };

  const handleSaveCccd = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrorMessage('');

    try {
      const res = await profileApi.saveCccd({
        cccdNumber: scanResult.cccdNumber.trim(),
        fullNameOnCard: scanResult.fullName.trim(),
        dateOfBirth: scanResult.dateOfBirth.trim(),
        gender: scanResult.gender.trim(),
        nationality: scanResult.nationality.trim(),
        placeOfOrigin: scanResult.placeOfOrigin.trim(),
        placeOfResidence: scanResult.placeOfResidence.trim(),
        issueDate: scanResult.issueDate.trim(),
        expiryDate: scanResult.expiryDate.trim(),
        scanMethod: hasScanned ? 'ai' : scanMethod || 'manual',
        syncToProfile
      });

      if (res.code === 200) {
        if (res.user) {
          updateUser(res.user);
        }
        toast.success(res.message || 'Đã lưu và xác thực thông tin CCCD thành công!');
      } else {
        toast.error(res.message || 'Không thể lưu thông tin CCCD!');
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Lưu thông tin CCCD thất bại, vui lòng kiểm tra lại!';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setPreviewUrl('');
    setScanResult(buildInitialCccdData(user?.identity));
    setHasScanned(false);
    setModelUsed('');
    setErrorMessage('');
  };

  const handleFieldChange = (field, value) => {
    setScanResult((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-[#E6DFD3] shadow-sm space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E6DFD3]">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#1C1B19] flex items-center gap-2.5 m-0">
            <ScanLine className="w-6 h-6 text-[#A67C52]" />
            <span>Scan CCCD Bằng AI</span>
          </h2>
          <p className="text-xs text-[#6E6A63] mt-1 mb-0">
            Tải lên ảnh CCCD để AI tự động trích xuất thông tin, kiểm tra lại và lưu xác thực.
          </p>
        </div>

        {isVerified ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 self-start sm:self-center">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Đã xác thực CCCD</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold bg-[#FAF7F2] text-[#8C6239] border border-[#E6DFD3] self-start sm:self-center">
            <ShieldCheck className="w-3.5 h-3.5 text-[#A67C52]" />
            <span>Chưa xác thực CCCD</span>
          </span>
        )}
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Upload & Preview */}
        <div className="lg:col-span-5 space-y-4">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            onClick={() => !scanning && fileInputRef.current?.click()}
            className={`relative rounded-2xl border-2 border-dashed transition-all p-5 text-center cursor-pointer ${
              previewUrl
                ? 'border-[#A67C52]/60 bg-[#FAF7F2]'
                : 'border-[#E6DFD3] bg-[#FAF7F2] hover:border-[#A67C52] hover:bg-[#F5EFE6]/60'
            }`}
          >
            {previewUrl ? (
              <div className="space-y-3">
                <img
                  src={previewUrl}
                  alt="Xem trước CCCD"
                  className="w-full max-h-60 object-contain rounded-xl border border-[#E6DFD3] bg-white mx-auto"
                />
                <p className="text-[11px] font-medium text-[#6E6A63] truncate">
                  {selectedFile?.name} ({((selectedFile?.size || 0) / 1024).toFixed(0)} KB)
                </p>
              </div>
            ) : (
              <div className="py-8 flex flex-col items-center justify-center space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-white border border-[#E6DFD3] flex items-center justify-center text-[#A67C52] shadow-xs">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#1C1B19]">
                    Nhấn để chọn ảnh hoặc kéo thả vào đây
                  </p>
                  <p className="text-[11px] text-[#8C867A] mt-1">
                    Hỗ trợ JPG, PNG, WEBP (tối đa 5 MB). Nên chụp rõ nét, đủ ánh sáng.
                  </p>
                </div>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleInputChange}
              disabled={scanning}
              className="hidden"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleScan}
              disabled={!selectedFile || scanning}
              className="btn-hotelier btn-hotelier-bronze flex-1 justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {scanning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang quét AI...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Quét CCCD bằng AI</span>
                </>
              )}
            </button>

            {(selectedFile || hasScanned) && (
              <button
                type="button"
                onClick={handleReset}
                disabled={scanning}
                title="Chọn lại ảnh khác"
                className="px-3.5 py-2.5 rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] text-xs font-bold text-[#6E6A63] hover:text-[#1C1B19] hover:bg-[#F5EFE6] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>

          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {hasScanned && !errorMessage && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <div>
                <p className="font-bold m-0">Đã trích xuất thông tin thành công!</p>
                <p className="text-[11px] text-emerald-700 mt-0.5 mb-0">
                  Model sử dụng: <span className="font-mono font-semibold">{modelUsed || 'gemini'}</span>. Vui lòng kiểm tra và bấm <strong>Xác nhận & Lưu CCCD</strong>.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right: Extracted Fields & Save Form */}
        <form onSubmit={handleSaveCccd} className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1C1B19] flex items-center gap-2 m-0">
              <ImageIcon className="w-4 h-4 text-[#A67C52]" />
              <span>Thông Tin Trích Xuất Từ CCCD</span>
            </h3>
            {onApplyToProfile && scanResult.fullName && (
              <button
                type="button"
                onClick={() =>
                  onApplyToProfile({
                    fullName: scanResult.fullName,
                    address: scanResult.placeOfResidence
                  })
                }
                className="px-3 py-1.5 rounded-xl bg-[#F5EFE6] hover:bg-[#E6DFD3] text-[#8C6239] text-[11px] font-bold transition-colors cursor-pointer"
              >
                Điền vào form Hồ sơ
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-[#1C1B19] mb-1">Số CCCD (*)</label>
              <input
                type="text"
                value={scanResult.cccdNumber}
                onChange={(e) => handleFieldChange('cccdNumber', e.target.value)}
                required
                placeholder="VD: 001099012345"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] text-xs font-medium text-[#1C1B19] outline-none focus:border-[#A67C52] focus:bg-white transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1C1B19] mb-1">Họ và tên (*)</label>
              <input
                type="text"
                value={scanResult.fullName}
                onChange={(e) => handleFieldChange('fullName', e.target.value)}
                required
                placeholder="NGUYỄN VĂN A"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] text-xs font-medium text-[#1C1B19] outline-none focus:border-[#A67C52] focus:bg-white transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1C1B19] mb-1">Ngày sinh</label>
              <input
                type="text"
                value={scanResult.dateOfBirth}
                onChange={(e) => handleFieldChange('dateOfBirth', e.target.value)}
                placeholder="DD/MM/YYYY"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] text-xs font-medium text-[#1C1B19] outline-none focus:border-[#A67C52] focus:bg-white transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1C1B19] mb-1">Giới tính</label>
              <input
                type="text"
                value={scanResult.gender}
                onChange={(e) => handleFieldChange('gender', e.target.value)}
                placeholder="Nam / Nữ"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] text-xs font-medium text-[#1C1B19] outline-none focus:border-[#A67C52] focus:bg-white transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1C1B19] mb-1">Quốc tịch</label>
              <input
                type="text"
                value={scanResult.nationality}
                onChange={(e) => handleFieldChange('nationality', e.target.value)}
                placeholder="Việt Nam"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] text-xs font-medium text-[#1C1B19] outline-none focus:border-[#A67C52] focus:bg-white transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1C1B19] mb-1">Có giá trị đến</label>
              <input
                type="text"
                value={scanResult.expiryDate}
                onChange={(e) => handleFieldChange('expiryDate', e.target.value)}
                placeholder="DD/MM/YYYY"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] text-xs font-medium text-[#1C1B19] outline-none focus:border-[#A67C52] focus:bg-white transition-all"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#1C1B19] mb-1">Quê quán</label>
              <input
                type="text"
                value={scanResult.placeOfOrigin}
                onChange={(e) => handleFieldChange('placeOfOrigin', e.target.value)}
                placeholder="Xã/Phường, Quận/Huyện, Tỉnh/Thành phố"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] text-xs font-medium text-[#1C1B19] outline-none focus:border-[#A67C52] focus:bg-white transition-all"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#1C1B19] mb-1">Nơi thường trú</label>
              <input
                type="text"
                value={scanResult.placeOfResidence}
                onChange={(e) => handleFieldChange('placeOfResidence', e.target.value)}
                placeholder="Địa chỉ thường trú trên CCCD"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] text-xs font-medium text-[#1C1B19] outline-none focus:border-[#A67C52] focus:bg-white transition-all"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#6E6A63] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={syncToProfile}
              onChange={(e) => setSyncToProfile(e.target.checked)}
              className="rounded border-[#E6DFD3] text-[#A67C52] focus:ring-[#A67C52]"
            />
            <span>Đồng thời cập nhật Họ tên & Địa chỉ liên hệ vào hồ sơ cá nhân</span>
          </label>

          <button
            type="submit"
            disabled={saving || scanning}
            className="btn-hotelier btn-hotelier-dark w-full justify-center cursor-pointer disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang lưu thông tin CCCD...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Xác Nhận & Lưu CCCD</span>
              </>
            )}
          </button>

          <p className="text-[11px] text-[#8C867A] m-0">
            Lưu ý: Ảnh CCCD chỉ xử lý tạm thời trên RAM và bị hủy ngay sau khi quét; hệ thống chỉ lưu thông tin chữ đã được bạn xác nhận.
          </p>
        </form>
      </div>
    </div>
  );
};
