// Express 앱 (서버 실행은 server.js, 테스트는 이 앱을 그대로 가져다 씀)
const express = require('express');
const cookieParser = require('cookie-parser');
const pool = require('./config/db');
const { sameOriginWrites } = require('./middlewares/security');
const errorHandler = require('./middlewares/errorHandler');

const app = express();
app.disable('x-powered-by');
// 배포 시 Nginx 뒤에서 실행: 실제 IP·https 여부를 Nginx 가 넘겨준 헤더로 판단
if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1);

app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
app.use('/api', sameOriginWrites);

app.get('/api/health', async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ success: true });
});

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/workspaces', require('./routes/workspaceRoutes'));
app.use('/api/projects', require('./routes/projectRoutes'));
app.use('/api/pages', require('./routes/pageRoutes'));
app.use('/api/invites', require('./routes/inviteRoutes'));
app.use('/api', require('./routes/issueRoutes'));

app.use('/api', (req, res) => res.status(404).json({ success: false, message: '없는 주소예요.' }));
app.use(errorHandler);

module.exports = app;
