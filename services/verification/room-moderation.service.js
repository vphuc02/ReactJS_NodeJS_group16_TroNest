const path = require('path');
const fs = require('fs/promises');
const Room = require('../../models/room.model');
const {
  ROOM_DEFAULTS,
  ROOM_STATUS,
  MODERATION_DECISIONS
} = require('../../configs/system.config');
const { normalizeVietnamese } = require('../../helpers/crypto.helper');
const { computeDHash, computeHammingDistance } = require('./image-quality.service');
const { getLandlordRoomQuota } = require('./landlord-scoring.service');

const SCAM_KEYWORDS = [
  'chuyen coc truoc',
  'coc giu cho truoc',
  'chuyen khoan truoc khi xem',
  'ck truoc khi xem',
  'dat coc online truoc',
  'bit.ly/',
  'tinyurl.com/',
  'shorturl.at/'
];

const PUBLIC_DIR = path.join(__dirname, '../../public');

/**
 * Tính perceptual dHash cho các ảnh phòng lưu cục bộ để phát hiện ảnh trùng lặp.
 */
const computeRoomLocalImageHashes = async (images = []) => {
  const hashes = [];
  for (const imgPath of images.slice(0, 6)) {
    if (typeof imgPath !== 'string' || !imgPath.startsWith('/uploads/rooms/')) continue;
    const resolved = path.resolve(PUBLIC_DIR, imgPath.replace(/^\/+/, ''));
    if (!resolved.startsWith(path.resolve(PUBLIC_DIR) + path.sep)) continue;
    try {
      const buf = await fs.readFile(resolved);
      const hash = await computeDHash(buf);
      if (hash) hashes.push(hash);
    } catch {
      // Bỏ qua nếu ảnh không đọc được trên đĩa
    }
  }
  return hashes;
};

/**
 * Tính trung vị của mảng số.
 */
const median = (values) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
};

/**
 * Đánh giá kiểm duyệt tự động cho bài đăng phòng trọ.
 * - Phát hiện ảnh mặc định, ảnh trùng lặp (pHash/dHash), giá bất thường so với trung vị khu vực, nội dung lừa cọc.
 * - Chỉ tự duyệt (AUTO_APPROVED) khi chủ trọ đạt L2/L3 (không hậu kiểm) VÀ bài đăng hoàn toàn sạch (riskScore < 20, không cờ đỏ).
 */
const evaluateRoomModeration = async ({ room, landlord, verification }) => {
  const checks = [];
  const flags = [];
  let riskScore = 0;

  // 1. Kiểm tra ảnh thực tế (không chỉ dùng ảnh placeholder mặc định)
  const roomImages = Array.isArray(room.images) ? room.images : [];
  const realImages = roomImages.filter((img) => img && img !== ROOM_DEFAULTS.thumbnail);
  if (realImages.length === 0) {
    riskScore += 20;
    flags.push('NO_REAL_IMAGES');
    checks.push({
      code: 'NO_REAL_IMAGES',
      passed: false,
      severity: 'medium',
      message: 'Bài đăng chưa có hình ảnh thực tế (đang dùng ảnh mặc định).'
    });
  } else {
    checks.push({
      code: 'HAS_REAL_IMAGES',
      passed: true,
      severity: 'info',
      message: `Bài đăng có ${realImages.length} ảnh phòng thực tế.`
    });
  }

  // 2. Tính dHash & kiểm tra ảnh trùng lặp với phòng của chủ trọ khác
  const imageHashes = await computeRoomLocalImageHashes(realImages);
  if (imageHashes.length > 0) {
    const otherRoomsWithHashes = await Room.find({
      _id: { $ne: room._id },
      landlordId: { $ne: room.landlordId },
      imageHashes: { $exists: true, $ne: [] }
    })
      .select('title imageHashes')
      .limit(200)
      .lean();

    let duplicateMatchedTitle = '';
    for (const other of otherRoomsWithHashes) {
      for (const h1 of imageHashes) {
        for (const h2 of other.imageHashes || []) {
          if (computeHammingDistance(h1, h2) <= 6) {
            duplicateMatchedTitle = other.title;
            break;
          }
        }
        if (duplicateMatchedTitle) break;
      }
      if (duplicateMatchedTitle) break;
    }

    if (duplicateMatchedTitle) {
      riskScore += 35;
      flags.push('DUPLICATE_IMAGE');
      checks.push({
        code: 'DUPLICATE_IMAGE',
        passed: false,
        severity: 'high',
        message: `Phát hiện ảnh trùng lặp với bài đăng của chủ trọ khác ("${duplicateMatchedTitle}").`
      });
    } else {
      checks.push({
        code: 'UNIQUE_IMAGES',
        passed: true,
        severity: 'info',
        message: 'Không phát hiện ảnh trùng lặp với chủ trọ khác trong hệ thống.'
      });
    }
  }

  // 3. Kiểm tra giá bất thường so với trung vị cùng quận/huyện
  let priceDeviationPct = null;
  if (room.district && Number(room.price) > 0) {
    const peerRooms = await Room.find({
      _id: { $ne: room._id },
      status: ROOM_STATUS.APPROVED,
      district: room.district,
      price: { $gt: 0 }
    })
      .select('price')
      .limit(100)
      .lean();

    if (peerRooms.length >= 3) {
      const medPrice = median(peerRooms.map((r) => Number(r.price)));
      if (medPrice && medPrice > 0) {
        priceDeviationPct = Math.round(((Number(room.price) - medPrice) / medPrice) * 100);
        if (priceDeviationPct <= -40) {
          riskScore += 35;
          flags.push('PRICE_SUSPICIOUSLY_LOW');
          checks.push({
            code: 'PRICE_SUSPICIOUSLY_LOW',
            passed: false,
            severity: 'high',
            message: `Giá thuê thấp bất thường (${priceDeviationPct}% so với trung vị ${Math.round(medPrice).toLocaleString('vi-VN')}đ tại ${room.district}) — dấu hiệu tin ảo/lừa cọc.`
          });
        } else if (priceDeviationPct >= 80) {
          riskScore += 15;
          flags.push('PRICE_UNUSUALLY_HIGH');
          checks.push({
            code: 'PRICE_UNUSUALLY_HIGH',
            passed: false,
            severity: 'low',
            message: `Giá thuê cao bất thường (+${priceDeviationPct}% so với trung vị khu vực ${room.district}).`
          });
        } else {
          checks.push({
            code: 'PRICE_NORMAL',
            passed: true,
            severity: 'info',
            message: `Giá thuê phù hợp với mặt bằng khu vực ${room.district} (lệch ${priceDeviationPct >= 0 ? '+' : ''}${priceDeviationPct}%).`
          });
        }
      }
    }
  }

  // 4. Kiểm tra nội dung nghi vấn lừa đảo / chuyển cọc trước
  const combinedNorm = normalizeVietnamese(`${room.title || ''} ${room.description || ''}`);
  const matchedScamKeywords = SCAM_KEYWORDS.filter((kw) => combinedNorm.includes(kw));
  if (matchedScamKeywords.length > 0) {
    riskScore += 45;
    flags.push('SCAM_CONTENT_KEYWORD');
    checks.push({
      code: 'SCAM_CONTENT_KEYWORD',
      passed: false,
      severity: 'high',
      message: `Nội dung chứa cụm từ rủi ro lừa cọc hoặc liên kết đáng ngờ (${matchedScamKeywords.join(', ')}).`
    });
  } else {
    checks.push({
      code: 'CONTENT_CLEAN',
      passed: true,
      severity: 'info',
      message: 'Nội dung tiêu đề và mô tả không chứa từ khóa cảnh báo lừa đảo.'
    });
  }

  // 5. Kiểm tra độ đầy đủ mô tả & địa chỉ
  const descLen = String(room.description || '').trim().length;
  if (descLen < 30) {
    riskScore += 15;
    flags.push('SHORT_DESCRIPTION');
    checks.push({
      code: 'SHORT_DESCRIPTION',
      passed: false,
      severity: 'low',
      message: 'Mô tả chi tiết phòng quá ngắn (< 30 ký tự).'
    });
  }

  if (!room.address || String(room.address).trim().length < 6 || !room.district) {
    riskScore += 15;
    flags.push('INCOMPLETE_ADDRESS');
    checks.push({
      code: 'INCOMPLETE_ADDRESS',
      passed: false,
      severity: 'medium',
      message: 'Địa chỉ phòng chưa đầy đủ (thiếu quận/huyện hoặc số nhà/đường).'
    });
  }

  // 6. Đánh giá tổng hợp & quyết định
  const finalScore = Math.max(0, Math.min(100, riskScore));
  const quota = getLandlordRoomQuota(landlord, verification);
  const hasHighOrMediumFlag = checks.some((c) => !c.passed && (c.severity === 'high' || c.severity === 'medium'));

  let autoDecision = MODERATION_DECISIONS.MANUAL_REVIEW;
  if (finalScore > 60) {
    autoDecision = MODERATION_DECISIONS.HIGH_RISK;
  } else if (quota.canAutoApproveRooms && finalScore < 20 && !hasHighOrMediumFlag) {
    autoDecision = MODERATION_DECISIONS.AUTO_APPROVED;
  }

  return {
    imageHashes,
    moderation: {
      riskScore: finalScore,
      flags,
      checks,
      autoDecision,
      priceDeviationPct,
      checkedAt: new Date()
    }
  };
};

module.exports = {
  evaluateRoomModeration,
  computeRoomLocalImageHashes
};
