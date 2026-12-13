const express = require('express');
const authService = require('../services/authService');
const { issueToken, clearToken, requireAuth } = require('../middlewares/auth');
const { rateLimit } = require('../middlewares/security');

const router = express.Router();
const limit = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, message: '시도가 너무 많아요. 잠시 후 다시 해 주세요.' });

router.post('/signup', limit, async (req, res) => {
  const user = await authService.signup(req.body ?? {});
  issueToken(res, user.id); // 가입하면 바로 로그인
  res.status(201).json({ success: true, user });
});

router.post('/login', limit, async (req, res) => {
  const user = await authService.login(req.body ?? {});
  issueToken(res, user.id);
  res.json({ success: true, user });
});

router.post('/logout', (req, res) => {
  clearToken(res);
  res.json({ success: true });
});

router.get('/me', requireAuth, async (req, res) => {
  res.json({ success: true, user: await authService.me(req.userId) });
});

router.patch('/me', requireAuth, async (req, res) => {
  res.json({ success: true, user: await authService.updateMe(req.userId, req.body ?? {}) });
});

module.exports = router;
