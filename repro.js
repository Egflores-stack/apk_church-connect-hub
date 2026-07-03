const { getPermissionsForRole } = require('./backend/src/permissions');

function hasPermission(auth, permission) { return auth.permissions.includes(permission); }

const user = { role: 'supervisor' };
const auth = { user, permissions: getPermissionsForRole(user.role).permissions };

console.log('dashboard.view:', hasPermission(auth, 'dashboard.view'));
console.log('reports.view:', hasPermission(auth, 'reports.view'));
console.log('Permissions list:', auth.permissions);
