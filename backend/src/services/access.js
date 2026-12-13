// 권한 확인: 워크스페이스 멤버인지 + 필요한 역할 이상인지
// 멤버가 아니면 "없음(404)" 으로 답한다 → 다른 사람 워크스페이스가 있는지조차 알 수 없게
const workspaceRepository = require('../repositories/workspaceRepository');
const AppError = require('../utils/AppError');

const RANK = { viewer: 1, member: 2, owner: 3 };
const ROLE_NAME = { viewer: '보기 전용', member: '멤버', owner: '소유자' };

async function requireRole(workspaceId, userId, minRole = 'viewer') {
  const role = await workspaceRepository.getRole(workspaceId, userId);
  if (!role) throw new AppError(404, '워크스페이스를 찾을 수 없어요.');
  if (RANK[role] < RANK[minRole]) {
    throw new AppError(403, minRole === 'owner' ? '소유자만 할 수 있어요.' : `${ROLE_NAME[role]} 권한으로는 바꿀 수 없어요.`);
  }
  return role;
}

module.exports = { requireRole, RANK };
