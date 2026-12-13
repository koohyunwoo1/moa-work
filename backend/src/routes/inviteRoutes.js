// 초대 링크: 미리보기는 로그인 없이, 수락은 로그인 필요
const express = require('express');
const workspaceService = require('../services/workspaceService');
const { requireAuth } = require('../middlewares/auth');
const { rateLimit } = require('../middlewares/security');

const router = express.Router();
const limit = rateLimit({ windowMs: 15 * 60 * 1000, max: 60, message: '시도가 너무 많아요. 잠시 후 다시 해 주세요.' });

router.get('/:token', limit, async (req, res) => {
  res.json({ success: true, invite: await workspaceService.previewInvite(req.params.token) });
});
router.post('/:token/accept', limit, requireAuth, async (req, res) => {
  res.json({ success: true, ...(await workspaceService.acceptInvite(req.params.token, req.userId)) });
});

module.exports = router;
