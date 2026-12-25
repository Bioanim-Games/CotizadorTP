import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { ApiError, apiClient, setApiAccessToken } from "@/services/apiClient";
import type { AuthStatus, UserProfile } from "@/types/domain";

const SESSION_STORAGE_KEY = "tono_persianas_session_v1";

interface StoredSession {
  accessToken: string;
  user: UserProfile;
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  authStatus: AuthStatus;
  loginWithPassword: (email: string, password: string) => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => void;
}

const DEFAULT_AUTH_STATUS: AuthStatus = {
  auth_enforce_passwords: false,
  totp_feature_enabled: false,
  has_users: true,
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState<AuthStatus>(DEFAULT_AUTH_STATUS);

  const logout = useCallback((): void => {
    setApiAccessToken(null);
    localStorage.removeItem(SESSION_STORAGE_KEY);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async (): Promise<void> => {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as StoredSession;
      const fresh = await apiClient.getMe();
      setUser(fresh);
      localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({ accessToken: parsed.accessToken, user: fresh }),
      );
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        logout();
      }
    }
  }, [logout]);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      if (navigator.onLine) {
        apiClient
          .getAuthStatus()
          .then((st) => {
            if (active) setAuthStatus(st);
          })
          .catch(() => {
            // Mantener estado de respaldo sin conexión
          });
      }

      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) {
        if (active) setLoading(false);
        return;
      }

      try {
        const parsed = JSON.parse(raw) as StoredSession;
        // Descartar tokens locales legados (dev-owner/dev-admin/dev-operator) para exigir sesión JWT real desde BD
        if (!parsed.accessToken || parsed.accessToken.startsWith("dev-")) {
          localStorage.removeItem(SESSION_STORAGE_KEY);
          setApiAccessToken(null);
          if (active) setLoading(false);
          return;
        }
        setApiAccessToken(parsed.accessToken);
        if (active) setUser(parsed.user);

        if (navigator.onLine) {
          try {
            const fresh = await apiClient.getMe();
            if (!active) return;
            setUser(fresh);
            localStorage.setItem(
              SESSION_STORAGE_KEY,
              JSON.stringify({ accessToken: parsed.accessToken, user: fresh }),
            );
          } catch (err) {
            if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
              logout();
            }
          }
        }
      } catch {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      } finally {
        if (active) setLoading(false);
      }
    };

    void bootstrap();
    return () => {
      active = false;
    };
  }, [logout]);

  const loginWithPassword = useCallback(async (email: string, password: string): Promise<void> => {
    const res = await apiClient.login({
      email: email.trim() || null,
      password: password || null,
    });
    setApiAccessToken(res.access_token);
    localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ accessToken: res.access_token, user: res.user }),
    );
    setUser(res.user);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, authStatus, loginWithPassword, refreshUser, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return ctx;
}
