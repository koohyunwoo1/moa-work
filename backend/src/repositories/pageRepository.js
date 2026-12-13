const pool = require('../config/db');

const META = 'id, workspace_id, parent_id, title, icon, position, version, updated_at';

async function create({ workspaceId, parentId, title, icon, userId }) {
  const { rows } = await pool.query(
    `INSERT INTO pages (workspace_id, parent_id, title, icon, position, created_by, updated_by)
     VALUES ($1, $2, $3, $4,
             COALESCE((SELECT MAX(position) FROM pages WHERE workspace_id = $1 AND parent_id IS NOT DISTINCT FROM $2), 0) + 1000,
             $5, $5)
     RETURNING ${META}`,
    [workspaceId, parentId, title, icon, userId]
  );
  return rows[0];
}

// 사이드바 트리용 (내용 제외)
async function listTree(workspaceId) {
  const { rows } = await pool.query(
    `SELECT ${META} FROM pages WHERE workspace_id = $1 ORDER BY parent_id NULLS FIRST, position`,
    [workspaceId]
  );
  return rows;
}

async function findById(id) {
  const { rows } = await pool.query(
    `SELECT p.id, p.workspace_id, p.parent_id, p.title, p.icon, p.content, p.position, p.version,
            p.created_at, p.updated_at, u.name AS updated_by_name
     FROM pages p LEFT JOIN users u ON u.id = p.updated_by
     WHERE p.id = $1`,
    [id]
  );
  return rows[0] || null;
}

// 버전이 같을 때만 저장 (다른 사람이 먼저 고쳤으면 null)
async function updateIfVersion(id, version, { title, icon, content }, userId) {
  const { rows } = await pool.query(
    `UPDATE pages SET
       title = COALESCE($3, title),
       icon = COALESCE($4, icon),
       content = COALESCE($5::jsonb, content),
       version = version + 1, updated_by = $6, updated_at = NOW()
     WHERE id = $1 AND version = $2
     RETURNING ${META}`,
    [id, version, title ?? null, icon ?? null, content === undefined ? null : JSON.stringify(content), userId]
  );
  return rows[0] || null;
}

async function move(id, parentId, position) {
  await pool.query(`UPDATE pages SET parent_id = $2, position = $3 WHERE id = $1`, [id, parentId, position]);
}

// 자기 자신이나 하위 페이지 아래로 옮기면 고리가 생김 → 확인용
async function isDescendant(ancestorId, candidateId) {
  const { rows } = await pool.query(
    `WITH RECURSIVE sub AS (
       SELECT id FROM pages WHERE id = $1
       UNION ALL SELECT p.id FROM pages p JOIN sub ON p.parent_id = sub.id
     ) SELECT 1 FROM sub WHERE id = $2`,
    [ancestorId, candidateId]
  );
  return rows.length > 0;
}

async function remove(id) {
  await pool.query(`DELETE FROM pages WHERE id = $1`, [id]);
}

// 최근에 고친 문서
async function listRecent(workspaceId, limit = 8) {
  const { rows } = await pool.query(
    `SELECT p.id, p.title, p.icon, p.updated_at, u.name AS updated_by_name
     FROM pages p LEFT JOIN users u ON u.id = p.updated_by
     WHERE p.workspace_id = $1 ORDER BY p.updated_at DESC LIMIT $2`,
    [workspaceId, limit]
  );
  return rows;
}

module.exports = { create, listTree, findById, updateIfVersion, move, isDescendant, remove, listRecent };
