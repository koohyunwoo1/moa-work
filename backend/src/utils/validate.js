const AppError = require('./AppError');

// 문자열 입력 정리: 앞뒤 공백 제거 + 길이 확인
function text(value, { field, max, min = 0, optional = false }) {
  if (value === undefined || value === null) {
    if (optional) return undefined;
    value = '';
  }
  if (typeof value !== 'string') throw new AppError(400, `${field} 형식이 올바르지 않아요.`);
  const trimmed = value.trim();
  if (trimmed.length < min) throw new AppError(400, min <= 1 ? `${field}을(를) 입력해 주세요.` : `${field}은(는) ${min}자 이상이어야 해요.`);
  if (trimmed.length > max) throw new AppError(400, `${field}은(는) ${max}자 이하여야 해요.`);
  return trimmed;
}

function oneOf(value, allowed, field) {
  if (!allowed.includes(value)) throw new AppError(400, `${field} 값이 올바르지 않아요.`);
  return value;
}

function id(value, field = 'ID') {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n <= 0) throw new AppError(400, `${field}가 올바르지 않아요.`);
  return n;
}

// YYYY-MM-DD 또는 null
function date(value, field) {
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
    throw new AppError(400, `${field} 날짜 형식이 올바르지 않아요.`);
  }
  return value;
}

function labels(value) {
  if (!Array.isArray(value)) throw new AppError(400, '라벨 형식이 올바르지 않아요.');
  const cleaned = [...new Set(value.map((l) => (typeof l === 'string' ? l.trim() : '')).filter(Boolean))];
  if (cleaned.length > 10) throw new AppError(400, '라벨은 10개까지 붙일 수 있어요.');
  if (cleaned.some((l) => l.length > 20)) throw new AppError(400, '라벨은 20자 이하여야 해요.');
  return cleaned;
}

module.exports = { text, oneOf, id, date, labels };
