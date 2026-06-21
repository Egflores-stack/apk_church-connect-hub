const defaultPermissions = {
  admin: {
    accessLevel: "total",
    permissions: [
      "dashboard.view",
      "attendance.manage",
      "maestros.manage",
      "ninos.manage",
      "reports.view",
      "reports.export",
      "settings.manage",
      "users.manage",
      "chats.view",
      "chats.send_message",
      "chats.manage_participants",
    ],
  },
  supervisor: {
    accessLevel: "supervision",
    permissions: [
      "dashboard.view",
      "attendance.manage",
      "maestros.manage",
      "ninos.manage",
      "reports.view",
      "settings.manage",
      "chats.view",
      "chats.send_message",
      "chats.manage_participants",
    ],
const defaultPermissions = {
  admin: {
    accessLevel: "total",
    permissions: [
      "dashboard.view",
      "attendance.manage",
      "maestros.manage",
      "ninos.manage",
      "reports.view",
      "reports.export",
      "settings.manage",
      "users.manage",
      "chats.view",
      "chats.send_message",
      "chats.manage_participants",
    ],
  },
  supervisor: {
    accessLevel: "supervision",
    permissions: [
      "dashboard.view",
      "attendance.manage",
      "maestros.manage",
      "ninos.manage",
      "reports.view",
      "settings.manage",
      "chats.view",
      "chats.send_message",
      "chats.manage_participants",
    ],
  },
  digitador: {
    accessLevel: "operacion",
    permissions: [
      "dashboard.view",
      "attendance.manage",
      "ninos.manage",
    ],
  },
  visualizador: {
    accessLevel: "lectura",
    permissions: [
      "dashboard.view",
      "reports.view",
    ],
  },
  maestro: {
    accessLevel: "aula",
    permissions: [
      "dashboard.view",
      "attendance.manage",
      "ninos.manage",
      "reports.view",
      "chats.view",
      "chats.send_message",
    ],
  },
};

function getPermissionsForRole(role) {
  return defaultPermissions[role] || {
    accessLevel: "basico",
    permissions: ["dashboard.view"],
  };
}

function buildRolePermissions(roles = []) {
  return roles.map((role) => ({
    role,
    ...getPermissionsForRole(role),
  }));
}

module.exports = {
  getPermissionsForRole,
  buildRolePermissions,
};
