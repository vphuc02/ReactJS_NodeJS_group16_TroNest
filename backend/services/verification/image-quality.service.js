const sharp = require('sharp');

/**
 * Tính độ sắc nét ảnh bằng phương sai toán tử Laplacian trên ảnh xám.
 * Giá trị càng cao -> cạnh càng sắc nét; ảnh mờ / nhòe / đơn sắc sẽ có variance thấp.
 */
const computeLaplacianVariance = async (buffer) => {
  const targetWidth = 320;
  const { data, info } = await sharp(buffer)
    .rotate()
    .greyscale()
    .resize({ width: targetWidth, withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height } = info;
  if (width < 3 || height < 3) return 0;

  let sum = 0;
  let sumSq = 0;
  let count = 0;

  for (let y = 1; y < height - 1; y += 1) {
    const rowOffset = y * width;
    const prevRowOffset = (y - 1) * width;
    const nextRowOffset = (y + 1) * width;
    for (let x = 1; x < width - 1; x += 1) {
      const center = data[rowOffset + x];
      const lap =
        data[prevRowOffset + x] +
        data[nextRowOffset + x] +
        data[rowOffset + x - 1] +
        data[rowOffset + x + 1] -
        4 * center;
      sum += lap;
      sumSq += lap * lap;
      count += 1;
    }
  }

  if (count === 0) return 0;
  const mean = sum / count;
  const variance = Math.max(0, sumSq / count - mean * mean);
  return Math.round(variance * 100) / 100;
};

/**
 * Phân tích chất lượng ảnh: định dạng, kích thước, độ sắc nét.
 */
const analyzeImageBuffer = async (buffer) => {
  const image = sharp(buffer, { limitInputPixels: 25000000, failOn: 'warning' });
  const metadata = await image.metadata();
  if (!['jpeg', 'png', 'webp', 'gif'].includes(metadata.format)) {
    throw new Error('Unsupported image format');
  }

  const normalizedBuffer = await image.rotate().webp({ quality: 88 }).toBuffer();
  const normalizedMeta = await sharp(normalizedBuffer).metadata();
  const sharpness = await computeLaplacianVariance(normalizedBuffer);

  return {
    buffer: normalizedBuffer,
    width: normalizedMeta.width || metadata.width || 0,
    height: normalizedMeta.height || metadata.height || 0,
    size: normalizedBuffer.length,
    sharpness
  };
};

/**
 * Tính perceptual dHash (64-bit -> 16 ký tự hex) để phát hiện ảnh trùng hoặc gần trùng.
 */
const computeDHash = async (buffer) => {
  const { data } = await sharp(buffer)
    .rotate()
    .greyscale()
    .resize(9, 8, { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  let bits = '';
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const left = data[y * 9 + x];
      const right = data[y * 9 + x + 1];
      bits += left > right ? '1' : '0';
    }
  }

  let hex = '';
  for (let i = 0; i < 64; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }
  return hex;
};

/**
 * Tính khoảng cách Hamming giữa 2 chuỗi hex 64-bit.
 */
const computeHammingDistance = (hashA, hashB) => {
  if (!hashA || !hashB || hashA.length !== hashB.length) return 64;
  let distance = 0;
  for (let i = 0; i < hashA.length; i += 1) {
    let xor = parseInt(hashA[i], 16) ^ parseInt(hashB[i], 16);
    while (xor > 0) {
      distance += xor & 1;
      xor >>= 1;
    }
  }
  return distance;
};

module.exports = {
  computeLaplacianVariance,
  analyzeImageBuffer,
  computeDHash,
  computeHammingDistance
};
