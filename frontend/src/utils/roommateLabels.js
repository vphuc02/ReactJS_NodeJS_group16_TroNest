export const GENDER_LABELS = {
  male: 'Nam',
  female: 'Nữ',
  other: 'Khác'
};

export const PREFERRED_GENDER_LABELS = {
  any: 'Không yêu cầu giới tính',
  male: 'Ưu tiên Nam',
  female: 'Ưu tiên Nữ'
};

export const OCCUPATION_LABELS = {
  student: 'Sinh viên',
  worker: 'Người đi làm',
  freelancer: 'Làm tự do / Freelancer',
  other: 'Khác'
};

export const PREFERRED_OCCUPATION_LABELS = {
  any: 'Sinh viên / Đi làm đều được',
  student: 'Ưu tiên Sinh viên',
  worker: 'Ưu tiên Người đi làm'
};

export const SLEEP_LABELS = {
  early_bird: 'Ngủ sớm dậy sớm (trước 23h)',
  night_owl: 'Thức khuya / Cú đêm',
  flexible: 'Giờ giấc linh hoạt'
};

export const COOKING_LABELS = {
  share_cooking: 'Nấu ăn & đi chợ chung',
  cook_separately: 'Tự nấu ăn riêng',
  eat_out: 'Ít nấu / Chủ yếu ăn ngoài'
};

export const SMOKING_LABELS = {
  no: 'Không hút thuốc',
  outside_only: 'Hút thuốc ngoài ban công',
  yes: 'Có hút thuốc'
};

export const DRINKING_LABELS = {
  no: 'Không uống rượu bia',
  occasionally: 'Thỉnh thoảng giao lưu',
  often: 'Hay tụ tập bạn bè'
};

export const PETS_LABELS = {
  no: 'Không nuôi thú cưng',
  ok_with_pets: 'Thoải mái nếu bạn nuôi pet',
  has_pet: 'Hiện đang có thú cưng'
};

export const CLEANLINESS_LABELS = {
  very_clean: 'Rất gọn gàng, sạch sẽ',
  normal: 'Gọn gàng mức bình thường',
  relaxed: 'Thoải mái, không quá khắt khe'
};

export const GUEST_POLICY_LABELS = {
  no_overnight: 'Không dẫn bạn qua đêm',
  ask_first: 'Báo trước khi có khách tới',
  free: 'Thoải mái đón bạn bè'
};

export const NOISE_LABELS = {
  quiet: 'Ưa yên tĩnh, không làm ồn',
  moderate: 'Sinh hoạt bình thường',
  lively: 'Vui vẻ, thoải mái trò chuyện'
};

export const POST_TYPE_LABELS = {
  HAVE_ROOM: 'Đã có phòng, tìm bạn ở ghép',
  FIND_TOGETHER: 'Tìm người cùng đi thuê phòng mới'
};

export const ROOMMATE_STATUS_META = {
  APPROVED: { label: 'Đã duyệt', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  PENDING: { label: 'Chờ duyệt', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  REJECTED: { label: 'Cần sửa lại', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  DRAFT: { label: 'Bản nháp', badgeClass: 'bg-slate-100 text-slate-600 border-slate-200' },
  CLOSED: { label: 'Đã tìm đủ', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' }
};

export const formatVndMonthly = (price) => {
  const num = Number(price || 0);
  if (!num) return 'Thỏa thuận';
  if (num >= 1000000) {
    const tr = (num / 1000000).toFixed(num % 100000 === 0 ? 1 : 2).replace(/\.0$/, '');
    return `${tr} tr/người`;
  }
  return `${num.toLocaleString('vi-VN')} đ/người`;
};

export const buildLifestyleHighlights = (lifestyle = {}) => {
  const items = [];
  if (lifestyle.sleepSchedule) {
    items.push({
      key: 'sleep',
      label: SLEEP_LABELS[lifestyle.sleepSchedule] || lifestyle.sleepSchedule,
      shortLabel:
        lifestyle.sleepSchedule === 'early_bird'
          ? 'Ngủ sớm'
          : lifestyle.sleepSchedule === 'night_owl'
          ? 'Thức khuya'
          : 'Giờ linh hoạt',
      icon: 'fa-solid fa-moon'
    });
  }
  if (lifestyle.cookingHabit) {
    items.push({
      key: 'cooking',
      label: COOKING_LABELS[lifestyle.cookingHabit] || lifestyle.cookingHabit,
      shortLabel:
        lifestyle.cookingHabit === 'share_cooking'
          ? 'Nấu chung'
          : lifestyle.cookingHabit === 'cook_separately'
          ? 'Nấu riêng'
          : 'Ăn ngoài',
      icon: 'fa-solid fa-utensils'
    });
  }
  if (lifestyle.smoking) {
    items.push({
      key: 'smoking',
      label: SMOKING_LABELS[lifestyle.smoking] || lifestyle.smoking,
      shortLabel: lifestyle.smoking === 'no' ? 'Không khói thuốc' : 'Hút ngoài trời',
      icon: 'fa-solid fa-ban-smoking'
    });
  }
  if (lifestyle.cleanliness) {
    items.push({
      key: 'cleanliness',
      label: CLEANLINESS_LABELS[lifestyle.cleanliness] || lifestyle.cleanliness,
      shortLabel: lifestyle.cleanliness === 'very_clean' ? 'Rất sạch sẽ' : 'Gọn gàng',
      icon: 'fa-solid fa-sparkles'
    });
  }
  if (lifestyle.pets) {
    items.push({
      key: 'pets',
      label: PETS_LABELS[lifestyle.pets] || lifestyle.pets,
      shortLabel:
        lifestyle.pets === 'no'
          ? 'Không thú cưng'
          : lifestyle.pets === 'has_pet'
          ? 'Có thú cưng'
          : 'Thân thiện pet',
      icon: 'fa-solid fa-paw'
    });
  }
  if (lifestyle.guestPolicy) {
    items.push({
      key: 'guest',
      label: GUEST_POLICY_LABELS[lifestyle.guestPolicy] || lifestyle.guestPolicy,
      shortLabel:
        lifestyle.guestPolicy === 'no_overnight'
          ? 'Không qua đêm'
          : lifestyle.guestPolicy === 'ask_first'
          ? 'Khách báo trước'
          : 'Đón bạn tự do',
      icon: 'fa-solid fa-door-open'
    });
  }
  if (lifestyle.noiseLevel) {
    items.push({
      key: 'noise',
      label: NOISE_LABELS[lifestyle.noiseLevel] || lifestyle.noiseLevel,
      shortLabel: lifestyle.noiseLevel === 'quiet' ? 'Ưa yên tĩnh' : 'Thoải mái',
      icon: 'fa-solid fa-volume-low'
    });
  }
  if (lifestyle.drinking) {
    items.push({
      key: 'drinking',
      label: DRINKING_LABELS[lifestyle.drinking] || lifestyle.drinking,
      shortLabel: lifestyle.drinking === 'no' ? 'Không rượu bia' : 'Giao lưu nhẹ',
      icon: 'fa-solid fa-mug-hot'
    });
  }
  return items;
};
