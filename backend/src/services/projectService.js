const projectRepository = require('../repositories/projectRepository');
const { requireRole } = require('./access');
const AppError = require('../utils/AppError');
const v = require('../utils/validate');

// 프로젝트를 찾고, 그 워크스페이스 권한까지 확인
async function load(projectId, userId, minRole = 'viewer') {
  const project = await projectRepository.findById(projectId);
  if (!project) throw new AppError(404, '프로젝트를 찾을 수 없어요.');
  const role = await requireRole(project.workspace_id, userId, minRole);
  return { project, role };
}

async function create(workspaceId, userId, body) {
  await requireRole(workspaceId, userId, 'member');
  const name = v.text(body.name, { field: '프로젝트 이름', min: 1, max: 80 });
  const key = v.text(body.key, { field: '프로젝트 키', min: 2, max: 10 }).toUpperCase();
  if (!/^[A-Z][A-Z0-9]{1,9}$/.test(key)) throw new AppError(400, '프로젝트 키는 영문 대문자로 시작하는 2~10자(영문·숫자)여야 해요.');
  const description = v.text(body.description ?? '', { field: '설명', max: 2000 });
  try {
    return await projectRepository.create({ workspaceId, key, name, description });
  } catch (err) {
    if (err.code === '23505') throw new AppError(409, `이미 ${key} 키를 쓰는 프로젝트가 있어요.`);
    throw err;
  }
}

async function list(workspaceId, userId) {
  await requireRole(workspaceId, userId);
  return projectRepository.listByWorkspace(workspaceId);
}

async function get(projectId, userId) {
  const { project, role } = await load(projectId, userId);
  return { ...project, role };
}

async function update(projectId, userId, body) {
  await load(projectId, userId, 'member');
  return projectRepository.update(projectId, {
    name: v.text(body.name, { field: '프로젝트 이름', min: 1, max: 80, optional: true }),
    description: v.text(body.description, { field: '설명', max: 2000, optional: true }),
  });
}

async function remove(projectId, userId) {
  await load(projectId, userId, 'owner');
  await projectRepository.remove(projectId);
}

module.exports = { load, create, list, get, update, remove };
