const { getPermissionsForRole } = require("./backend/src/permissions");

const roles = ["admin", "supervisor", "digitador", "visualizador", "maestro"];

roles.forEach(role => {
  const perms = getPermissionsForRole(role);
  console.log(`Role: ${role}`);
  console.log(`Permissions: ${JSON.stringify(perms.permissions)}`);
  console.log('---');
});
