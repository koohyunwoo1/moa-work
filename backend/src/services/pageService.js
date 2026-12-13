const pageRepository = require('../repositories/pageRepository');
const { requireRole } = require('./access');
const AppError = require('../utils/AppError');
const v = require('../utils/validate');

const MAX_CONTENT_BYTES = 1024 * 1024; // 문서 하나 최대 1MB (이미지는 3단계에서 따로 저장)

async function load(pageId, userId, minRole = 'viewer') {
  const page = await pageRepository.findById(pageId);
  if (!page) throw new AppError(404, '문서를 찾을 수 없어요.');
  const role = await requireRole(page.workspace_id, userId, minRole);
  return { page, role };
}

async function checkParent(workspaceId, parentId) {
  if (parentId === null || parentId === undefined) return null;
  const id = v.id(parentId, '상위 문서');
  const parent = await pageRepository.findById(id);
  if (!parent || Number(parent.workspace_id) !== workspaceId) throw new AppError(400, '상위 문서를 찾을 수 없어요.');
  return id;
}

async function create(workspaceId, userId, body) {
  await requireRole(workspaceId, userId, 'member');
  return pageRepository.create({
    workspaceId,
    parentId: await checkParent(workspaceId, body.parentId),
    title: v.text(body.title ?? '', { field: '제목', max: 200 }),
    icon: v.text(body.icon ?? '', { field: '아이콘', max: 16 }),
    userId,
  });
}

async function tree(workspaceId, userId) {
  await requireRole(workspaceId, userId);
  return pageRepository.listTree(workspaceId);
}

async function get(pageId, userId) {
  const { page, role } = await load(pageId, userId);
  return { ...page, role };
}

// 저장: 내가 열었던 버전(version)과 지금 버전이 같아야 함 → 아니면 409 (다른 사람이 먼저 고침)
async function update(pageId, userId, body) {
  await load(pageId, userId, 'member');
  const version = Number(body.version);
  if (!Number.isSafeInteger(version)) throw new AppError(400, '문서 버전이 필요해요.');
  const changes = {
    title: v.text(body.title, { field: '제목', max: 200, optional: true }),
    icon: v.text(body.icon, { field: '아이콘', max: 16, optional: true }),
    content: undefined,
  };
  if (body.content !== undefined) {
    if (!Array.isArray(body.content)) throw new AppError(400, '문서 내용 형식이 올바르지 않아요.');
    if (Buffer.byteLength(JSON.stringify(body.content)) > MAX_CONTENT_BYTES) throw new AppError(413, '문서가 너무 커요. 여러 문서로 나눠 주세요.');
    changes.content = body.content;
  }
  const saved = await pageRepository.updateIfVersion(pageId, version, changes, userId);
  if (!saved) throw new AppError(409, '다른 사람이 먼저 이 문서를 고쳤어요. 새로고침한 뒤 다시 고쳐 주세요.');
  return saved;
}

async function move(pageId, userId, body) {
  const { page } = await load(pageId, userId, 'member');
  const workspaceId = Number(page.workspace_id);
  const parentId = await checkParent(workspaceId, body.parentId);
  if (parentId !== null && (await pageRepository.isDescendant(pageId, parentId))) {
    throw new AppError(400, '자기 자신이나 하위 문서 안으로는 옮길 수 없어요.');
  }
  const position = Number(body.position);
  if (!Number.isFinite(position)) throw new AppError(400, '위치가 올바르지 않아요.');
  await pageRepository.move(pageId, parentId, position);
  return pageRepository.listTree(workspaceId);
}

async function remove(pageId, userId) {
  await load(pageId, userId, 'member');
  await pageRepository.remove(pageId); // 하위 문서도 같이 지워짐
}

module.exports = { create, tree, get, update, move, remove };
