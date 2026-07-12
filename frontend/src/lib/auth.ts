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

export function hasPermission(permission: string) {
  const user = getAuthUser();
  if (!user) {
    return false;
  }

  return (rolePermissions[user.role] || ["dashboard.view"]).includes(permission);
}
