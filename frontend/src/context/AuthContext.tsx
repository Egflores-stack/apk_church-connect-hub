import { createContext, useContext, useEffect, useState } from "react";
import { toast } from "sonner";
import type { User } from "@/types";
import { clearAuthSession, getAuthToken, getAuthUser, setAuthSession, isTokenValid } from "@/lib/auth";

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (user: User, token: string) => void;
  logout: () => void;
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
