const crypto = require('crypto');
const workspaceRepository = require('../repositories/workspaceRepository');
const inviteRepository = require('../repositories/inviteRepository');
const projectRepository = require('../repositories/projectRepository');
const pageRepository = require('../repositories/pageRepository');
const issueRepository = require('../repositories/issueRepository');
const { requireRole } = require('./access');
const AppError = require('../utils/AppError');
const v = require('../utils/validate');

const INVITE_DAYS = 7;
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

async function create(userId, body) {
  const name = v.text(body.name, { field: '워크스페이스 이름', min: 1, max: 60 });
  return workspaceRepository.createWithOwner(name, userId);
}

const listMine = (userId) => workspaceRepository.listForUser(userId);

async function get(workspaceId, userId) {
  const role = await requireRole(workspaceId, userId);
  return { ...(await workspaceRepository.findById(workspaceId)), role };
}

async function rename(workspaceId, userId, body) {
  await requireRole(workspaceId, userId, 'owner');
  return workspaceRepository.rename(workspaceId, v.text(body.name, { field: '워크스페이스 이름', min: 1, max: 60 }));
}

async function remove(workspaceId, userId) {
  await requireRole(workspaceId, userId, 'owner');
  await workspaceRepository.remove(workspaceId);
}

// 홈 화면: 내 이슈 + 최근 문서 + 프로젝트
async function home(workspaceId, userId) {
  await requireRole(workspaceId, userId);
  const [myIssues, recentPages, projects] = await Promise.all([
    issueRepository.listAssigned(workspaceId, userId),
    pageRepository.listRecent(workspaceId),
    projectRepository.listByWorkspace(workspaceId),
  ]);
  return { myIssues, recentPages, projects };
}

// ---------- 멤버 ----------
async function members(workspaceId, userId) {
  await requireRole(workspaceId, userId);
  return workspaceRepository.listMembers(workspaceId);
}

async function changeRole(workspaceId, userId, targetId, body) {
  await requireRole(workspaceId, userId, 'owner');
  const role = v.oneOf(body.role, ['owner', 'member', 'viewer'], '권한');
  const current = await workspaceRepository.getRole(workspaceId, targetId);
  if (!current) throw new AppError(404, '멤버를 찾을 수 없어요.');
  if (current === 'owner' && role !== 'owner' && (await workspaceRepository.countOwners(workspaceId)) <= 1) {
    throw new AppError(400, '소유자가 한 명은 있어야 해요. 다른 사람을 먼저 소유자로 만들어 주세요.');
  }
  await workspaceRepository.setRole(workspaceId, targetId, role);
}

// 소유자가 내보내기 / 본인이 나가기
async function removeMember(workspaceId, userId, targetId) {
  const myRole = await requireRole(workspaceId, userId);
  if (targetId !== userId && myRole !== 'owner') throw new AppError(403, '소유자만 멤버를 내보낼 수 있어요.');
  const targetRole = await workspaceRepository.getRole(workspaceId, targetId);
  if (!targetRole) throw new AppError(404, '멤버를 찾을 수 없어요.');
  if (targetRole === 'owner' && (await workspaceRepository.countOwners(workspaceId)) <= 1) {
    throw new AppError(400, '마지막 소유자는 나갈 수 없어요. 다른 사람을 소유자로 만들거나 워크스페이스를 삭제해 주세요.');
  }
  await workspaceRepository.removeMember(workspaceId, targetId);
}

// ---------- 초대 링크 ----------
async function createInvite(workspaceId, userId, body) {
  await requireRole(workspaceId, userId, 'owner');
  const role = v.oneOf(body.role ?? 'member', ['member', 'viewer'], '권한');
  const token = crypto.randomBytes(24).toString('base64url');
  const expiresAt = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000);
  const invite = await inviteRepository.create({ workspaceId, tokenHash: hashToken(token), role, createdBy: userId, expiresAt });
  return { ...invite, token }; // 원문 토큰은 만들 때 한 번만 보여 준다
}

async function listInvites(workspaceId, userId) {
  await requireRole(workspaceId, userId, 'owner');
  return inviteRepository.listActive(workspaceId);
}

async function revokeInvite(workspaceId, userId, inviteId) {
  await requireRole(workspaceId, userId, 'owner');
  if (!(await inviteRepository.revoke(workspaceId, inviteId))) throw new AppError(404, '초대 링크를 찾을 수 없어요.');
}

async function previewInvite(token) {
  const invite = typeof token === 'string' ? await inviteRepository.findUsable(hashToken(token)) : null;
  if (!invite) throw new AppError(404, '만료됐거나 없는 초대 링크예요.');
  return { workspaceId: invite.workspace_id, workspaceName: invite.workspace_name, role: invite.role };
}

async function acceptInvite(token, userId) {
  const invite = typeof token === 'string' ? await inviteRepository.findUsable(hashToken(token)) : null;
  if (!invite) throw new AppError(404, '만료됐거나 없는 초대 링크예요.');
  const joined = await workspaceRepository.addMember(invite.workspace_id, userId, invite.role);
  if (joined) await inviteRepository.markUsed(invite.id);
  return { workspaceId: invite.workspace_id, alreadyMember: !joined };
}

module.exports = {
  create, listMine, get, rename, remove, home,
  members, changeRole, removeMember,
  createInvite, listInvites, revokeInvite, previewInvite, acceptInvite,
};
