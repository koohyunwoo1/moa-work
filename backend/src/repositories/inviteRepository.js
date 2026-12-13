const pool = require('../config/db');

async function create({ workspaceId, tokenHash, role, createdBy, expiresAt }) {
  const { rows } = await pool.query(
    `INSERT INTO workspace_invites (workspace_id, token_hash, role, created_by, expires_at)
     VALUES ($1, $2, $3, $4, $5) RETURNING id, role, expires_at, use_count, created_at`,
    [workspaceId, tokenHash, role, createdBy, expiresAt]
  );
  return rows[0];
}

async function listActive(workspaceId) {
  const { rows } = await pool.query(
    `SELECT i.id, i.role, i.expires_at, i.use_count, i.created_at, u.name AS created_by_name
     FROM workspace_invites i LEFT JOIN users u ON u.id = i.created_by
     WHERE i.workspace_id = $1 AND i.revoked_at IS NULL AND i.expires_at > NOW()
     ORDER BY i.created_at DESC`,
    [workspaceId]
  );
  return rows;
}

async function findUsable(tokenHash) {
  const { rows } = await pool.query(
    `SELECT i.id, i.workspace_id, i.role, w.name AS workspace_name
     FROM workspace_invites i JOIN workspaces w ON w.id = i.workspace_id
     WHERE i.token_hash = $1 AND i.revoked_at IS NULL AND i.expires_at > NOW()`,
    [tokenHash]
  );
  return rows[0] || null;
}

async function markUsed(id) {
  await pool.query(`UPDATE workspace_invites SET use_count = use_count + 1 WHERE id = $1`, [id]);
}

async function revoke(workspaceId, id) {
  const { rowCount } = await pool.query(
    `UPDATE workspace_invites SET revoked_at = NOW() WHERE workspace_id = $1 AND id = $2 AND revoked_at IS NULL`,
    [workspaceId, id]
  );
  return rowCount > 0;
}

module.exports = { create, listActive, findUsable, markUsed, revoke };
