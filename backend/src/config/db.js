const { Pool, types } = require('pg');

// BIGINT(id) 를 문자열 대신 숫자로 (id 가 2^53 을 넘을 일은 없음)
types.setTypeParser(20, Number);

// Neon 은 SSL. localhost 는 테스트용 메모리 DB(PGlite) → SSL 없이
const url = process.env.DATABASE_URL || '';
const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(url);

const pool = new Pool({
  connectionString: url,
  ssl: isLocal ? false : { rejectUnauthorized: false },
  max: isLocal ? 1 : 5, // 테스트용 메모리 DB 는 연결을 하나만 받는다
});

module.exports = pool;
