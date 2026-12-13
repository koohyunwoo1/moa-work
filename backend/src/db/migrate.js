// 스키마 적용: npm run db:migrate
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pool = require('../config/db');

async function migrate() {
  await pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
}

if (require.main === module) {
  migrate()
    .then(() => console.log('✔ 스키마 적용 완료'))
    .catch((err) => {
      console.error('✖ 스키마 적용 실패:', err.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}

module.exports = { migrate };
