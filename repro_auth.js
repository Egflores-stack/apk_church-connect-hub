const { getPermissionsForRole } = require('./backend/src/permissions');

const user = { role: 'supervisor', email: 'supervisora@iglesia.com' };
const auth = { user, permissions: getPermissionsForRole(user.role).permissions };

function hasPermission(auth, permission) {
  return auth.permissions.includes(permission);
}

const permissionNeeded = 'dashboard.view';
console.log(`User role: ${auth.user.role}`);
console.log(`Permission needed: ${permissionNeeded}`);
console.log(`Has permission? ${hasPermission(auth, permissionNeeded)}`);
console.log(`Permissions: ${JSON.stringify(auth.permissions)}`);
