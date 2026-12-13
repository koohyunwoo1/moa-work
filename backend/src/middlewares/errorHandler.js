// 알려진 오류(AppError)는 그 메시지로, 나머지는 서버 로그에만 자세히
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed') return res.status(400).json({ success: false, message: '요청 형식이 올바르지 않아요.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ success: false, message: '내용이 너무 커요.' });
  const status = err.status && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(err);
  res.status(status).json({ success: false, message: status === 500 ? '서버에서 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' : err.message });
}

module.exports = errorHandler;
