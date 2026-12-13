const issueRepository = require('../repositories/issueRepository');
const workspaceRepository = require('../repositories/workspaceRepository');
const projectService = require('./projectService');
const { requireRole } = require('./access');
const AppError = require('../utils/AppError');
const v = require('../utils/validate');

const STATUSES = ['todo', 'in_progress', 'review', 'done'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const TYPES = ['task', 'bug', 'story'];

async function load(issueId, userId, minRole = 'viewer') {
  const issue = await issueRepository.findById(issueId);
  if (!issue) throw new AppError(404, '이슈를 찾을 수 없어요.');
  const role = await requireRole(issue.workspace_id, userId, minRole);
  return { issue, role };
}

// 담당자는 같은 워크스페이스 멤버만
async function checkAssignee(workspaceId, assigneeId) {
  if (assigneeId === null) return null;
  const id = v.id(assigneeId, '담당자');
  if (!(await workspaceRepository.getRole(workspaceId, id))) throw new AppError(400, '워크스페이스 멤버에게만 배정할 수 있어요.');
  return id;
}

async function create(projectId, userId, body) {
  const { project } = await projectService.load(projectId, userId, 'member');
  const id = await issueRepository.create(projectId, {
    title: v.text(body.title, { field: '제목', min: 1, max: 200 }),
    description: v.text(body.description ?? '', { field: '설명', max: 20000 }),
    status: v.oneOf(body.status ?? 'todo', STATUSES, '상태'),
    priority: v.oneOf(body.priority ?? 'medium', PRIORITIES, '우선순위'),
    type: v.oneOf(body.type ?? 'task', TYPES, '유형'),
    assigneeId: await checkAssignee(project.workspace_id, body.assigneeId ?? null),
    dueDate: v.date(body.dueDate ?? null, '마감일'),
    labels: v.labels(body.labels ?? []),
  }, userId);
  return issueRepository.findById(id);
}

async function list(projectId, userId, query) {
  await projectService.load(projectId, userId);
  return issueRepository.list(projectId, {
    q: typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '',
    assigneeId: query.assignee === 'none' ? 'none' : query.assignee ? v.id(query.assignee, '담당자') : null,
    priority: query.priority ? v.oneOf(query.priority, PRIORITIES, '우선순위') : null,
    type: query.type ? v.oneOf(query.type, TYPES, '유형') : null,
    label: typeof query.label === 'string' && query.label ? query.label.slice(0, 20) : null,
  });
}

async function detail(issueId, userId) {
  const { issue, role } = await load(issueId, userId);
  const [comments, events] = await Promise.all([issueRepository.listComments(issueId), issueRepository.listEvents(issueId)]);
  return { ...issue, role, comments, events };
}

// "MOA-12" 로 찾기 (문서 링크용)
async function findByKey(workspaceId, userId, ref) {
  await requireRole(workspaceId, userId);
  const match = /^([A-Z][A-Z0-9]{1,9})-(\d{1,9})$/i.exec(String(ref || ''));
  if (!match) throw new AppError(400, '이슈 키 형식이 올바르지 않아요. (예: MOA-12)');
  const issue = await issueRepository.findByKey(workspaceId, match[1].toUpperCase(), Number(match[2]));
  if (!issue) throw new AppError(404, '이슈를 찾을 수 없어요.');
  return issue;
}

// 바뀐 항목만 저장하고, 무엇이 바뀌었는지 기록
async function update(issueId, userId, body) {
  const { issue } = await load(issueId, userId, 'member');
  const next = {};
  if (body.title !== undefined) next.title = v.text(body.title, { field: '제목', min: 1, max: 200 });
  if (body.description !== undefined) next.description = v.text(body.description, { field: '설명', max: 20000 });
  if (body.priority !== undefined) next.priority = v.oneOf(body.priority, PRIORITIES, '우선순위');
  if (body.type !== undefined) next.type = v.oneOf(body.type, TYPES, '유형');
  if (body.status !== undefined) next.status = v.oneOf(body.status, STATUSES, '상태');
  if (body.assigneeId !== undefined) next.assignee_id = await checkAssignee(issue.workspace_id, body.assigneeId);
  if (body.dueDate !== undefined) next.due_date = v.date(body.dueDate, '마감일');
  if (body.labels !== undefined) next.labels = v.labels(body.labels);

  const current = { ...issue, assignee_id: issue.assignee_id === null ? null : Number(issue.assignee_id) };
  const changes = {};
  const events = [];
  for (const [column, value] of Object.entries(next)) {
    const before = current[column];
    const same = Array.isArray(value) ? JSON.stringify(value) === JSON.stringify(before) : value === before;
    if (same) continue;
    changes[column] = value;
    const show = (x) => (x === null || x === undefined ? null : Array.isArray(x) ? x.join(', ') : String(x));
    // 설명은 길어서 "바뀜" 만 기록
    events.push(column === 'description'
      ? { field: 'description', oldValue: null, newValue: null }
      : { field: column, oldValue: show(before), newValue: show(value) });
  }
  if (changes.status !== undefined) {
    changes.completed_at = changes.status === 'done' ? new Date() : null;
    // 다른 칸으로 가면 그 칸 맨 아래로
    const bottom = await issueRepository.edgePosition(issue.project_id, changes.status, 'bottom');
    changes.position = bottom === null ? 1000 : bottom + 1000;
  }
  if (events.length) await issueRepository.update(issueId, changes, events, userId);
  return issueRepository.findById(issueId);
}

// 보드에서 끌어다 놓기: 상태(칸) + 두 카드 사이 위치
async function move(issueId, userId, body) {
  const { issue } = await load(issueId, userId, 'member');
  const status = v.oneOf(body.status, STATUSES, '상태');
  const beforeId = body.beforeId ? v.id(body.beforeId) : null; // 위에 올 카드
  const afterId = body.afterId ? v.id(body.afterId) : null; // 아래에 올 카드

  let { before, after } = await issueRepository.neighborPositions(issue.project_id, status, beforeId, afterId);
  let position;
  if (before !== undefined && after !== undefined) position = (before + after) / 2;
  else if (before !== undefined) position = before + 1000;
  else if (after !== undefined) position = after - 1000;
  else {
    const bottom = await issueRepository.edgePosition(issue.project_id, status, 'bottom');
    position = bottom === null ? 1000 : bottom + 1000;
  }
  // 소수점이 너무 촘촘해지면 칸 전체를 다시 번호 매기고 한 번 더 계산
  if (before !== undefined && after !== undefined && Math.abs(after - before) < 1e-6) {
    await issueRepository.renumber(issue.project_id, status);
    ({ before, after } = await issueRepository.neighborPositions(issue.project_id, status, beforeId, afterId));
    position = (before + after) / 2;
  }

  const changes = { status, position };
  const events = [];
  if (status !== issue.status) {
    changes.completed_at = status === 'done' ? new Date() : null;
    events.push({ field: 'status', oldValue: issue.status, newValue: status });
  }
  await issueRepository.update(issueId, changes, events, userId);
  return issueRepository.findById(issueId);
}

async function remove(issueId, userId) {
  await load(issueId, userId, 'member');
  await issueRepository.remove(issueId);
}

async function addComment(issueId, userId, body) {
  await load(issueId, userId, 'viewer'); // 보기 전용도 댓글은 가능
  await issueRepository.addComment(issueId, userId, v.text(body.body, { field: '댓글', min: 1, max: 5000 }));
  return issueRepository.listComments(issueId);
}

async function removeComment(commentId, userId) {
  const comment = await issueRepository.findComment(commentId);
  if (!comment) throw new AppError(404, '댓글을 찾을 수 없어요.');
  const role = await requireRole(comment.workspace_id, userId);
  if (Number(comment.author_id) !== userId && role !== 'owner') throw new AppError(403, '내 댓글만 지울 수 있어요.');
  await issueRepository.removeComment(commentId);
}

module.exports = { create, list, detail, findByKey, update, move, remove, addComment, removeComment, STATUSES };
