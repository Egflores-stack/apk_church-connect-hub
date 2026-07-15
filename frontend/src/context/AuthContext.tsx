import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import type { User } from "@/types";
import { clearAuthSession, getAuthToken, getAuthUser, setAuthSession, isTokenValid } from "@/lib/auth";
import { getVapidPublicKey, subscribePush } from "@/lib/api";

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (user: User, token: string) => void;
  logout: () => void;
}

interface PushSubscriptionInfo {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

const PUSH_SUB_KEY = "cch_push_sub";

function getStoredPushSub(): PushSubscriptionInfo | null {
  try {
    const raw = sessionStorage.getItem(PUSH_SUB_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function storePushSub(sub: PushSubscriptionInfo) {
  sessionStorage.setItem(PUSH_SUB_KEY, JSON.stringify(sub));
}

function clearPushSub() {
  sessionStorage.removeItem(PUSH_SUB_KEY);
}

async function registerServiceWorkerAndSubscribe(): Promise<PushSubscriptionInfo | null> {
  try {
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      return null;
    }

    const permission = await Notification.requestPermission();
    if (permission !== "granted") return null;

    const registration = await navigator.serviceWorker.register("/sw.js");
    const existing = await registration.pushManager.getSubscription();
    if (existing) {
      const sub = { endpoint: existing.endpoint, keys: await existing.toJSON() as any };
      storePushSub(sub);
      return sub;
    }

    const { publicKey } = await getVapidPublicKey();
    if (!publicKey) return null;

    const newSub = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: publicKey,
    });

    const subInfo: PushSubscriptionInfo = {
      endpoint: newSub.endpoint,
      keys: await newSub.toJSON() as any,
    };
    storePushSub(subInfo);
    return subInfo;
  } catch (err) {
    console.warn("[push] Error registrando push:", err);
    return null;
  }
}

async function syncPushSubscription(userId: number) {
  const subInfo = await registerServiceWorkerAndSubscribe();
  if (!subInfo) return;
  try {
    await subscribePush(subInfo.endpoint, subInfo.keys, navigator.userAgent);
  } catch (err) {
    console.warn("[push] Error enviando suscripción al servidor:", err);
  }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Initialize auth state from sessionStorage on mount
  useEffect(() => {
    const storedUser = getAuthUser();
    const storedToken = getAuthToken();

    if (storedToken && storedUser && !isTokenValid(storedToken)) {
      clearAuthSession();
      setUser(null);
      setToken(null);
      
      if (window.location.pathname !== "/login") {
        toast.error("Tu sesión ha expirado, por favor inicia sesión nuevamente");
        window.location.assign("/login");
      }
    } else {
      setUser(storedUser);
      setToken(storedToken);
      if (storedUser && storedToken) {
        syncPushSubscription(storedUser.id);
      }
    }
    
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let redirectTimer: ReturnType<typeof setTimeout> | null = null;

    function handleSessionExpired() {
      clearAuthSession();
      setUser(null);
      setToken(null);
      toast.error("Tu sesion ha expirado, por favor inicia sesion nuevamente");

      if (window.location.pathname !== "/login") {
        redirectTimer = setTimeout(() => {
          window.location.assign("/login");
        }, 1200);
      }
    }

    window.addEventListener("auth:session-expired", handleSessionExpired);
    return () => {
      window.removeEventListener("auth:session-expired", handleSessionExpired);
      if (redirectTimer) {
        clearTimeout(redirectTimer);
      }
    };
  }, []);

  const login = (newUser: User, newToken: string) => {
    setAuthSession(newUser, newToken);
    setUser(newUser);
    setToken(newToken);
    syncPushSubscription(newUser.id);
  };

  const logout = () => {
    clearAuthSession();
    setUser(null);
    setToken(null);
  };

  const value: AuthContextType = {
    user,
    token,
    isAuthenticated: Boolean(user && token),
    isLoading,
    login,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }

  return context;
}
