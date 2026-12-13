// 로그인 쿠키(JWT). JS 에서 못 읽게 httpOnly
const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError');

const COOKIE_NAME = 'moa_token';
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
});

function issueToken(res, userId) {
  const token = jwt.sign({ sub: String(userId) }, process.env.JWT_SECRET, { expiresIn: '30d' });
  res.cookie(COOKIE_NAME, token, { ...cookieOptions(), maxAge: MAX_AGE_MS });
}

function clearToken(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions());
}

function requireAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) throw new AppError(401, '로그인이 필요해요.');
  try {
    req.userId = Number(jwt.verify(token, process.env.JWT_SECRET).sub);
    next();
  } catch {
    throw new AppError(401, '로그인이 만료됐어요. 다시 로그인해 주세요.');
  }
}

module.exports = { issueToken, clearToken, requireAuth };
