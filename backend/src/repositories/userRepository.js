const pool = require('../config/db');

const PUBLIC = 'id, name, email, created_at';

async function create({ name, email, passwordHash }) {
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING ${PUBLIC}`,
    [name, email, passwordHash]
  );
  return rows[0];
}

async function findByEmailWithPassword(email) {
  const { rows } = await pool.query(`SELECT ${PUBLIC}, password_hash FROM users WHERE email = $1`, [email]);
  return rows[0] || null;
}

async function findById(id) {
  const { rows } = await pool.query(`SELECT ${PUBLIC} FROM users WHERE id = $1`, [id]);
  return rows[0] || null;
}

async function updateName(id, name) {
  const { rows } = await pool.query(`UPDATE users SET name = $2 WHERE id = $1 RETURNING ${PUBLIC}`, [id, name]);
  return rows[0] || null;
}

module.exports = { create, findByEmailWithPassword, findById, updateName };
