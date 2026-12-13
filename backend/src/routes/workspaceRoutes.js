const express = require('express');
const workspaceService = require('../services/workspaceService');
const projectService = require('../services/projectService');
const issueService = require('../services/issueService');
const pageService = require('../services/pageService');
const { requireAuth } = require('../middlewares/auth');
const v = require('../utils/validate');

const router = express.Router();
router.use(requireAuth);

const wid = (req) => v.id(req.params.wid, '워크스페이스');

router.get('/', async (req, res) => {
  res.json({ success: true, workspaces: await workspaceService.listMine(req.userId) });
});
router.post('/', async (req, res) => {
  res.status(201).json({ success: true, workspace: await workspaceService.create(req.userId, req.body ?? {}) });
});
router.get('/:wid', async (req, res) => {
  res.json({ success: true, workspace: await workspaceService.get(wid(req), req.userId) });
});
router.patch('/:wid', async (req, res) => {
  res.json({ success: true, workspace: await workspaceService.rename(wid(req), req.userId, req.body ?? {}) });
});
router.delete('/:wid', async (req, res) => {
  await workspaceService.remove(wid(req), req.userId);
  res.json({ success: true });
});
router.get('/:wid/home', async (req, res) => {
  res.json({ success: true, ...(await workspaceService.home(wid(req), req.userId)) });
});

// 멤버
router.get('/:wid/members', async (req, res) => {
  res.json({ success: true, members: await workspaceService.members(wid(req), req.userId) });
});
router.patch('/:wid/members/:uid', async (req, res) => {
  await workspaceService.changeRole(wid(req), req.userId, v.id(req.params.uid), req.body ?? {});
  res.json({ success: true, members: await workspaceService.members(wid(req), req.userId) });
});
router.delete('/:wid/members/:uid', async (req, res) => {
  await workspaceService.removeMember(wid(req), req.userId, v.id(req.params.uid));
  res.json({ success: true });
});

// 초대 링크
router.get('/:wid/invites', async (req, res) => {
  res.json({ success: true, invites: await workspaceService.listInvites(wid(req), req.userId) });
});
router.post('/:wid/invites', async (req, res) => {
  res.status(201).json({ success: true, invite: await workspaceService.createInvite(wid(req), req.userId, req.body ?? {}) });
});
router.delete('/:wid/invites/:id', async (req, res) => {
  await workspaceService.revokeInvite(wid(req), req.userId, v.id(req.params.id));
  res.json({ success: true });
});

// 프로젝트
router.get('/:wid/projects', async (req, res) => {
  res.json({ success: true, projects: await projectService.list(wid(req), req.userId) });
});
router.post('/:wid/projects', async (req, res) => {
  res.status(201).json({ success: true, project: await projectService.create(wid(req), req.userId, req.body ?? {}) });
});

// "MOA-12" 로 이슈 찾기
router.get('/:wid/issues/:ref', async (req, res) => {
  res.json({ success: true, issue: await issueService.findByKey(wid(req), req.userId, req.params.ref) });
});

// 문서
router.get('/:wid/pages', async (req, res) => {
  res.json({ success: true, pages: await pageService.tree(wid(req), req.userId) });
});
router.post('/:wid/pages', async (req, res) => {
  res.status(201).json({ success: true, page: await pageService.create(wid(req), req.userId, req.body ?? {}) });
});

module.exports = router;
