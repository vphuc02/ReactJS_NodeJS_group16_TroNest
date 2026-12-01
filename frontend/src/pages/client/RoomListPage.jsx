import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { roomApi } from '../../api/roomApi';
import { RoomCard } from '../../components/common/RoomCard';
import toast from 'react-hot-toast';

const FALLBACK_PROVINCES = [
  { code: '01', name: 'Thành phố Hà Nội' },
  { code: '79', name: 'Thành phố Hồ Chí Minh' },
  { code: '48', name: 'Thành phố Đà Nẵng' }
];

const normalizeProvinceName = (name = '') =>
  String(name).replace(/^(Thành phố|Tỉnh)\s+/i, '').trim();

const normalizePriceRange = (val = '') => {
  if (val === 'under-2m') return '<2m';
  if (val === '2m-4m') return '2-4m';
  if (val === '4m-7m') return '4-7m';
  if (val === 'above-7m') return '>7m';
  return val;
};

const normalizeAreaRange = (val = '') => {
  if (val === 'under-20') return '<20';
  if (val === 'above-50') return '>50';
  return val;
};

export const RoomListPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [rooms, setRooms] = useState([]);
  const [categories, setCategories] = useState([]);
  const [favoriteRoomIds, setFavoriteRoomIds] = useState([]);
  const [totalRooms, setTotalRooms] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  // Local filter states (đồng bộ hoàn toàn với bộ lọc trang chủ)
  const [keyword, setKeyword] = useState(searchParams.get('keyword') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [province, setProvince] = useState(() => normalizeProvinceName(searchParams.get('province') || ''));
  const [ward, setWard] = useState(searchParams.get('ward') || '');
  const [priceRange, setPriceRange] = useState(() => normalizePriceRange(searchParams.get('priceRange') || ''));
  const [areaRange, setAreaRange] = useState(() => normalizeAreaRange(searchParams.get('areaRange') || ''));
  const [sort, setSort] = useState(searchParams.get('sort') || 'newest');
  const currentPage = Number(searchParams.get('page')) || 1;

  // Geo options
  const [provincesList, setProvincesList] = useState([]);
  const [wardsList, setWardsList] = useState([]);
  const [wardsLoading, setWardsLoading] = useState(false);

  // Nearby GPS state (đồng bộ với nút "Gần tôi" ở trang chủ)
  const [nearbyMode, setNearbyMode] = useState(false);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyLabel, setNearbyLabel] = useState('');

  // Fetch provinces list
  useEffect(() => {
    const fetchProvinces = async () => {
      try {
        const list = await roomApi.getProvinces();
        if (Array.isArray(list) && list.length > 0) {
          setProvincesList(list);
        } else {
          setProvincesList(FALLBACK_PROVINCES);
        }
      } catch {
        setProvincesList(FALLBACK_PROVINCES);
      }
    };
    fetchProvinces();
  }, []);

  // When province changes or is initialized from query, fetch wards
  useEffect(() => {
    if (!province || provincesList.length === 0) {
      setWardsList([]);
      setWardsLoading(false);
      return;
    }
    const normalizedTarget = normalizeProvinceName(province).toLowerCase();
    const match = provincesList.find((p) => {
      const normalizedOption = normalizeProvinceName(p.name).toLowerCase();
      return (
        normalizedOption === normalizedTarget ||
        p.name.toLowerCase() === province.toLowerCase() ||
        normalizedOption.includes(normalizedTarget)
      );
    });
    if (match && match.code) {
      let active = true;
      setWardsLoading(true);
      roomApi.getWards(match.code)
        .then((list) => {
          if (active && Array.isArray(list)) setWardsList(list);
        })
        .catch((err) => console.error('Lỗi tải phường/xã:', err))
        .finally(() => {
          if (active) setWardsLoading(false);
        });
      return () => {
        active = false;
      };
    } else {
      setWardsList([]);
      setWardsLoading(false);
    }
  }, [province, provincesList]);

  useEffect(() => {
    setKeyword(searchParams.get('keyword') || '');
    setCategory(searchParams.get('category') || '');
    setProvince(normalizeProvinceName(searchParams.get('province') || ''));
    setWard(searchParams.get('ward') || '');
    setPriceRange(normalizePriceRange(searchParams.get('priceRange') || ''));
    setAreaRange(normalizeAreaRange(searchParams.get('areaRange') || ''));
    setSort(searchParams.get('sort') || 'newest');
    setNearbyMode(false);
    setNearbyLabel('');

    const fetchRooms = async () => {
      setLoading(true);
      try {
        const params = Object.fromEntries(searchParams.entries());
        const res = await roomApi.getRooms(params);
        if (res.code === 200 && res.data) {
          setRooms(res.data.rooms || []);
          setCategories(res.data.categories || []);
          setFavoriteRoomIds(res.data.favoriteRoomIds || []);
          setTotalRooms(res.data.totalRooms || 0);
          setTotalPages(res.data.totalPages || 1);
        }
      } catch (err) {
        console.error('Lỗi tải danh sách phòng:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchRooms();
  }, [searchParams]);

  const handleApplyFilter = (e) => {
    e.preventDefault();
    setNearbyMode(false);
    setNearbyLabel('');
    const newParams = new URLSearchParams();
    if (keyword.trim()) newParams.set('keyword', keyword.trim());
    if (category) newParams.set('category', category);
    if (province) newParams.set('province', province);
    if (ward) newParams.set('ward', ward);
    if (priceRange) newParams.set('priceRange', priceRange);
    if (areaRange) newParams.set('areaRange', areaRange);
    if (sort && sort !== 'newest') newParams.set('sort', sort);
    newParams.set('page', '1');
    setSearchParams(newParams);
  };

  const handleResetFilter = () => {
    setKeyword('');
    setCategory('');
    setProvince('');
    setWard('');
    setWardsList([]);
    setPriceRange('');
    setAreaRange('');
    setSort('newest');
    setNearbyMode(false);
    setNearbyLabel('');
    setSearchParams({});
  };

  const handleFindNearby = () => {
    if (!navigator.geolocation) {
      toast.error('Trình duyệt của bạn không hỗ trợ định vị GPS!');
      return;
    }

    setNearbyLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await roomApi.getNearbyRooms({
            lat: latitude,
            lng: longitude,
            limit: 12,
            radius: 5000
          });

          if (res.code === 200) {
            const foundRooms = res.rooms || [];
            setRooms(foundRooms);
            setTotalRooms(foundRooms.length);
            setTotalPages(1);
            setNearbyMode(true);
            setNearbyLabel(res.geo?.displayName || res.province || 'Vị trí hiện tại của bạn');
            toast.success(`Tìm thấy ${foundRooms.length} phòng gần vị trí của bạn!`);
          } else {
            toast.error(res.message || 'Không tìm thấy phòng trọ gần đây.');
          }
        } catch {
          toast.error('Lỗi kết nối khi tìm phòng quanh bạn!');
        } finally {
          setNearbyLoading(false);
        }
      },
      () => {
        setNearbyLoading(false);
        toast.error('Vui lòng bật quyền truy cập vị trí trên trình duyệt để tìm phòng trọ gần bạn!');
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  const handleSortChange = (newSort) => {
    setSort(newSort);
    setNearbyMode(false);
    setNearbyLabel('');
    const newParams = new URLSearchParams(searchParams);
    newParams.set('sort', newSort);
    newParams.set('page', '1');
    setSearchParams(newParams);
  };

  const handlePageChange = (newPage) => {
    const newParams = new URLSearchParams(searchParams);
    newParams.set('page', String(newPage));
    setSearchParams(newParams);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const hasActiveFilters = Boolean(
    keyword.trim() || category || province || ward || priceRange || areaRange || nearbyMode
  );

  const quickTags = [
    { label: 'Dưới 2 triệu', to: '/rooms?priceRange=<2m', active: priceRange === '<2m' },
    { label: 'Từ 2 - 4 triệu', to: '/rooms?priceRange=2-4m', active: priceRange === '2-4m' },
    { label: 'Studio tiện nghi', to: '/rooms?category=can-ho-mini-studio', active: category === 'can-ho-mini-studio' },
    { label: 'Chung cư mini', to: '/rooms?category=chung-cu-mini', active: category === 'chung-cu-mini' },
    { label: 'Hà Nội', to: '/rooms?province=Hà Nội', active: province === 'Hà Nội' },
    { label: 'TP. Hồ Chí Minh', to: '/rooms?province=Hồ Chí Minh', active: province === 'Hồ Chí Minh' }
  ];

  return (
    <div className="pb-20 pt-2 sm:pt-3">
      <div className="container">

        {/* Title Bar */}
        <div className="client-clean-094 mb-6">
          <h1 className="client-clean-095 text-3xl sm:text-4xl font-serif font-bold text-[#1C1B19]">
            Danh Sách Phòng Trọ Cho Thuê
          </h1>
          <p className="client-clean-096 text-sm text-[#6E6A63] mt-1">
            {nearbyMode ? (
              <>
                Đang hiển thị <b className="client-clean-059 text-[#8C6239]">{totalRooms}</b> phòng trọ gần{' '}
                <b className="text-[#1C1B19]">{nearbyLabel}</b>
              </>
            ) : (
              <>
                Tìm thấy <b className="client-clean-059 text-[#8C6239]">{totalRooms}</b> căn phòng đã được phê duyệt phù hợp với nhu cầu của bạn
              </>
            )}
          </p>
        </div>

        {/* Thanh Bộ Lọc Tìm Kiếm (Giống hệt 100% giao diện Trang Chủ) */}
        <div className="mb-8">
          <form onSubmit={handleApplyFilter} className="home-search-form">
            <div className="search-fields-grid">

              {/* Khu vực / Địa chỉ */}
              <div className="search-field-col col-keyword">
                <label className="search-field-label" htmlFor="rooms-keyword">Khu vực / Địa chỉ</label>
                <div className="search-input-wrapper">
                  <input
                    id="rooms-keyword"
                    type="text"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="Nhập tên đường, địa chỉ, trường học..."
                    className="search-input-control"
                  />
                </div>
              </div>

              {/* Tỉnh / Thành phố */}
              <div className="search-field-col col-province">
                <label className="search-field-label" htmlFor="rooms-province">Tỉnh / Thành phố</label>
                <div className="search-input-wrapper">
                  <select
                    id="rooms-province"
                    value={province}
                    onChange={(e) => {
                      setProvince(e.target.value);
                      setWard('');
                    }}
                    className="search-select-control"
                  >
                    <option value="">Toàn quốc</option>
                    {provincesList.map((p) => (
                      <option key={p.code} value={normalizeProvinceName(p.name)} data-code={p.code}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Phường / Xã */}
              <div className="search-field-col col-ward">
                <label className="search-field-label" htmlFor="rooms-ward">Phường / Xã</label>
                <div className="search-input-wrapper">
                  <select
                    id="rooms-ward"
                    value={ward}
                    onChange={(e) => setWard(e.target.value)}
                    disabled={!province || wardsLoading || wardsList.length === 0}
                    className="search-select-control"
                  >
                    <option value="">
                      {!province
                        ? 'Chọn tỉnh trước'
                        : wardsLoading
                          ? 'Đang tải...'
                          : wardsList.length === 0
                            ? 'Không có dữ liệu'
                            : `Tất cả phường/xã (${wardsList.length})`}
                    </option>
                    {wardsList.map((w) => (
                      <option key={w.code} value={w.name}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Khoảng giá thuê */}
              <div className="search-field-col col-price">
                <label className="search-field-label" htmlFor="rooms-price">Khoảng giá thuê</label>
                <div className="search-input-wrapper">
                  <select
                    id="rooms-price"
                    value={priceRange}
                    onChange={(e) => setPriceRange(e.target.value)}
                    className="search-select-control"
                  >
                    <option value="">Mọi mức giá</option>
                    <option value="<2m">Dưới 2 triệu</option>
                    <option value="2-4m">Từ 2 - 4 triệu</option>
                    <option value="4-7m">Từ 4 - 7 triệu</option>
                    <option value=">7m">Trên 7 triệu</option>
                  </select>
                </div>
              </div>

              {/* Nút Gần tôi (GPS) */}
              <div className="search-field-col col-nearby">
                <button
                  type="button"
                  onClick={handleFindNearby}
                  disabled={nearbyLoading}
                  className="btn-nearby-trigger cursor-pointer"
                  title="Tìm phòng trọ gần vị trí của bạn"
                >
                  <i className="fa-solid fa-location-crosshairs"></i>
                  <span>{nearbyLoading ? 'Đang dò GPS...' : 'Gần tôi'}</span>
                </button>
              </div>

              {/* Nút Submit Tìm Kiếm */}
              <div className="search-field-col col-submit">
                <button type="submit" className="btn-hotelier btn-hotelier-bronze btn-search-submit cursor-pointer">
                  <span>Tìm Phòng</span>
                  <span className="btn-hotelier-icon">
                    <i className="fa-solid fa-magnifying-glass"></i>
                  </span>
                </button>
              </div>

            </div>
          </form>

          {/* Gợi ý phổ biến (Giống hệt Trang Chủ) */}
          <div className="search-quick-tags">
            <span className="quick-tags-title">
              <i className="fa-solid fa-sparkles"></i> Gợi ý phổ biến:
            </span>
            {quickTags.map((tag) => (
              <Link
                key={tag.label}
                to={tag.to}
                className={`quick-tag-item ${tag.active ? '!border-[#A67C52] !bg-[#F5EFE6] !text-[#8C6239]' : ''}`}
              >
                {tag.label}
              </Link>
            ))}
          </div>
        </div>

        {/* Rooms Content */}
        <section className="room-content w-full space-y-6">

          {/* Sort & Quick Extra Filter Bar */}
          <div className="sort-bar client-clean-106 flex flex-wrap items-center justify-between gap-3 p-3.5 bg-white rounded-2xl border border-[#E6DFD3]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="client-clean-107 text-xs font-bold text-[#6E6A63]">Sắp xếp theo:</span>
              <div className="client-clean-108 flex flex-wrap gap-2">
                {[
                  { key: 'newest', label: 'Mới nhất' },
                  { key: 'price-asc', label: 'Giá thấp đến cao' },
                  { key: 'price-desc', label: 'Giá cao đến thấp' },
                  { key: 'area-desc', label: 'Diện tích lớn' },
                  { key: 'views-desc', label: 'Xem nhiều nhất' }
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleSortChange(item.key)}
                    className={`room-sort-link px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                      !nearbyMode && sort === item.key
                        ? 'is-active bg-[#1C1B19] text-white border-[#1C1B19]'
                        : 'bg-[#FAF7F2] text-[#6E6A63] border-[#E6DFD3] hover:text-[#1C1B19] hover:bg-[#F5EFE6]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Loại phòng"
                value={category}
                onChange={(e) => {
                  const val = e.target.value;
                  setCategory(val);
                  const newParams = new URLSearchParams(searchParams);
                  if (val) newParams.set('category', val);
                  else newParams.delete('category');
                  newParams.set('page', '1');
                  setSearchParams(newParams);
                }}
                className="px-3 py-1.5 rounded-full border border-[#E6DFD3] bg-[#FAF7F2] text-xs font-semibold text-[#1C1B19] outline-none focus:border-[#A67C52] cursor-pointer"
              >
                <option value="">Tất cả loại phòng</option>
                {categories.map((c) => (
                  <option key={c._id} value={c.slug || c._id}>
                    {c.title}
                  </option>
                ))}
              </select>

              <select
                aria-label="Diện tích"
                value={areaRange}
                onChange={(e) => {
                  const val = e.target.value;
                  setAreaRange(val);
                  const newParams = new URLSearchParams(searchParams);
                  if (val) newParams.set('areaRange', val);
                  else newParams.delete('areaRange');
                  newParams.set('page', '1');
                  setSearchParams(newParams);
                }}
                className="px-3 py-1.5 rounded-full border border-[#E6DFD3] bg-[#FAF7F2] text-xs font-semibold text-[#1C1B19] outline-none focus:border-[#A67C52] cursor-pointer"
              >
                <option value="">Mọi diện tích</option>
                <option value="<20">Dưới 20 m²</option>
                <option value="20-30">20 - 30 m²</option>
                <option value="30-50">30 - 50 m²</option>
                <option value=">50">Trên 50 m²</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilter}
                  className="px-3 py-1.5 rounded-full border border-[#E6DFD3] bg-white text-[#A67C52] hover:bg-[#F5EFE6] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all"
                >
                  <i className="fa-solid fa-rotate-left text-[11px]"></i>
                  <span>Đặt lại</span>
                </button>
              )}
            </div>
          </div>

          {/* Room Grid */}
          {loading ? (
            <div className="rooms-grid client-clean-109 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-80 bg-[#E6DFD3]/40 rounded-2xl animate-pulse"></div>
              ))}
            </div>
          ) : rooms.length > 0 ? (
            <div className="rooms-grid client-clean-109 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {rooms.map((room) => (
                <RoomCard
                  key={room._id}
                  room={room}
                  isFavorited={favoriteRoomIds.includes(room._id)}
                />
              ))}
            </div>
          ) : (
            <div className="text-center py-20 bg-white rounded-2xl border border-[#E6DFD3] space-y-3">
              <i className="fa-solid fa-house-chimney-crack text-4xl text-[#A67C52]/50"></i>
              <p className="text-base font-bold text-[#1C1B19]">Không tìm thấy phòng trọ nào phù hợp</p>
              <p className="text-xs text-[#6E6A63] max-w-sm mx-auto">
                Vui lòng thử thay đổi khoảng giá, khu vực hoặc đặt lại tiêu chí lọc để xem thêm kết quả.
              </p>
              <button
                type="button"
                onClick={handleResetFilter}
                className="btn-hotelier btn-hotelier-outline cursor-pointer"
              >
                <span>Đặt lại bộ lọc</span>
              </button>
            </div>
          )}

          {/* Pagination */}
          {!nearbyMode && totalPages > 1 && (
            <div className="flex justify-center items-center gap-2 pt-6">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  onClick={() => handlePageChange(p)}
                  className={`w-9 h-9 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    currentPage === p
                      ? 'bg-[#A67C52] text-white shadow-xs'
                      : 'bg-white border border-[#E6DFD3] text-[#6E6A63] hover:bg-[#F5EFE6]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          )}

        </section>

      </div>
    </div>
  );
};
