import type { User } from "@/types";

const AUTH_USER_KEY = "cch_user";
const AUTH_TOKEN_KEY = "cch_token";

export function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return false;
    
    const payload = JSON.parse(atob(parts[0]));
    if (!payload.exp) return false;
    
    // Check if exp timestamp (in milliseconds) is greater than current time
    return payload.exp > Date.now();
  } catch {
    return false;
  }
}

export function isAuthenticated() {
  return Boolean(isTokenValid(getAuthToken()) && getAuthUser());
}

export function setAuthSession(user: User, token: string) {
  sessionStorage.setItem(AUTH_TOKEN_KEY, token);
  sessionStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
}

export function clearAuthSession() {
  sessionStorage.removeItem(AUTH_TOKEN_KEY);
  sessionStorage.removeItem(AUTH_USER_KEY);
}

export function getAuthToken() {
  return sessionStorage.getItem(AUTH_TOKEN_KEY);
}

export function getAuthUser(): User | null {
  const raw = sessionStorage.getItem(AUTH_USER_KEY);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as User;
  } catch {
    clearAuthSession();
    return null;
  }
}

const rolePermissions: Record<string, string[]> = {
  admin: [
    "dashboard.view",
    "data.entry",
    "users.manage",
    "maestros.view",
    "staff.view",
    "ninos.view",
    "attendance.view",
    "attendance.manage",
    "walkie-talkie.view",
    "reports.view",
    "reports.export",
    "settings.manage",
    "eventos.manage",
    "chats.view",
    "chats.send_message",
    "chats.manage_participants",
  ],
  supervisor: [
    "dashboard.view",
    "data.entry",
    "users.manage",
    "maestros.view",
    "staff.view",
    "ninos.view",
    "attendance.view",
    "attendance.manage",
    "walkie-talkie.view",
    "reports.view",
    "reports.export",
    "settings.manage",
    "eventos.manage",
    "chats.view",
    "chats.send_message",
    "chats.manage_participants",
  ],
  digitador: [
    "attendance.view",
    "attendance.manage",
    "ninos.view",
    "walkie-talkie.view",
  ],
  maestro: [
    "attendance.view",
    "attendance.manage",
    "ninos.view",
    "walkie-talkie.view",
  ],
  visualizador: [
    "dashboard.view",
    "reports.view",
  ],
};

export function getAuthPermissions(): string[] {
  const token = getAuthToken();
  if (!token) return [];
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return [];
    let base64 = parts[0].replace(/-/g, "+").replace(/_/g, "/");
    while (base64.length % 4) {
      base64 += "=";
    }
    const payload = JSON.parse(atob(base64));
    return payload.permissions || [];
  } catch {
    return [];
  }
}

export function getDefaultRoute(): string {
  const permissions = getAuthPermissions();
  if (permissions.includes("dashboard.view")) return "/";
  if (permissions.includes("attendance.manage")) return "/asistencia";
  if (permissions.includes("chats.view")) return "/walkie-talkie";
  if (permissions.includes("ninos.manage")) return "/ninos";
  if (permissions.includes("reports.view")) return "/reportes";
  if (permissions.includes("eventos.manage")) return "/eventos";
  if (permissions.includes("settings.manage")) return "/parametrizacion";
  return "/login";
}

export function hasPermission(permission: string) {
  const permissions = getAuthPermissions();
  return permissions.includes(permission);
}
