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
  localStorage.setItem(AUTH_TOKEN_KEY, token);
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
}

export function clearAuthSession() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
}

export function getAuthToken() {
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

export function getAuthUser(): User | null {
  const raw = localStorage.getItem(AUTH_USER_KEY);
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
    "settings.manage",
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
    "settings.manage",
  ],
  digitador: [
    "dashboard.view",
    "attendance.view",
    "attendance.manage",
    "ninos.view",
  ],
  maestro: [
    "dashboard.view",
    "attendance.view",
    "attendance.manage",
    "ninos.view",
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
