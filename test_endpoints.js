const { getPermissionsForRole } = require('./backend/src/permissions');

function hasPermission(auth, permission) {
    return auth.permissions.includes(permission);
}

const user = { role: 'supervisor' };
const auth = {
    user,
    permissions: getPermissionsForRole(user.role).permissions
};

const endpoints = [
    { name: 'GET /api/dashboard', permission: 'dashboard.view' },
    { name: 'GET /api/cumpleanos/proximos', permission: 'dashboard.view' },
    { name: 'GET /api/reportes/avanzados', permission: 'reports.view' },
    { name: 'GET /api/notificaciones/app', permission: 'dashboard.view' }
];

endpoints.forEach(ep => {
    console.log(`${ep.name} (needs ${ep.permission}): ${hasPermission(auth, ep.permission) ? 'ALLOWED' : 'DENIED'}`);
});
