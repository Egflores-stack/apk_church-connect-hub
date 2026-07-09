const { pool } = require("./config/db");
const { defaultPermissions } = require("./permissions_defaults");

async function query(text, params = []) {
  return pool.query(text, params);
}

async function getPermissionsForRole(role) {
  const normalizedRole = String(role || "").trim().toLowerCase();
  const result = await query(
    "SELECT access_level, permissions FROM role_permissions WHERE LOWER(TRIM(role)) = $1",
    [normalizedRole]
  );
  if (result.rows.length > 0) {
    return {
      accessLevel: result.rows[0].access_level,
      permissions: result.rows[0].permissions,
    };
  }

  return (
    defaultPermissions[normalizedRole] || {
      accessLevel: "basico",
      permissions: ["dashboard.view"],
    }
  );
}

async function buildRolePermissions(roles = []) {
  const permissions = [];
  for (const role of roles) {
    const data = await getPermissionsForRole(role);
    permissions.push({
      role,
      ...data,
    });
  }
  return permissions;
}

async function updateRolePermissions(role, permissions) {
  await query(
    `UPDATE role_permissions
     SET permissions = $1,
         updated_at = NOW()
     WHERE role = $2`,
    [JSON.stringify(permissions), role]
  );
  return getPermissionsForRole(role);
}

module.exports = {
  defaultPermissions,
  getPermissionsForRole,
  buildRolePermissions,
  updateRolePermissions,
};
