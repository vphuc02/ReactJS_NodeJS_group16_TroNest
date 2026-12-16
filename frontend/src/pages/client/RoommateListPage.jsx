import React, { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { roommateApi } from '../../api/roommateApi';
import { roomApi } from '../../api/roomApi';
import { useAuth } from '../../context/AuthContext';
import { RoommateCard } from '../../components/common/RoommateCard';
import toast from 'react-hot-toast';

export const RoommateListPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { isAuthenticated } = useAuth();

  const [posts, setPosts] = useState([]);
  const [paging, setPaging] = useState(null);
  const [provinces, setProvinces] = useState([]);
  const [loading, setLoading] = useState(true);

  const keyword = searchParams.get('keyword') || '';
  const province = searchParams.get('province') || '';
  const preferredGender = searchParams.get('preferredGender') || '';
  const sleepSchedule = searchParams.get('sleepSchedule') || '';
  const cookingHabit = searchParams.get('cookingHabit') || '';
  const smoking = searchParams.get('smoking') || '';
  const pets = searchParams.get('pets') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const sort = searchParams.get('sort') || 'newest';
  const [searchInput, setSearchInput] = useState(keyword);

  useEffect(() => {
    roomApi
      .getProvinces()
      .then((res) => {
        if (Array.isArray(res)) setProvinces(res);
      })
      .catch(() => {});
  }, []);

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    try {
      const params = Object.fromEntries(searchParams.entries());
      const res = await roommateApi.getPosts(params);
      if (res.code === 200 && res.data) {
        setPosts(res.data.posts || []);
        setPaging(res.data.paging);
      }
    } catch {
      toast.error('Không thể tải danh sách tìm bạn ghép trọ!');
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  const updateFilter = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.set('page', '1');
    setSearchParams(next);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    updateFilter('keyword', searchInput.trim());
  };

  const handleReset = () => {
    setSearchInput('');
    setSearchParams({});
  };

  const handlePageChange = (newPage) => {
    if (!paging || newPage < 1 || newPage > paging.totalPages) return;
    const next = new URLSearchParams(searchParams);
    next.set('page', String(newPage));
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const createLink = '/roommates/create';
  const myPostsLink = '/roommates/my-posts';

  return (
    <div className="pb-16 pt-2 sm:pt-4">
      <div className="w-[96%] max-w-[1400px] mx-auto px-2 sm:px-4 space-y-6">
        {/* Hero Header */}
        <div className="rounded-3xl bg-white border border-[#E6DFD3] p-6 sm:p-8 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF7F2] border border-[#E6DFD3] text-[11px] font-bold uppercase tracking-wider text-[#A67C52]">
              <i className="fa-solid fa-people-roof"></i>
              Cộng Đồng Ở Ghép TroNest
            </span>
            <h1 className="text-2xl sm:text-4xl font-serif font-bold text-[#1C1B19] m-0">
              Tìm Bạn Ghép Trọ Hợp Lối Sống
            </h1>
            <p className="text-sm text-[#6E6A63] leading-relaxed m-0">
              Xem rõ phòng trọ thực tế, chi phí chia đầu người, giờ giấc sinh hoạt, thói quen ăn ở và nhắn tin trao đổi trực tiếp qua web trước khi dọn vào ở.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {isAuthenticated && (
              <Link
                to={myPostsLink}
                className="px-4 py-2.5 rounded-full border border-[#E6DFD3] bg-[#FAF7F2] hover:bg-[#F5EFE6] text-[#1C1B19] text-xs font-bold flex items-center gap-2 no-underline transition-all"
              >
                <i className="fa-solid fa-folder-open text-[#A67C52]"></i>
                <span>Bài đăng của tôi</span>
              </Link>
            )}
            <Link
              to={isAuthenticated ? createLink : '/login?redirect=/roommates/create'}
              className="px-5 py-2.5 rounded-full bg-[#8C6239] hover:bg-[#6E4B26] text-white text-xs font-bold flex items-center gap-2 no-underline shadow-md transition-all"
            >
              <i className="fa-solid fa-plus"></i>
              <span>Đăng tin tìm bạn ghép</span>
            </Link>
          </div>
        </div>

        {/* Bộ lọc chi tiết */}
        <div className="rounded-3xl bg-white border border-[#E6DFD3] p-5 shadow-xs space-y-4">
          <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 relative">
              <i className="fa-solid fa-magnifying-glass text-[#9A9389] text-xs absolute left-4 top-3.5"></i>
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm theo khu vực, trường học, tiêu đề bài đăng..."
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] focus:bg-white focus:border-[#A67C52] outline-none text-xs font-medium text-[#1C1B19]"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={province}
                onChange={(e) => updateFilter('province', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] focus:bg-white focus:border-[#A67C52] outline-none text-xs font-medium text-[#1C1B19]"
              >
                <option value="">Tất cả Tỉnh / Thành phố</option>
                {provinces.map((p) => (
                  <option key={p.code} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={maxPrice}
                onChange={(e) => updateFilter('maxPrice', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] focus:bg-white focus:border-[#A67C52] outline-none text-xs font-medium text-[#1C1B19]"
              >
                <option value="">Mọi mức giá</option>
                <option value="1500000">Dưới 1.5 tr/người</option>
                <option value="2500000">Dưới 2.5 tr/người</option>
                <option value="3500000">Dưới 3.5 tr/người</option>
                <option value="5000000">Dưới 5 tr/người</option>
              </select>
            </div>

            <div className="md:col-span-2 flex gap-2">
              <button
                type="submit"
                className="flex-1 py-2.5 px-4 rounded-2xl bg-[#1C1B19] hover:bg-[#2A2825] text-white text-xs font-bold cursor-pointer transition-colors"
              >
                Tìm kiếm
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="px-3 py-2.5 rounded-2xl bg-[#FAF7F2] hover:bg-[#EFE9DF] border border-[#E6DFD3] text-[#6E6A63] text-xs font-bold cursor-pointer"
                title="Đặt lại bộ lọc"
              >
                <i className="fa-solid fa-rotate-left"></i>
              </button>
            </div>
          </form>

          {/* Bộ lọc thói quen ăn ở & sinh hoạt */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2 border-t border-[#F0EAE0]">
            <select
              value={preferredGender}
              onChange={(e) => updateFilter('preferredGender', e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs text-[#2A2825] outline-none"
            >
              <option value="">Giới tính: Tất cả</option>
              <option value="male">Ưu tiên Nam</option>
              <option value="female">Ưu tiên Nữ</option>
              <option value="any">Không yêu cầu</option>
            </select>

            <select
              value={sleepSchedule}
              onChange={(e) => updateFilter('sleepSchedule', e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs text-[#2A2825] outline-none"
            >
              <option value="">Giờ giấc: Tất cả</option>
              <option value="early_bird">Ngủ sớm dậy sớm</option>
              <option value="night_owl">Thức khuya / Cú đêm</option>
              <option value="flexible">Giờ giấc linh hoạt</option>
            </select>

            <select
              value={cookingHabit}
              onChange={(e) => updateFilter('cookingHabit', e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs text-[#2A2825] outline-none"
            >
              <option value="">Ăn uống: Tất cả</option>
              <option value="share_cooking">Nấu ăn chung</option>
              <option value="cook_separately">Tự nấu riêng</option>
              <option value="eat_out">Chủ yếu ăn ngoài</option>
            </select>

            <select
              value={smoking}
              onChange={(e) => updateFilter('smoking', e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs text-[#2A2825] outline-none"
            >
              <option value="">Hút thuốc: Tất cả</option>
              <option value="no">Không hút thuốc</option>
              <option value="outside_only">Hút ngoài ban công</option>
            </select>

            <select
              value={pets}
              onChange={(e) => updateFilter('pets', e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs text-[#2A2825] outline-none"
            >
              <option value="">Thú cưng: Tất cả</option>
              <option value="no">Không nuôi pet</option>
              <option value="ok_with_pets">Cho nuôi pet</option>
            </select>

            <select
              value={sort}
              onChange={(e) => updateFilter('sort', e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs text-[#2A2825] outline-none"
            >
              <option value="newest">Mới nhất</option>
              <option value="price-asc">Giá thấp đến cao</option>
              <option value="price-desc">Giá cao đến thấp</option>
              <option value="views-desc">Nhiều lượt xem</option>
            </select>
          </div>
        </div>

        {/* Kết quả */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-96 rounded-2xl bg-[#E6DFD3]/45 animate-pulse" />
            ))}
          </div>
        ) : posts.length > 0 ? (
          <>
            <div className="flex items-center justify-between text-xs text-[#6E6A63]">
              <span>
                Tìm thấy <strong className="text-[#1C1B19]">{paging?.total || posts.length}</strong> bài tìm bạn ghép trọ đã được duyệt
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {posts.map((post) => (
                <RoommateCard key={post._id} post={post} />
              ))}
            </div>

            {paging && paging.totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-4">
                <button
                  type="button"
                  disabled={paging.currentPage <= 1}
                  onClick={() => handlePageChange(paging.currentPage - 1)}
                  className="px-4 py-2 rounded-full bg-white border border-[#E6DFD3] text-xs font-bold text-[#1C1B19] disabled:opacity-40 cursor-pointer"
                >
                  Trang trước
                </button>
                <span className="text-xs font-bold text-[#6E6A63] px-3">
                  Trang {paging.currentPage} / {paging.totalPages}
                </span>
                <button
                  type="button"
                  disabled={paging.currentPage >= paging.totalPages}
                  onClick={() => handlePageChange(paging.currentPage + 1)}
                  className="px-4 py-2 rounded-full bg-white border border-[#E6DFD3] text-xs font-bold text-[#1C1B19] disabled:opacity-40 cursor-pointer"
                >
                  Trang sau
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="bg-white rounded-3xl border border-[#E6DFD3] p-14 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-[#FAF7F2] text-[#A67C52] flex items-center justify-center mx-auto text-2xl">
              <i className="fa-solid fa-user-group"></i>
            </div>
            <h3 className="text-xl font-serif font-bold text-[#1C1B19] m-0">
              Chưa có bài tìm bạn ghép nào phù hợp
            </h3>
            <p className="text-xs text-[#6E6A63] max-w-md mx-auto">
              Bạn có thể thử nới lỏng bộ lọc hoặc chủ động đăng bài tìm bạn ghép trọ để mọi người tìm thấy bạn.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleReset}
                className="px-5 py-2.5 rounded-full bg-[#FAF7F2] border border-[#E6DFD3] text-xs font-bold text-[#1C1B19] cursor-pointer"
              >
                Xóa bộ lọc
              </button>
              <Link
                to={isAuthenticated ? createLink : '/login?redirect=/roommates/create'}
                className="px-5 py-2.5 rounded-full bg-[#8C6239] text-white text-xs font-bold no-underline"
              >
                Đăng bài ngay
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
