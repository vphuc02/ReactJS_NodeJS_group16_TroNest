const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

const getEncryptionKey = () => {
  const secret = process.env.KYC_ENCRYPTION_KEY || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('Missing KYC_ENCRYPTION_KEY or JWT_SECRET for sensitive data encryption');
  }
  return crypto.createHash('sha256').update(String(secret)).digest();
};

/**
 * Mã hóa chuỗi nhạy cảm (số CCCD, số tài khoản) bằng AES-256-GCM.
 */
const encryptSensitive = (plainText) => {
  if (!plainText) return '';
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
};

/**
 * Giải mã chuỗi đã mã hóa bằng AES-256-GCM.
 */
const decryptSensitive = (payload) => {
  if (!payload || typeof payload !== 'string') return '';
  const parts = payload.split(':');
  if (parts.length !== 3) return '';
  const [ivB64, tagB64, dataB64] = parts;
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    getEncryptionKey(),
    Buffer.from(ivB64, 'base64')
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final()
  ]);
  return decrypted.toString('utf8');
};

/**
 * Băm định danh một chiều (HMAC-SHA256) để kiểm tra trùng lặp / blacklist
 * mà không cần lưu plain-text hoặc giải mã hàng loạt.
 */
const hashIdentifier = (value) => {
  if (!value) return '';
  const normalized = String(value).trim().toLowerCase();
  return crypto.createHmac('sha256', getEncryptionKey()).update(normalized).digest('hex');
};

/**
 * Che số CCCD theo chuẩn hiển thị: 001203004589 -> 0012******89
 */
const maskIdNumber = (idNumber) => {
  const digits = String(idNumber || '').replace(/\s+/g, '');
  if (digits.length <= 4) return '****';
  if (digits.length <= 6) {
    return `${digits.slice(0, 2)}${'*'.repeat(digits.length - 4)}${digits.slice(-2)}`;
  }
  return `${digits.slice(0, 4)}${'*'.repeat(digits.length - 6)}${digits.slice(-2)}`;
};

/**
 * Che số tài khoản ngân hàng: giữ 4 số cuối
 */
const maskAccountNumber = (accountNumber) => {
  const clean = String(accountNumber || '').replace(/\s+/g, '');
  if (!clean) return '';
  if (clean.length <= 4) return '****';
  return `${'*'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
};

/**
 * Chuẩn hóa chuỗi tiếng Việt: bỏ dấu, viết thường, gom khoảng trắng.
 */
const normalizeVietnamese = (value) => {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const levenshteinDistance = (a, b) => {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
};

/**
 * Tính độ tương đồng tên tiếng Việt (0-100).
 * Hỗ trợ đảo thứ tự chữ lót hoặc sai khác nhẹ do OCR.
 */
const calculateNameSimilarity = (nameA, nameB) => {
  const normA = normalizeVietnamese(nameA);
  const normB = normalizeVietnamese(nameB);
  if (!normA || !normB) return 0;
  if (normA === normB) return 100;

  const maxLen = Math.max(normA.length, normB.length);
  const charScore = Math.round(((maxLen - levenshteinDistance(normA, normB)) / maxLen) * 100);

  const tokensA = new Set(normA.split(' ').filter(Boolean));
  const tokensB = new Set(normB.split(' ').filter(Boolean));
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection += 1;
  }
  const union = new Set([...tokensA, ...tokensB]).size;
  const tokenScore = union > 0 ? Math.round((intersection / union) * 100) : 0;

  return Math.max(charScore, tokenScore);
};

// Mã 63 tỉnh/thành phố hợp lệ theo chuẩn CCCD 12 số Việt Nam (Thông tư 07/2016/TT-BCA)
const VALID_PROVINCE_CODES = new Set([
  '001', '002', '004', '006', '008', '010', '011', '012', '014', '015', '017', '019',
  '020', '022', '024', '025', '026', '027', '030', '031', '033', '034', '035', '036',
  '037', '038', '040', '042', '044', '045', '046', '048', '049', '051', '052', '054',
  '056', '058', '060', '062', '064', '066', '067', '068', '070', '072', '074', '075',
  '077', '079', '080', '082', '083', '084', '086', '087', '089', '091', '092', '093',
  '094', '095', '096'
]);

/**
 * Kiểm tra định dạng CCCD 12 chữ số gắn chip của Việt Nam
 * và đối chiếu 2 chữ số năm sinh (vị trí 5-6) + mã thế kỷ (vị trí 4) với ngày sinh khai báo.
 */
const validateVietnameseIdNumber = (idNumber, dobDate) => {
  const digits = String(idNumber || '').replace(/\s+/g, '');
  if (!/^\d{12}$/.test(digits)) {
    return {
      valid: false,
      reason: 'Số CCCD phải gồm đúng 12 chữ số.'
    };
  }

  const provinceCode = digits.slice(0, 3);
  if (!VALID_PROVINCE_CODES.has(provinceCode)) {
    return {
      valid: false,
      reason: `Mã tỉnh/thành phố (${provinceCode}) trên số CCCD không hợp lệ.`
    };
  }

  const genderCenturyCode = Number(digits[3]);
  const birthYearSuffix = digits.slice(4, 6);

  if (dobDate instanceof Date && !Number.isNaN(dobDate.getTime())) {
    const fullYear = dobDate.getUTCFullYear();
    const expectedSuffix = String(fullYear).slice(-2);
    if (birthYearSuffix !== expectedSuffix) {
      return {
        valid: false,
        reason: `2 chữ số năm sinh trên CCCD (${birthYearSuffix}) không khớp với ngày sinh khai báo (${fullYear}).`
      };
    }

    const century = Math.floor(fullYear / 100);
    // Thế kỷ 20 (1900-1999): 0 (nam), 1 (nữ); Thế kỷ 21 (2000-2099): 2 (nam), 3 (nữ)
    const validCenturyMatch =
      (century === 19 && (genderCenturyCode === 0 || genderCenturyCode === 1)) ||
      (century === 20 && (genderCenturyCode === 2 || genderCenturyCode === 3));

    if (!validCenturyMatch) {
      return {
        valid: false,
        reason: 'Mã thế kỷ/giới tính trên số CCCD không khớp với năm sinh khai báo.'
      };
    }
  }

  return {
    valid: true,
    provinceCode,
    genderCenturyCode,
    birthYearSuffix
  };
};

module.exports = {
  encryptSensitive,
  decryptSensitive,
  hashIdentifier,
  maskIdNumber,
  maskAccountNumber,
  normalizeVietnamese,
  calculateNameSimilarity,
  validateVietnameseIdNumber
};
