require('dotenv').config();

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET 환경변수(32자 이상)가 필요해요.');
}
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL 환경변수가 필요해요.');

const app = require('./app');

const PORT = Number(process.env.PORT) || 5200;
const HOST = process.env.HOST || '127.0.0.1';

app.listen(PORT, HOST, () => {
  console.log(`✔ 모아 API: http://${HOST}:${PORT}`);
});
