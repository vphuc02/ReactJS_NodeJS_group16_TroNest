import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { roommateApi } from '../../api/roommateApi';
import { roomApi } from '../../api/roomApi';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Upload,
  X,
  Users,
  Sparkles,
  MapPin,
  Clock,
  Home,
  AlertCircle
} from 'lucide-react';

const COMMON_AMENITIES = [
  'Wifi tốc độ cao',
  'Điều hòa',
  'Bình nóng lạnh',
  'Máy giặt',
  'Gác lửng',
  'Tủ lạnh',
  'Bếp nấu ăn',
  'Giường nệm',
  'Tủ quần áo',
  'Chỗ để xe',
  'Ban công thoáng',
  'Vệ sinh khép kín'
];

const FALLBACK_PROVINCES = [
  { code: '01', name: 'Thành phố Hà Nội' },
  { code: '79', name: 'Thành phố Hồ Chí Minh' },
  { code: '48', name: 'Thành phố Đà Nẵng' }
];

const normalizeUnitName = (name = '') =>
  String(name)
    .replace(/^(Thành phố|TP\.|Tỉnh|Phường|Xã|Thị trấn|Đặc khu)\s+/i, '')
    .trim()
    .toLowerCase();

export const RoommateFormPage = () => {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { isLandlord } = useAuth();
  const backPath = '/roommates/my-posts';

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [myRooms, setMyRooms] = useState([]);
  const [provincesList, setProvincesList] = useState([]);
  const [wardsList, setWardsList] = useState([]);

  // Room fields
  const [postType, setPostType] = useState('HAVE_ROOM');
  const [linkedRoomId, setLinkedRoomId] = useState('');
  const [title, setTitle] = useState('');
  const [rentPerPerson, setRentPerPerson] = useState('');
  const [depositPerPerson, setDepositPerPerson] = useState('');
  const [area, setArea] = useState('25');
  const [totalCapacity, setTotalCapacity] = useState('2');
  const [neededSlots, setNeededSlots] = useState('1');
  const [moveInDate, setMoveInDate] = useState('Ở ngay');
  const [electricityPrice, setElectricityPrice] = useState('3.800 đ/kWh');
  const [waterPrice, setWaterPrice] = useState('30.000 đ/m³');
  const [servicePrice, setServicePrice] = useState('100.000 đ/người');
  const [province, setProvince] = useState('Thành phố Hà Nội');
  const [ward, setWard] = useState('');
  const [district, setDistrict] = useState('');
  const [address, setAddress] = useState('');
  const [amenities, setAmenities] = useState([]);
  const [roomDescription, setRoomDescription] = useState('');
  const [images, setImages] = useState([]);
  const [rejectReason, setRejectReason] = useState('');
  const [showPhonePublicly, setShowPhonePublicly] = useState(true);

  // Poster info
  const [gender, setGender] = useState('male');
  const [birthYear, setBirthYear] = useState('2003');
  const [occupation, setOccupation] = useState('student');
  const [workplaceOrSchool, setWorkplaceOrSchool] = useState('');
  const [hometown, setHometown] = useState('');
  const [bio, setBio] = useState('');

  // Lifestyle
  const [preferredGender, setPreferredGender] = useState('any');
  const [preferredOccupation, setPreferredOccupation] = useState('any');
  const [sleepSchedule, setSleepSchedule] = useState('flexible');
  const [curfewNote, setCurfewNote] = useState('Giờ giấc tự do');
  const [cookingHabit, setCookingHabit] = useState('cook_separately');
  const [smoking, setSmoking] = useState('no');
  const [drinking, setDrinking] = useState('occasionally');
  const [pets, setPets] = useState('no');
  const [cleanliness, setCleanliness] = useState('very_clean');
  const [guestPolicy, setGuestPolicy] = useState('ask_first');
  const [noiseLevel, setNoiseLevel] = useState('quiet');
  const [extraNotes, setExtraNotes] = useState('');

  useEffect(() => {
    roomApi
      .getProvinces()
      .then((res) => setProvincesList(Array.isArray(res) && res.length > 0 ? res : FALLBACK_PROVINCES))
      .catch(() => setProvincesList(FALLBACK_PROVINCES));
  }, []);

  useEffect(() => {
    const matched = provincesList.find((p) => normalizeUnitName(p.name) === normalizeUnitName(province));
    if (!matched) {
      setWardsList([]);
      return;
    }
    roomApi
      .getWards(matched.code)
      .then((res) => setWardsList(Array.isArray(res) ? res : []))
      .catch(() => setWardsList([]));
  }, [province, provincesList]);

  useEffect(() => {
    const loadInitial = async () => {
      setLoading(true);
      try {
        if (isEdit) {
          const res = await roommateApi.getEditData(id);
          if (res.code === 200 && res.data?.post) {
            const p = res.data.post;
            setMyRooms(res.data.myRooms || []);
            setPostType(p.postType || 'HAVE_ROOM');
            setLinkedRoomId(p.linkedRoomId || '');
            setTitle(p.title || '');
            setRentPerPerson(String(p.rentPerPerson ?? ''));
            setDepositPerPerson(String(p.depositPerPerson ?? ''));
            setArea(String(p.area ?? '20'));
            setTotalCapacity(String(p.totalCapacity ?? '2'));
            setNeededSlots(String(p.neededSlots ?? '1'));
            setMoveInDate(p.moveInDate || 'Ở ngay');
            setElectricityPrice(p.electricityPrice || '3.800 đ/kWh');
            setWaterPrice(p.waterPrice || '30.000 đ/m³');
            setServicePrice(p.servicePrice || '100.000 đ/người');
            setProvince(p.province || 'Thành phố Hà Nội');
            setWard(p.ward || '');
            setDistrict(p.district || '');
            setAddress(p.address || '');
            setAmenities(p.amenities || []);
            setRoomDescription(p.roomDescription || '');
            setImages(p.images || (p.thumbnail ? [p.thumbnail] : []));
            setRejectReason(p.rejectReason || '');
            setShowPhonePublicly(p.showPhonePublicly !== false);

            const pi = p.posterInfo || {};
            setGender(pi.gender || 'other');
            setBirthYear(pi.birthYear ? String(pi.birthYear) : '');
            setOccupation(pi.occupation || 'student');
            setWorkplaceOrSchool(pi.workplaceOrSchool || '');
            setHometown(pi.hometown || '');
            setBio(pi.bio || '');

            const lf = p.lifestyle || {};
            setPreferredGender(lf.preferredGender || 'any');
            setPreferredOccupation(lf.preferredOccupation || 'any');
            setSleepSchedule(lf.sleepSchedule || 'flexible');
            setCurfewNote(lf.curfewNote || 'Giờ giấc tự do');
            setCookingHabit(lf.cookingHabit || 'cook_separately');
            setSmoking(lf.smoking || 'no');
            setDrinking(lf.drinking || 'occasionally');
            setPets(lf.pets || 'no');
            setCleanliness(lf.cleanliness || 'very_clean');
            setGuestPolicy(lf.guestPolicy || 'ask_first');
            setNoiseLevel(lf.noiseLevel || 'quiet');
            setExtraNotes(lf.extraNotes || '');
          }
        } else {
          const res = await roommateApi.getFormOptions();
          if (res.code === 200 && res.data) {
            setMyRooms(res.data.myRooms || []);
          }
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Không thể tải dữ liệu biểu mẫu!');
      } finally {
        setLoading(false);
      }
    };
    loadInitial();
  }, [id, isEdit]);

  const handleLinkMyRoom = (roomId) => {
    setLinkedRoomId(roomId);
    const chosen = myRooms.find((r) => r._id === roomId);
    if (!chosen) return;
    setPostType('HAVE_ROOM');
    if (!title.trim()) {
      setTitle(`Tìm bạn ở ghép ${chosen.title}`);
    }
    const cap = Math.max(2, Number(chosen.capacity || 2));
    setTotalCapacity(String(cap));
    setRentPerPerson(String(Math.round((chosen.price || 0) / cap)));
    setDepositPerPerson(String(Math.round((chosen.deposit || 0) / cap)));
    setArea(String(chosen.area || 20));
    setProvince(chosen.province || 'Thành phố Hà Nội');
    setDistrict(chosen.district || '');
    setWard(chosen.ward || '');
    setAddress(chosen.address || '');
    setElectricityPrice(chosen.electricityPrice || '3.800 đ/kWh');
    setWaterPrice(chosen.waterPrice || '30.000 đ/m³');
    setServicePrice(chosen.servicePrice || '100.000 đ/người');
    setAmenities(chosen.amenities || []);
    setRoomDescription(chosen.description || '');
    const imgs = [...new Set([chosen.thumbnail, ...(chosen.images || [])].filter(Boolean))].slice(0, 6);
    setImages(imgs);
    toast.success('Đã tự động điền thông tin từ phòng của bạn!');
  };

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    if (images.length + files.length > 6) {
      toast.error('Chỉ được tải lên tối đa 6 hình ảnh!');
      return;
    }

    const formData = new FormData();
    files.forEach((f) => formData.append('images', f));

    setUploading(true);
    try {
      const res = await roommateApi.uploadImages(formData);
      if (res.code === 200 && Array.isArray(res.images)) {
        setImages((prev) => [...prev, ...res.images].slice(0, 6));
        toast.success('Tải ảnh lên thành công!');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi khi tải ảnh lên!');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const toggleAmenity = (item) => {
    setAmenities((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    );
  };

  const handleSubmit = async (actionStatus) => {
    if (!title.trim() || title.trim().length < 5) {
      toast.error('Vui lòng nhập tiêu đề từ 5 ký tự trở lên!');
      return;
    }
    if (!address.trim() || address.trim().length < 3) {
      toast.error('Vui lòng nhập địa chỉ phòng trọ!');
      return;
    }
    if (rentPerPerson === '' || Number(rentPerPerson) < 0) {
      toast.error('Vui lòng nhập chi phí thuê dự kiến mỗi người!');
      return;
    }

    const payload = {
      title: title.trim(),
      postType,
      linkedRoomId: linkedRoomId || null,
      province,
      district: district.trim(),
      ward: ward.trim(),
      address: address.trim(),
      thumbnail: images[0] || '/client/assets/images/product-1.jpg',
      images: images.length > 0 ? images : ['/client/assets/images/product-1.jpg'],
      area: Number(area) || 20,
      totalCapacity: Number(totalCapacity) || 2,
      neededSlots: Number(neededSlots) || 1,
      rentPerPerson: Number(rentPerPerson) || 0,
      depositPerPerson: Number(depositPerPerson) || 0,
      electricityPrice,
      waterPrice,
      servicePrice,
      amenities,
      roomDescription,
      moveInDate,
      showPhonePublicly,
      actionStatus,
      posterInfo: {
        gender,
        birthYear: birthYear ? Number(birthYear) : null,
        occupation,
        workplaceOrSchool,
        hometown,
        bio
      },
      lifestyle: {
        preferredGender,
        preferredOccupation,
        sleepSchedule,
        curfewNote,
        cookingHabit,
        smoking,
        drinking,
        pets,
        cleanliness,
        guestPolicy,
        noiseLevel,
        extraNotes
      }
    };

    setSubmitting(true);
    try {
      const res = isEdit
        ? await roommateApi.updatePost(id, payload)
        : await roommateApi.createPost(payload);
      if (res.code === 200) {
        toast.success(res.message || 'Đã lưu bài tìm bạn ghép!');
        navigate(backPath);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Có lỗi xảy ra khi lưu bài đăng!');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto p-6 space-y-4">
        <div className="h-10 w-64 bg-slate-200 rounded-2xl animate-pulse" />
        <div className="h-96 bg-slate-100 rounded-3xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 pt-3 pb-16 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to={backPath}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8C6239] hover:underline no-underline mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại danh sách bài ghép của tôi</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#1C1B19] m-0">
            {isEdit ? 'Chỉnh Sửa Bài Tìm Bạn Ghép Trọ' : 'Đăng Bài Tìm Bạn Ghép Trọ'}
          </h1>
          <p className="text-xs text-[#6E6A63] mt-1 m-0">
            Bài đăng sẽ được Admin kiểm duyệt trước khi hiển thị công khai trên hệ thống TroNest.
          </p>
        </div>
      </div>

      {rejectReason && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <div>
            <strong className="block">Lý do bị từ chối lần trước:</strong>
            <span>{rejectReason}</span>
          </div>
        </div>
      )}

      {/* Chủ trọ chọn nhanh phòng đã duyệt */}
      {isLandlord && myRooms.length > 0 && (
        <div className="bg-white p-5 rounded-3xl border border-[#E6DFD3] shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#8C6239]">
            <Home className="w-4 h-4" />
            <span>Liên kết nhanh với phòng trọ của bạn (Tùy chọn)</span>
          </div>
          <select
            value={linkedRoomId}
            onChange={(e) => handleLinkMyRoom(e.target.value)}
            className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs font-medium text-[#1C1B19] outline-none focus:border-[#A67C52]"
          >
            <option value="">-- Tự nhập thông tin phòng mới hoặc chọn phòng có sẵn --</option>
            {myRooms.map((r) => (
              <option key={r._id} value={r._id}>
                {r.title} — {(r.price || 0).toLocaleString('vi-VN')} đ/tháng ({r.address})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* PHẦN 1: THÔNG TIN PHÒNG TRỌ & CHI PHÍ */}
      <div className="bg-white p-6 rounded-3xl border border-[#E6DFD3] shadow-xs space-y-5">
        <div className="flex items-center gap-2 text-base font-serif font-bold text-[#1C1B19] border-b border-[#F0EAE0] pb-3">
          <MapPin className="w-4 h-4 text-[#A67C52]" />
          <span>1. Thông tin phòng trọ & Chi phí ghép</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">
              Tiêu đề bài đăng <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Tìm 1 bạn nữ ở ghép phòng Studio khép kín ngõ 175 Xuân Thủy, Cầu Giấy"
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] focus:bg-white focus:border-[#A67C52] outline-none text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Hình thức ghép trọ</label>
            <select
              value={postType}
              onChange={(e) => setPostType(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            >
              <option value="HAVE_ROOM">Đã có sẵn phòng, tìm người vào ở ghép</option>
              <option value="FIND_TOGETHER">Tìm bạn cùng đi thuê chung phòng mới</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Thời gian có thể dọn vào</label>
            <input
              type="text"
              value={moveInDate}
              onChange={(e) => setMoveInDate(e.target.value)}
              placeholder="VD: Ở ngay / Đầu tháng sau"
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">
              Tiền phòng dự kiến / người (VNĐ/tháng) <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              min="0"
              value={rentPerPerson}
              onChange={(e) => setRentPerPerson(e.target.value)}
              placeholder="VD: 1800000"
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Tiền cọc / người (VNĐ)</label>
            <input
              type="number"
              min="0"
              value={depositPerPerson}
              onChange={(e) => setDepositPerPerson(e.target.value)}
              placeholder="VD: 1800000"
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-3 md:col-span-2">
            <div>
              <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Diện tích (m²)</label>
              <input
                type="number"
                min="1"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Tổng số người ở</label>
              <input
                type="number"
                min="1"
                value={totalCapacity}
                onChange={(e) => setTotalCapacity(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Cần tìm thêm</label>
              <input
                type="number"
                min="1"
                value={neededSlots}
                onChange={(e) => setNeededSlots(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Tỉnh / Thành phố</label>
            <select
              value={province}
              onChange={(e) => {
                setProvince(e.target.value);
                setWard('');
              }}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            >
              {provincesList.map((p) => (
                <option key={p.code} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Phường / Xã</label>
            <select
              value={ward}
              onChange={(e) => setWard(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            >
              <option value="">-- Chọn Phường / Xã --</option>
              {wardsList.map((w) => (
                <option key={w.code} value={w.name}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Quận / Khu vực (nếu có)</label>
            <input
              type="text"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder="VD: Cầu Giấy"
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">
              Địa chỉ cụ thể <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="VD: Số 18 ngõ 175 Xuân Thủy"
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:col-span-2">
            <div>
              <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Giá điện</label>
              <input
                type="text"
                value={electricityPrice}
                onChange={(e) => setElectricityPrice(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Giá nước</label>
              <input
                type="text"
                value={waterPrice}
                onChange={(e) => setWaterPrice(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Phí dịch vụ / Wifi</label>
              <input
                type="text"
                value={servicePrice}
                onChange={(e) => setServicePrice(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
              />
            </div>
          </div>

          {/* Tiện ích */}
          <div className="md:col-span-2 space-y-2">
            <label className="block text-xs font-bold text-[#1C1B19]">Tiện nghi phòng trọ</label>
            <div className="flex flex-wrap gap-2">
              {COMMON_AMENITIES.map((item) => {
                const active = amenities.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleAmenity(item)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-all ${
                      active
                        ? 'bg-[#A67C52] text-white border-[#A67C52]'
                        : 'bg-[#FAF7F2] text-[#2A2825] border-[#E6DFD3] hover:border-[#A67C52]'
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hình ảnh */}
          <div className="md:col-span-2 space-y-2">
            <label className="block text-xs font-bold text-[#1C1B19]">Hình ảnh thực tế phòng (tối đa 6 ảnh)</label>
            <div className="flex flex-wrap gap-3">
              {images.map((img, idx) => (
                <div key={idx} className="relative w-24 h-24 rounded-2xl overflow-hidden border border-[#E6DFD3]">
                  <img src={img} alt="Room" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {images.length < 6 && (
                <label className="w-24 h-24 rounded-2xl border-2 border-dashed border-[#D4C2AA] bg-[#FAF7F2] hover:bg-[#F5EFE6] flex flex-col items-center justify-center text-[11px] font-bold text-[#8C6239] cursor-pointer">
                  <Upload className="w-5 h-5 mb-1" />
                  <span>{uploading ? 'Đang tải...' : 'Thêm ảnh'}</span>
                  <input type="file" multiple accept="image/*" onChange={handleImageUpload} className="hidden" disabled={uploading} />
                </label>
              )}
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Mô tả chi tiết phòng trọ</label>
            <textarea
              rows={3}
              value={roomDescription}
              onChange={(e) => setRoomDescription(e.target.value)}
              placeholder="Mô tả không gian phòng, vị trí gần trường học/xe buýt, an ninh, chỗ để xe..."
              className="w-full px-4 py-3 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] focus:bg-white focus:border-[#A67C52] outline-none text-xs"
            />
          </div>
        </div>
      </div>

      {/* PHẦN 2: THÔNG TIN NGƯỜI TÌM GHÉP */}
      <div className="bg-white p-6 rounded-3xl border border-[#E6DFD3] shadow-xs space-y-5">
        <div className="flex items-center gap-2 text-base font-serif font-bold text-[#1C1B19] border-b border-[#F0EAE0] pb-3">
          <Users className="w-4 h-4 text-[#A67C52]" />
          <span>2. Thông tin người đăng tìm ghép</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Giới tính</label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            >
              <option value="male">Nam</option>
              <option value="female">Nữ</option>
              <option value="other">Khác</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Năm sinh</label>
            <input
              type="number"
              min="1960"
              max="2010"
              value={birthYear}
              onChange={(e) => setBirthYear(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Nghề nghiệp</label>
            <select
              value={occupation}
              onChange={(e) => setOccupation(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            >
              <option value="student">Sinh viên</option>
              <option value="worker">Người đi làm</option>
              <option value="freelancer">Làm tự do / Freelancer</option>
              <option value="other">Khác</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Trường học / Nơi làm việc</label>
            <input
              type="text"
              value={workplaceOrSchool}
              onChange={(e) => setWorkplaceOrSchool(e.target.value)}
              placeholder="VD: ĐH Quốc Gia Hà Nội / Công ty phần mềm Cầu Giấy"
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Quê quán</label>
            <input
              type="text"
              value={hometown}
              onChange={(e) => setHometown(e.target.value)}
              placeholder="VD: Nam Định / Nghệ An"
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            />
          </div>

          <div className="sm:col-span-2 md:col-span-3">
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Giới thiệu ngắn về bản thân</label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="VD: Mình hòa đồng, gọn gàng, tôn trọng không gian riêng tư, đi làm hành chính..."
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            />
          </div>
        </div>
      </div>

      {/* PHẦN 3: THÓI QUEN ĂN Ở & GIỜ GIẤC SINH HOẠT */}
      <div className="bg-white p-6 rounded-3xl border border-[#E6DFD3] shadow-xs space-y-5">
        <div className="flex items-center gap-2 text-base font-serif font-bold text-[#1C1B19] border-b border-[#F0EAE0] pb-3">
          <Clock className="w-4 h-4 text-[#A67C52]" />
          <span>3. Thói quen ăn ở, giờ giấc sinh hoạt & Tiêu chí bạn ghép</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Ưu tiên giới tính ghép</label>
            <select
              value={preferredGender}
              onChange={(e) => setPreferredGender(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            >
              <option value="any">Không yêu cầu</option>
              <option value="male">Chỉ tìm Nam</option>
              <option value="female">Chỉ tìm Nữ</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Ưu tiên đối tượng</label>
            <select
              value={preferredOccupation}
              onChange={(e) => setPreferredOccupation(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            >
              <option value="any">Sinh viên / Đi làm đều được</option>
              <option value="student">Ưu tiên Sinh viên</option>
              <option value="worker">Ưu tiên Người đi làm</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Giờ giấc ngủ nghỉ</label>
            <select
              value={sleepSchedule}
              onChange={(e) => setSleepSchedule(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            >
              <option value="flexible">Linh hoạt</option>
              <option value="early_bird">Ngủ sớm dậy sớm (trước 23h)</option>
              <option value="night_owl">Thức khuya / Làm việc đêm</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Thói quen ăn uống</label>
            <select
              value={cookingHabit}
              onChange={(e) => setCookingHabit(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            >
              <option value="cook_separately">Tự nấu ăn riêng</option>
              <option value="share_cooking">Đi chợ & nấu ăn chung</option>
              <option value="eat_out">Ít nấu, hay ăn ngoài</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Hút thuốc lá</label>
            <select
              value={smoking}
              onChange={(e) => setSmoking(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            >
              <option value="no">Không hút thuốc</option>
              <option value="outside_only">Hút ngoài ban công</option>
              <option value="yes">Có hút thuốc</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Rượu bia / Giao lưu</label>
            <select
              value={drinking}
              onChange={(e) => setDrinking(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            >
              <option value="no">Không uống</option>
              <option value="occasionally">Thỉnh thoảng giao lưu</option>
              <option value="often">Hay tụ tập bạn bè</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Nuôi thú cưng</label>
            <select
              value={pets}
              onChange={(e) => setPets(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            >
              <option value="no">Không nuôi thú cưng</option>
              <option value="ok_with_pets">Thoải mái nếu bạn nuôi pet</option>
              <option value="has_pet">Mình đang nuôi thú cưng</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Mức độ sạch sẽ / Gọn gàng</label>
            <select
              value={cleanliness}
              onChange={(e) => setCleanliness(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            >
              <option value="very_clean">Rất sạch sẽ, gọn gàng</option>
              <option value="normal">Bình thường, chia lịch dọn phòng</option>
              <option value="relaxed">Thoải mái, không quá khắt khe</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Dẫn bạn bè về phòng</label>
            <select
              value={guestPolicy}
              onChange={(e) => setGuestPolicy(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            >
              <option value="ask_first">Báo trước khi có bạn ghé chơi</option>
              <option value="no_overnight">Không dẫn bạn qua đêm</option>
              <option value="free">Thoải mái đón bạn bè</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Không gian sinh hoạt</label>
            <select
              value={noiseLevel}
              onChange={(e) => setNoiseLevel(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            >
              <option value="quiet">Ưa yên tĩnh để học/nghỉ ngơi</option>
              <option value="moderate">Sinh hoạt bình thường</option>
              <option value="lively">Thoải mái, vui vẻ</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Quy định giờ cổng / ra vào</label>
            <input
              type="text"
              value={curfewNote}
              onChange={(e) => setCurfewNote(e.target.value)}
              placeholder="VD: Giờ giấc tự do khóa vân tay / Đóng cổng lúc 23h30"
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-xs font-bold text-[#1C1B19] mb-1.5">Ghi chú thêm về sinh hoạt chung</label>
            <textarea
              rows={2}
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder="VD: Cần bạn trả tiền phòng đúng hẹn mùng 5 hàng tháng, dùng đồ chung nhớ dọn rửa ngay..."
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs outline-none"
            />
          </div>
        </div>

        {/* Tuỳ chọn riêng tư */}
        <label className="flex items-center gap-3 p-4 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] cursor-pointer text-xs">
          <input
            type="checkbox"
            checked={showPhonePublicly}
            onChange={(e) => setShowPhonePublicly(e.target.checked)}
            className="w-4 h-4 accent-[#8C6239]"
          />
          <div>
            <strong className="text-[#1C1B19] block">Hiển thị số điện thoại công khai trên bài đăng</strong>
            <span className="text-[#6E6A63]">
              Nếu bỏ chọn, người quan tâm vẫn có thể nhắn tin trực tiếp với bạn qua hệ thống Chat của TroNest.
            </span>
          </div>
        </label>
      </div>

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          disabled={submitting}
          onClick={() => handleSubmit('DRAFT')}
          className="px-5 py-3 rounded-2xl border border-[#E6DFD3] bg-white hover:bg-[#FAF7F2] text-[#1C1B19] text-xs font-bold cursor-pointer disabled:opacity-60"
        >
          Lưu bản nháp
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => handleSubmit('PENDING')}
          className="px-6 py-3 rounded-2xl bg-[#8C6239] hover:bg-[#6E4B26] text-white text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-60"
        >
          <Sparkles className="w-4 h-4" />
          <span>{submitting ? 'Đang xử lý...' : 'Gửi Admin Phê Duyệt'}</span>
        </button>
      </div>
    </div>
  );
};
