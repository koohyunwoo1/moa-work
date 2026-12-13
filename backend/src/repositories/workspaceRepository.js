const pool = require('../config/db');

// 워크스페이스 + 만든 사람을 owner 로 (한 트랜잭션)
async function createWithOwner(name, userId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO workspaces (name, created_by) VALUES ($1, $2) RETURNING id, name, created_at`,
      [name, userId]
    );
    await client.query(`INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, 'owner')`, [rows[0].id, userId]);
    await client.query('COMMIT');
    return { ...rows[0], role: 'owner' };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function listForUser(userId) {
  const { rows } = await pool.query(
    `SELECT w.id, w.name, w.created_at, m.role,
            (SELECT COUNT(*)::int FROM workspace_members x WHERE x.workspace_id = w.id) AS member_count
     FROM workspace_members m JOIN workspaces w ON w.id = m.workspace_id
     WHERE m.user_id = $1
     ORDER BY m.joined_at`,
    [userId]
  );
  return rows;
}

async function findById(id) {
  const { rows } = await pool.query(`SELECT id, name, created_at FROM workspaces WHERE id = $1`, [id]);
  return rows[0] || null;
}

async function rename(id, name) {
  const { rows } = await pool.query(`UPDATE workspaces SET name = $2 WHERE id = $1 RETURNING id, name, created_at`, [id, name]);
  return rows[0];
}

async function remove(id) {
  await pool.query(`DELETE FROM workspaces WHERE id = $1`, [id]);
}

async function getRole(workspaceId, userId) {
  const { rows } = await pool.query(
    `SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2`,
    [workspaceId, userId]
  );
  return rows[0]?.role || null;
}

async function listMembers(workspaceId) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, m.role, m.joined_at
     FROM workspace_members m JOIN users u ON u.id = m.user_id
     WHERE m.workspace_id = $1
     ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'member' THEN 1 ELSE 2 END, m.joined_at`,
    [workspaceId]
  );
  return rows;
}

async function countOwners(workspaceId) {
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS n FROM workspace_members WHERE workspace_id = $1 AND role = 'owner'`,
    [workspaceId]
  );
  return rows[0].n;
}

async function setRole(workspaceId, userId, role) {
  await pool.query(`UPDATE workspace_members SET role = $3 WHERE workspace_id = $1 AND user_id = $2`, [workspaceId, userId, role]);
}

async function removeMember(workspaceId, userId) {
  await pool.query(`DELETE FROM workspace_members WHERE workspace_id = $1 AND user_id = $2`, [workspaceId, userId]);
  // 나간 사람에게 배정된 이슈는 담당자 없음으로
  await pool.query(
    `UPDATE issues SET assignee_id = NULL
     WHERE assignee_id = $2 AND project_id IN (SELECT id FROM projects WHERE workspace_id = $1)`,
    [workspaceId, userId]
  );
}

// 이미 멤버면 아무것도 안 함
async function addMember(workspaceId, userId, role) {
  const { rowCount } = await pool.query(
    `INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
    [workspaceId, userId, role]
  );
  return rowCount > 0;
}

module.exports = { createWithOwner, listForUser, findById, rename, remove, getRole, listMembers, countOwners, setRole, removeMember, addMember };
