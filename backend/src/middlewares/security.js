const AppError = require('../utils/AppError');

// 다른 사이트에서 몰래 보내는 쓰기 요청 막기: Origin 이 있으면 우리 주소여야 함
function sameOriginWrites(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const allowed = process.env.APP_ORIGIN;
  const origin = req.get('origin');
  if (allowed && origin && origin !== allowed) throw new AppError(403, '허용되지 않은 요청이에요.');
  next();
}

// 아주 단순한 요청 횟수 제한 (서버 한 대라 메모리로 충분)
function rateLimit({ windowMs, max, message }) {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref();
  return (req, res, next) => {
    const key = req.ip;
    const count = (hits.get(key) || 0) + 1;
    hits.set(key, count);
    if (count > max) throw new AppError(429, message);
    next();
  };
}

module.exports = { sameOriginWrites, rateLimit };
