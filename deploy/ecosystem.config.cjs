// PM2 실행 설정 — 서버에서: pm2 startOrReload deploy/ecosystem.config.cjs --env production
const path = require('path');

module.exports = {
  apps: [
    {
      name: 'moa-api',
      cwd: path.join(__dirname, '..', 'backend'),
      script: 'src/server.js',
      instances: 1,
      exec_mode: 'fork',
      // 서버 메모리가 1GB 라, 혹시 메모리를 많이 먹으면 모아만 재시작 (주목은 영향 없음)
      max_memory_restart: '200M',
      time: true,
      env_production: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1', // 바깥에서는 Nginx 로만
        PORT: 5200,
        TRUST_PROXY: 'true',
      },
    },
  ],
};
