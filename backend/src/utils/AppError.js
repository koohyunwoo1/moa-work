// 사용자에게 보여 줄 수 있는 오류 (status + 메시지)
class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

module.exports = AppError;
