const pool = require('../config/db');

const SELECT = `
  SELECT i.id, i.project_id, p.key AS project_key, p.workspace_id, i.number, i.title, i.description,
         i.status, i.priority, i.type, i.assignee_id, a.name AS assignee_name,
         i.reporter_id, r.name AS reporter_name,
         to_char(i.due_date, 'YYYY-MM-DD') AS due_date, i.labels, i.position,
         i.completed_at, i.created_at, i.updated_at
  FROM issues i
  JOIN projects p ON p.id = i.project_id
  LEFT JOIN users a ON a.id = i.assignee_id
  LEFT JOIN users r ON r.id = i.reporter_id`;

// 번호 발급 + 이슈 생성 + 생성 기록 (한 트랜잭션: 번호가 겹치지 않게 프로젝트 행을 잠금)
async function create(projectId, fields, actorId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [project] } = await client.query(
      `UPDATE projects SET next_number = next_number + 1 WHERE id = $1 RETURNING next_number - 1 AS number`,
      [projectId]
    );
    const { rows: [top] } = await client.query(
      `SELECT MIN(position) AS min FROM issues WHERE project_id = $1 AND status = $2`,
      [projectId, fields.status]
    );
    const position = top.min === null ? 1000 : top.min - 1000; // 새 이슈는 칸 맨 위
    const { rows: [issue] } = await client.query(
      `INSERT INTO issues (project_id, number, title, description, status, priority, type, assignee_id, reporter_id, due_date, labels, position, completed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING id`,
      [projectId, project.number, fields.title, fields.description, fields.status, fields.priority, fields.type,
        fields.assigneeId, actorId, fields.dueDate, fields.labels, position, fields.status === 'done' ? new Date() : null]
    );
    await client.query(`INSERT INTO issue_events (issue_id, actor_id, field) VALUES ($1, $2, 'created')`, [issue.id, actorId]);
    await client.query('COMMIT');
    return issue.id;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function findById(id) {
  const { rows } = await pool.query(`${SELECT} WHERE i.id = $1`, [id]);
  return rows[0] || null;
}

async function findByKey(workspaceId, key, number) {
  const { rows } = await pool.query(`${SELECT} WHERE p.workspace_id = $1 AND p.key = $2 AND i.number = $3`, [workspaceId, key, number]);
  return rows[0] || null;
}

// 보드용 목록 + 필터
async function list(projectId, { q, assigneeId, priority, type, label }) {
  const where = ['i.project_id = $1'];
  const params = [projectId];
  const add = (sql, value) => {
    params.push(value);
    where.push(sql.replace('?', `$${params.length}`));
  };
  if (q) {
    const asNumber = Number(q.replace(/^[A-Z0-9]+-/i, ''));
    if (Number.isSafeInteger(asNumber) && asNumber > 0) add('(i.title ILIKE ? OR i.number = ' + asNumber + ')', `%${q}%`);
    else add('i.title ILIKE ?', `%${q}%`);
  }
  if (assigneeId === 'none') where.push('i.assignee_id IS NULL');
  else if (assigneeId) add('i.assignee_id = ?', assigneeId);
  if (priority) add('i.priority = ?', priority);
  if (type) add('i.type = ?', type);
  if (label) add('? = ANY(i.labels)', label);
  const { rows } = await pool.query(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY i.status, i.position`, params);
  return rows;
}

// 워크스페이스 안에서 나에게 배정된, 끝나지 않은 이슈 (마감 임박 순)
async function listAssigned(workspaceId, userId) {
  const { rows } = await pool.query(
    `${SELECT} WHERE p.workspace_id = $1 AND i.assignee_id = $2 AND i.status <> 'done'
     ORDER BY i.due_date NULLS LAST, CASE i.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, i.updated_at DESC
     LIMIT 50`,
    [workspaceId, userId]
  );
  return rows;
}

// 바뀐 칸만 저장 + 변경 기록 (한 트랜잭션)
async function update(id, changes, events, actorId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const sets = [];
    const params = [id];
    for (const [column, value] of Object.entries(changes)) {
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    }
    sets.push('updated_at = NOW()');
    await client.query(`UPDATE issues SET ${sets.join(', ')} WHERE id = $1`, params);
    for (const e of events) {
      await client.query(
        `INSERT INTO issue_events (issue_id, actor_id, field, old_value, new_value) VALUES ($1, $2, $3, $4, $5)`,
        [id, actorId, e.field, e.oldValue, e.newValue]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function neighborPositions(projectId, status, beforeId, afterId) {
  const { rows } = await pool.query(
    `SELECT id, position FROM issues WHERE project_id = $1 AND status = $2 AND id = ANY($3::bigint[])`,
    [projectId, status, [beforeId, afterId].filter(Boolean)]
  );
  const byId = new Map(rows.map((r) => [Number(r.id), r.position]));
  return { before: byId.get(beforeId), after: byId.get(afterId) };
}

async function edgePosition(projectId, status, edge) {
  const { rows } = await pool.query(
    `SELECT ${edge === 'top' ? 'MIN' : 'MAX'}(position) AS p FROM issues WHERE project_id = $1 AND status = $2`,
    [projectId, status]
  );
  return rows[0].p;
}

// 칸 안의 순서를 1000 간격으로 다시 매김 (위치 값이 너무 촘촘해졌을 때)
async function renumber(projectId, status) {
  await pool.query(
    `UPDATE issues SET position = s.rn * 1000
     FROM (SELECT id, ROW_NUMBER() OVER (ORDER BY position) AS rn FROM issues WHERE project_id = $1 AND status = $2) s
     WHERE issues.id = s.id`,
    [projectId, status]
  );
}

async function remove(id) {
  await pool.query(`DELETE FROM issues WHERE id = $1`, [id]);
}

async function listEvents(issueId) {
  const { rows } = await pool.query(
    `SELECT e.id, e.field, e.old_value, e.new_value, e.created_at, u.name AS actor_name
     FROM issue_events e LEFT JOIN users u ON u.id = e.actor_id
     WHERE e.issue_id = $1 ORDER BY e.created_at, e.id`,
    [issueId]
  );
  return rows;
}

async function listComments(issueId) {
  const { rows } = await pool.query(
    `SELECT c.id, c.body, c.created_at, c.author_id, u.name AS author_name
     FROM issue_comments c LEFT JOIN users u ON u.id = c.author_id
     WHERE c.issue_id = $1 ORDER BY c.created_at, c.id`,
    [issueId]
  );
  return rows;
}

async function addComment(issueId, authorId, body) {
  const { rows } = await pool.query(
    `INSERT INTO issue_comments (issue_id, author_id, body) VALUES ($1, $2, $3) RETURNING id`,
    [issueId, authorId, body]
  );
  return rows[0].id;
}

async function findComment(id) {
  const { rows } = await pool.query(
    `SELECT c.id, c.issue_id, c.author_id, p.workspace_id
     FROM issue_comments c JOIN issues i ON i.id = c.issue_id JOIN projects p ON p.id = i.project_id
     WHERE c.id = $1`,
    [id]
  );
  return rows[0] || null;
}

async function removeComment(id) {
  await pool.query(`DELETE FROM issue_comments WHERE id = $1`, [id]);
}

module.exports = {
  create, findById, findByKey, list, listAssigned, update, neighborPositions, edgePosition, renumber, remove,
  listEvents, listComments, addComment, findComment, removeComment,
};
