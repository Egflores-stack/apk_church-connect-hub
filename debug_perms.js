const { getPermissionsForRole } = require('./backend/src/permissions');
const roles = ["admin", "supervisor", "digitador", "visualizador", "maestro"];
roles.forEach(r => {
  const p = getPermissionsForRole(r);
  console.log(`${r}: dashboard.view? ${p.permissions.includes("dashboard.view")}`);
  console.log(`${r}: reports.view? ${p.permissions.includes("reports.view")}`);
});
