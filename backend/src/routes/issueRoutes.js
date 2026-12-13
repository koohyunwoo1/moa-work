const express = require('express');
const issueService = require('../services/issueService');
const { requireAuth } = require('../middlewares/auth');
const v = require('../utils/validate');

const router = express.Router();
router.use(requireAuth);
const id = (req) => v.id(req.params.id, '이슈');

router.get('/issues/:id', async (req, res) => {
  res.json({ success: true, issue: await issueService.detail(id(req), req.userId) });
});
router.patch('/issues/:id', async (req, res) => {
  res.json({ success: true, issue: await issueService.update(id(req), req.userId, req.body ?? {}) });
});
router.post('/issues/:id/move', async (req, res) => {
  res.json({ success: true, issue: await issueService.move(id(req), req.userId, req.body ?? {}) });
});
router.delete('/issues/:id', async (req, res) => {
  await issueService.remove(id(req), req.userId);
  res.json({ success: true });
});
router.post('/issues/:id/comments', async (req, res) => {
  res.status(201).json({ success: true, comments: await issueService.addComment(id(req), req.userId, req.body ?? {}) });
});
router.delete('/comments/:id', async (req, res) => {
  await issueService.removeComment(v.id(req.params.id, '댓글'), req.userId);
  res.json({ success: true });
});

module.exports = router;
