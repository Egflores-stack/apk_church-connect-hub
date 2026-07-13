const defaultPermissions = {
  admin: {
    accessLevel: "total",
    permissions: [
      "dashboard.view",
      "attendance.manage",
      "maestros.manage",
      "ninos.manage",
      "ninos.buscar",
      "reports.view",
      "reports.export",
      "settings.manage",
      "users.manage",
      "chats.view",
      "chats.send_message",
      "chats.manage_participants",
      "eventos.manage",
    ],
  },
  supervisor: {
    accessLevel: "supervision",
    permissions: [
      "dashboard.view",
      "attendance.manage",
      "maestros.manage",
      "ninos.manage",
      "ninos.buscar",
      "reports.view",
      "reports.export",
      "settings.manage",
      "users.manage",
      "chats.view",
      "chats.send_message",
      "chats.manage_participants",
      "eventos.manage",
    ],
  },
  digitador: {
    accessLevel: "operacion",
    permissions: [
      "attendance.manage",
      "ninos.manage",
      "chats.view",
      "chats.send_message",
      "ninos.buscar"
    ],
  },
  visualizador: {
    accessLevel: "lectura",
    permissions: ["dashboard.view", "reports.view"],
  },
  maestro: {
    accessLevel: "aula",
    permissions: [
      "attendance.manage",
      "ninos.manage",
      "chats.view",
      "chats.send_message"
    ],
  },
};

module.exports = { defaultPermissions };
