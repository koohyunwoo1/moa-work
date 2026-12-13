const bcrypt = require('bcryptjs');
const userRepository = require('../repositories/userRepository');
const AppError = require('../utils/AppError');
const v = require('../utils/validate');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// 가입되지 않은 이메일이어도 같은 시간이 걸리게 (가입 여부를 시간으로 알아내지 못하게)
const DUMMY_HASH = bcrypt.hashSync('moa-dummy-password', 10);

function checkPassword(password) {
  if (typeof password !== 'string' || password.length < 8) throw new AppError(400, '비밀번호는 8자 이상이어야 해요.');
  if (Buffer.byteLength(password, 'utf8') > 72) throw new AppError(400, '비밀번호가 너무 길어요.');
}

async function signup(body) {
  const name = v.text(body.name, { field: '이름', min: 1, max: 50 });
  const email = v.text(body.email, { field: '이메일', min: 1, max: 255 }).toLowerCase();
  if (!EMAIL.test(email)) throw new AppError(400, '올바른 이메일을 입력해 주세요.');
  checkPassword(body.password);
  try {
    return await userRepository.create({ name, email, passwordHash: await bcrypt.hash(body.password, 12) });
  } catch (err) {
    if (err.code === '23505') throw new AppError(409, '이미 가입된 이메일이에요.');
    throw err;
  }
}

async function login(body) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email || !password) throw new AppError(400, '이메일과 비밀번호를 입력해 주세요.');
  const user = await userRepository.findByEmailWithPassword(email);
  const ok = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH);
  if (!user || !user.password_hash || !ok) throw new AppError(401, '이메일 또는 비밀번호가 올바르지 않아요.');
  const { password_hash: _hash, ...safe } = user;
  return safe;
}

async function me(userId) {
  const user = await userRepository.findById(userId);
  if (!user) throw new AppError(401, '계정을 찾을 수 없어요. 다시 로그인해 주세요.');
  return user;
}

async function updateMe(userId, body) {
  const name = v.text(body.name, { field: '이름', min: 1, max: 50 });
  return userRepository.updateName(userId, name);
}

module.exports = { signup, login, me, updateMe };
