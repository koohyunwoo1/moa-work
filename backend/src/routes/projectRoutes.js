const express = require('express');
const projectService = require('../services/projectService');
const issueService = require('../services/issueService');
const { requireAuth } = require('../middlewares/auth');
const v = require('../utils/validate');

const router = express.Router();
router.use(requireAuth);
const pid = (req) => v.id(req.params.pid, '프로젝트');

router.get('/:pid', async (req, res) => {
  res.json({ success: true, project: await projectService.get(pid(req), req.userId) });
});
router.patch('/:pid', async (req, res) => {
  res.json({ success: true, project: await projectService.update(pid(req), req.userId, req.body ?? {}) });
});
router.delete('/:pid', async (req, res) => {
  await projectService.remove(pid(req), req.userId);
  res.json({ success: true });
});
router.get('/:pid/issues', async (req, res) => {
  res.json({ success: true, issues: await issueService.list(pid(req), req.userId, req.query) });
});
router.post('/:pid/issues', async (req, res) => {
  res.status(201).json({ success: true, issue: await issueService.create(pid(req), req.userId, req.body ?? {}) });
});

module.exports = router;
