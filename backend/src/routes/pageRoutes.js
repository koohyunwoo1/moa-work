const express = require('express');
const pageService = require('../services/pageService');
const { requireAuth } = require('../middlewares/auth');
const v = require('../utils/validate');

const router = express.Router();
router.use(requireAuth);
const id = (req) => v.id(req.params.id, '문서');

router.get('/:id', async (req, res) => {
  res.json({ success: true, page: await pageService.get(id(req), req.userId) });
});
router.patch('/:id', async (req, res) => {
  res.json({ success: true, page: await pageService.update(id(req), req.userId, req.body ?? {}) });
});
router.post('/:id/move', async (req, res) => {
  res.json({ success: true, pages: await pageService.move(id(req), req.userId, req.body ?? {}) });
});
router.delete('/:id', async (req, res) => {
  await pageService.remove(id(req), req.userId);
  res.json({ success: true });
});

module.exports = router;
