const pool = require('../config/db');

const COLUMNS = 'p.id, p.workspace_id, p.key, p.name, p.description, p.created_at';

async function create({ workspaceId, key, name, description }) {
  const { rows } = await pool.query(
    `INSERT INTO projects (workspace_id, key, name, description) VALUES ($1, $2, $3, $4)
     RETURNING id, workspace_id, key, name, description, created_at`,
    [workspaceId, key, name, description]
  );
  return rows[0];
}

// 칸별 이슈 수 포함
async function listByWorkspace(workspaceId) {
  const { rows } = await pool.query(
    `SELECT ${COLUMNS},
            COUNT(i.id)::int AS issue_count,
            COUNT(i.id) FILTER (WHERE i.status <> 'done')::int AS open_count
     FROM projects p LEFT JOIN issues i ON i.project_id = p.id
     WHERE p.workspace_id = $1
     GROUP BY p.id
     ORDER BY p.created_at`,
    [workspaceId]
  );
  return rows;
}

async function findById(id) {
  const { rows } = await pool.query(`SELECT ${COLUMNS} FROM projects p WHERE p.id = $1`, [id]);
  return rows[0] || null;
}

async function update(id, { name, description }) {
  const { rows } = await pool.query(
    `UPDATE projects SET name = COALESCE($2, name), description = COALESCE($3, description)
     WHERE id = $1 RETURNING id, workspace_id, key, name, description, created_at`,
    [id, name ?? null, description ?? null]
  );
  return rows[0];
}

async function remove(id) {
  await pool.query(`DELETE FROM projects WHERE id = $1`, [id]);
}

module.exports = { create, listByWorkspace, findById, update, remove };
