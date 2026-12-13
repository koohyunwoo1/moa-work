// API 통합 테스트: 메모리 Postgres(PGlite)를 띄우고 실제 HTTP 로 확인
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

let server;
let base;
let pgServer;
let db;

before(async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { PGLiteSocketServer } = await import('@electric-sql/pglite-socket');
  db = await PGlite.create();
  const port = 54400 + Math.floor(Math.random() * 500);
  pgServer = new PGLiteSocketServer({ db, port, host: '127.0.0.1' });
  await pgServer.start();
  process.env.DATABASE_URL = `postgres://postgres:postgres@localhost:${port}/postgres`;
  process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
  process.env.APP_ORIGIN = 'https://moa.example';
  await require('../src/db/migrate').migrate();
  await require('../src/db/migrate').migrate(); // 두 번 돌려도 괜찮은지
  const app = require('../src/app');
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  server?.close();
  await require('../src/config/db').end();
  await pgServer?.stop();
  await db?.close();
});

// 사용자별 쿠키를 들고 다니는 작은 클라이언트
function client() {
  let cookie = '';
  return async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...(cookie && { cookie }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
  };
}

const alice = client();
const bob = client();
const carol = client();
const mallory = client();
const ctx = {};

test('회원가입·로그인·내 정보', async () => {
  assert.equal((await alice('POST', '/auth/signup', { name: '앨리스', email: 'Alice@Test.com', password: 'password123' })).status, 201);
  assert.equal((await alice('POST', '/auth/signup', { name: '또', email: 'alice@test.com', password: 'password123' })).status, 409);
  assert.equal((await bob('POST', '/auth/signup', { name: '밥', email: 'bob@test.com', password: 'short' })).status, 400);
  await bob('POST', '/auth/signup', { name: '밥', email: 'bob@test.com', password: 'password123' });
  await carol('POST', '/auth/signup', { name: '캐럴', email: 'carol@test.com', password: 'password123' });
  await mallory('POST', '/auth/signup', { name: '말로리', email: 'mallory@test.com', password: 'password123' });
  assert.equal((await client()('POST', '/auth/login', { email: 'alice@test.com', password: 'wrong-pass' })).status, 401);
  const me = await alice('GET', '/auth/me');
  assert.equal(me.data.user.email, 'alice@test.com');
  assert.equal(me.data.user.password_hash, undefined);
  assert.equal((await client()('GET', '/auth/me')).status, 401);
});

test('다른 사이트에서 보낸 쓰기 요청은 막힘', async () => {
  const res = await alice('POST', '/workspaces', { name: 'x' }, { origin: 'https://evil.example' });
  assert.equal(res.status, 403);
});

test('워크스페이스 + 초대 링크 + 권한', async () => {
  const ws = await alice('POST', '/workspaces', { name: '우리 팀' });
  assert.equal(ws.status, 201);
  ctx.wid = ws.data.workspace.id;
  assert.equal(ws.data.workspace.role, 'owner');

  // 멤버가 아니면 존재 자체를 모름
  assert.equal((await mallory('GET', `/workspaces/${ctx.wid}`)).status, 404);

  const memberInvite = await alice('POST', `/workspaces/${ctx.wid}/invites`, { role: 'member' });
  const viewerInvite = await alice('POST', `/workspaces/${ctx.wid}/invites`, { role: 'viewer' });
  assert.ok(memberInvite.data.invite.token.length > 20);
  assert.equal((await bob('POST', `/workspaces/${ctx.wid}/invites`, { role: 'member' })).status, 404); // 아직 멤버 아님

  const preview = await client()('GET', `/invites/${memberInvite.data.invite.token}`);
  assert.equal(preview.data.invite.workspaceName, '우리 팀');
  assert.equal((await bob('POST', `/invites/${memberInvite.data.invite.token}/accept`)).data.workspaceId, ctx.wid);
  assert.equal((await bob('POST', `/invites/${memberInvite.data.invite.token}/accept`)).data.alreadyMember, true);
  await carol('POST', `/invites/${viewerInvite.data.invite.token}/accept`);

  // 링크 끄면 더 못 씀
  await alice('DELETE', `/workspaces/${ctx.wid}/invites/${viewerInvite.data.invite.id}`);
  assert.equal((await mallory('POST', `/invites/${viewerInvite.data.invite.token}/accept`)).status, 404);
  assert.equal((await mallory('GET', `/invites/not-a-real-token`)).status, 404);

  const members = await bob('GET', `/workspaces/${ctx.wid}/members`);
  assert.deepEqual(members.data.members.map((m) => m.role), ['owner', 'member', 'viewer']);
  ctx.bobId = members.data.members[1].id;
  ctx.aliceId = members.data.members[0].id;
  ctx.carolId = members.data.members[2].id;

  // 멤버는 초대·권한 변경 불가, 마지막 소유자는 못 나감
  assert.equal((await bob('POST', `/workspaces/${ctx.wid}/invites`, {})).status, 403);
  assert.equal((await bob('PATCH', `/workspaces/${ctx.wid}/members/${ctx.carolId}`, { role: 'member' })).status, 403);
  assert.equal((await alice('DELETE', `/workspaces/${ctx.wid}/members/${ctx.aliceId}`)).status, 400);
  assert.equal((await alice('PATCH', `/workspaces/${ctx.wid}/members/${ctx.aliceId}`, { role: 'member' })).status, 400);
});

test('프로젝트 + 이슈 + 보드 이동 + 변경 기록', async () => {
  assert.equal((await carol('POST', `/workspaces/${ctx.wid}/projects`, { name: 'x', key: 'XX' })).status, 403); // 보기 전용
  assert.equal((await bob('POST', `/workspaces/${ctx.wid}/projects`, { name: '모아', key: '1AB' })).status, 400);
  const project = await bob('POST', `/workspaces/${ctx.wid}/projects`, { name: '모아 개발', key: 'moa' });
  assert.equal(project.data.project.key, 'MOA');
  ctx.pid = project.data.project.id;
  assert.equal((await bob('POST', `/workspaces/${ctx.wid}/projects`, { name: '또', key: 'MOA' })).status, 409);

  const make = (title, extra = {}) => bob('POST', `/projects/${ctx.pid}/issues`, { title, ...extra });
  const a = (await make('로그인 만들기', { assigneeId: ctx.aliceId, priority: 'high', dueDate: '2026-12-20', labels: ['백엔드', '백엔드', ' 인증 '] })).data.issue;
  const b = (await make('보드 만들기')).data.issue;
  const c = (await make('문서 만들기')).data.issue;
  assert.deepEqual([a.number, b.number, c.number], [1, 2, 3]);
  assert.deepEqual(a.labels, ['백엔드', '인증']);
  assert.equal(a.assignee_name, '앨리스');
  assert.equal((await make('남에게', { assigneeId: 999999 })).status, 400);
  assert.equal((await make('')).status, 400);
  assert.equal((await carol('POST', `/projects/${ctx.pid}/issues`, { title: 'x' })).status, 403);

  // 새 이슈는 칸 맨 위 → 순서 c, b, a
  let board = (await carol('GET', `/projects/${ctx.pid}/issues`)).data.issues;
  assert.deepEqual(board.map((i) => i.number), [3, 2, 1]);

  // a 를 진행 중으로, b 를 진행 중의 a 위로
  await bob('POST', `/issues/${a.id}/move`, { status: 'in_progress' });
  await bob('POST', `/issues/${b.id}/move`, { status: 'in_progress', afterId: a.id });
  board = (await bob('GET', `/projects/${ctx.pid}/issues`)).data.issues.filter((i) => i.status === 'in_progress');
  assert.deepEqual(board.map((i) => i.number), [2, 1]);
  // c 를 둘 사이로
  await bob('POST', `/issues/${c.id}/move`, { status: 'in_progress', beforeId: b.id, afterId: a.id });
  board = (await bob('GET', `/projects/${ctx.pid}/issues`)).data.issues.filter((i) => i.status === 'in_progress');
  assert.deepEqual(board.map((i) => i.number), [2, 3, 1]);

  // 필터
  assert.equal((await bob('GET', `/projects/${ctx.pid}/issues?label=인증`)).data.issues.length, 1);
  assert.equal((await bob('GET', `/projects/${ctx.pid}/issues?q=MOA-2`)).data.issues[0].number, 2);
  assert.equal((await bob('GET', `/projects/${ctx.pid}/issues?assignee=none`)).data.issues.length, 2);

  // 수정 + 기록 (같은 값은 기록 안 함)
  const updated = await bob('PATCH', `/issues/${a.id}`, { status: 'done', priority: 'high', title: '로그인 완성', description: '설명' });
  assert.equal(updated.data.issue.status, 'done');
  assert.ok(updated.data.issue.completed_at);
  const detail = (await carol('GET', `/issues/${a.id}`)).data.issue;
  assert.deepEqual(detail.events.map((e) => e.field), ['created', 'status', 'title', 'description', 'status']);
  assert.equal(detail.events[1].actor_name, '밥');

  // 키로 찾기
  assert.equal((await carol('GET', `/workspaces/${ctx.wid}/issues/moa-3`)).data.issue.title, '문서 만들기');
  assert.equal((await mallory('GET', `/issues/${a.id}`)).status, 404);

  // 내 이슈 (앨리스: a 는 완료돼서 빠짐)
  await bob('PATCH', `/issues/${b.id}`, { assigneeId: ctx.aliceId });
  const home = (await alice('GET', `/workspaces/${ctx.wid}/home`)).data;
  assert.deepEqual(home.myIssues.map((i) => i.number), [2]);
  assert.equal(home.projects[0].open_count, 2);
  ctx.issueA = a.id;
});

test('댓글: 보기 전용도 쓸 수 있고, 남의 댓글은 소유자만 지움', async () => {
  const comments = (await carol('POST', `/issues/${ctx.issueA}/comments`, { body: '좋아요!' })).data.comments;
  assert.equal(comments[0].author_name, '캐럴');
  assert.equal((await bob('DELETE', `/comments/${comments[0].id}`)).status, 403);
  assert.equal((await alice('DELETE', `/comments/${comments[0].id}`)).status, 200);
  assert.equal((await mallory('POST', `/issues/${ctx.issueA}/comments`, { body: 'x' })).status, 404);
});

test('문서: 트리, 동시 수정 막기, 고리 막기', async () => {
  const root = (await bob('POST', `/workspaces/${ctx.wid}/pages`, { title: '회의록', icon: '📝' })).data.page;
  const child = (await bob('POST', `/workspaces/${ctx.wid}/pages`, { title: '12월 2주차', parentId: root.id })).data.page;
  assert.equal((await carol('POST', `/workspaces/${ctx.wid}/pages`, { title: 'x' })).status, 403);

  const content = [{ type: 'paragraph', content: [{ type: 'text', text: '안녕' }] }];
  const saved = (await bob('PATCH', `/pages/${child.id}`, { version: child.version, content })).data.page;
  assert.equal(saved.version, child.version + 1);
  // 옛 버전으로 저장하면 충돌
  assert.equal((await alice('PATCH', `/pages/${child.id}`, { version: child.version, title: '덮어쓰기' })).status, 409);
  const loaded = (await carol('GET', `/pages/${child.id}`)).data.page;
  assert.deepEqual(loaded.content, content);
  assert.equal(loaded.updated_by_name, '밥');

  // 부모를 자식 아래로 옮기면 고리 → 막힘
  assert.equal((await bob('POST', `/pages/${root.id}/move`, { parentId: child.id, position: 1 })).status, 400);
  const tree = (await bob('POST', `/pages/${child.id}/move`, { parentId: null, position: 0 })).data.pages;
  assert.equal(tree.find((p) => p.id === child.id).parent_id, null);

  // 부모 지우면 자식도
  await bob('POST', `/pages/${child.id}/move`, { parentId: root.id, position: 0 });
  await bob('DELETE', `/pages/${root.id}`);
  assert.equal((await bob('GET', `/workspaces/${ctx.wid}/pages`)).data.pages.length, 0);
});

test('멤버 내보내기 → 담당 이슈는 담당자 없음으로, 워크스페이스 삭제는 소유자만', async () => {
  await alice('DELETE', `/workspaces/${ctx.wid}/members/${ctx.bobId}`);
  assert.equal((await bob('GET', `/workspaces/${ctx.wid}`)).status, 404);
  assert.equal((await carol('DELETE', `/workspaces/${ctx.wid}`)).status, 403);
  assert.equal((await alice('DELETE', `/workspaces/${ctx.wid}`)).status, 200);
  assert.equal((await alice('GET', '/workspaces')).data.workspaces.length, 0);
});
