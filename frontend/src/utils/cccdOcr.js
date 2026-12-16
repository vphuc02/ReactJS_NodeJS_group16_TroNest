import { createWorker } from 'tesseract.js';

const normalizeOcrLine = (value = '') =>
  String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toUpperCase()
    .replace(/[^A-Z0-9/:-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const cccdLabels = [
  'Họ và tên', 'Full name', 'Ngày sinh', 'Date of birth', 'DOB',
  'Giới tính', 'Sex', 'Gender', 'Quốc tịch', 'Nationality',
  'Quê quán', 'Place of origin', 'Nơi thường trú', 'Place of residence',
  'Ngày cấp', 'Date of issue', 'Có giá trị đến', 'Date of expiry', 'Expiry date'
];

const findOcrValue = (lines, labels) => {
  const normalizedLabels = labels.map(normalizeOcrLine);
  const index = lines.findIndex((line) => {
    const normalized = normalizeOcrLine(line);
    return normalizedLabels.some((label) => normalized.includes(label));
  });
  if (index < 0) return '';

  const line = lines[index].trim();
  const colonValue = line.includes(':') ? line.slice(line.indexOf(':') + 1).trim() : '';
  if (colonValue) return colonValue;

  const lowerLine = line.toLocaleLowerCase('vi');
  const labelEnd = Math.max(
    ...labels.map((label) => {
      const labelIndex = lowerLine.lastIndexOf(label.toLocaleLowerCase('vi'));
      return labelIndex < 0 ? -1 : labelIndex + label.length;
    })
  );
  const sameLineValue = labelEnd >= 0 ? line.slice(labelEnd).replace(/^[\s/:-]+/, '').trim() : '';
  if (sameLineValue) return sameLineValue;

  const nextLine = lines[index + 1]?.trim() || '';
  return nextLine && !cccdLabels.some((label) => normalizeOcrLine(nextLine).includes(normalizeOcrLine(label)))
    ? nextLine
    : '';
};

const firstOcrDate = (value = '') => {
  const match = String(value).match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b|\b(\d{2})(\d{2})(\d{4})\b/);
  if (!match) return '';
  if (match[1]) return `${match[1].padStart(2, '0')}/${match[2].padStart(2, '0')}/${match[3]}`;
  return `${match[4]}/${match[5]}/${match[6]}`;
};

export const extractCccdFields = (text) => {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/[|]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const allText = lines.join(' ');
  const labeled = (labels) => findOcrValue(lines, labels);
  const cccdMatch = allText.match(/\b\d[\d\s.-]{9,}\d\b/g)?.find((value) => value.replace(/\D/g, '').length === 12);

  return {
    cccdNumber: cccdMatch?.replace(/\D/g, '') || '',
    fullName: labeled(['Họ và tên', 'Full name']).replace(/^[\s:.-]+/, ''),
    dateOfBirth: firstOcrDate(labeled(['Ngày sinh', 'Date of birth', 'DOB'])),
    gender: labeled(['Giới tính', 'Sex', 'Gender']).replace(/^[\s:.-]+/, ''),
    nationality: labeled(['Quốc tịch', 'Nationality']).replace(/^[\s:.-]+/, ''),
    placeOfOrigin: labeled(['Quê quán', 'Place of origin']).replace(/^[\s:.-]+/, ''),
    placeOfResidence: labeled(['Nơi thường trú', 'Place of residence']).replace(/^[\s:.-]+/, ''),
    issueDate: firstOcrDate(labeled(['Ngày cấp', 'Date of issue'])),
    expiryDate: firstOcrDate(labeled(['Có giá trị đến', 'Date of expiry', 'Expiry date']))
  };
};

export const recognizeCccdImage = async (file, onProgress) => {
  const worker = await createWorker('vie+eng', 1, {
    logger: ({ status, progress }) => {
      if (status === 'recognizing text') onProgress?.(progress);
    }
  });

  try {
    const { data } = await worker.recognize(file);
    const fields = extractCccdFields(data.text);
    if (!fields.cccdNumber && !fields.fullName) {
      throw new Error('Chưa đọc được chữ trên ảnh CCCD. Hãy chọn ảnh rõ, đủ sáng, không nghiêng.');
    }
    return fields;
  } finally {
    await worker.terminate();
  }
};
