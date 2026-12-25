import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { apiClient, setApiAccessToken } from "@/services/apiClient";
import type { UserProfile, UserRole } from "@/types/domain";

const SESSION_STORAGE_KEY = "tono_persianas_session_v1";
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

interface StoredSession {
  accessToken: string;
  user: UserProfile;
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isSupabaseConfigured: boolean;
  loginWithPassword: (email: string, password: string) => Promise<void>;
  loginDevRole: (role: UserRole) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEV_FALLBACKS: Record<UserRole, UserProfile> = {
  owner: {
    id: "00000000-0000-0000-0000-000000000001",
    email: "dueno@tonopersianas.mx",
    full_name: "Dueño Toño Persianas",
    role: "owner",
    operator_code: "AP",
    is_active: true,
  },
  admin: {
    id: "00000000-0000-0000-0000-000000000003",
    email: "admin@tonopersianas.mx",
    full_name: "Administrador Toño Persianas",
    role: "admin",
    operator_code: "AD",
    is_active: true,
  },
  operator: {
    id: "00000000-0000-0000-0000-000000000002",
    email: "operador@tonopersianas.mx",
    full_name: "Operador Toño Persianas",
    role: "operator",
    operator_code: "OP",
    is_active: true,
  },
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

  useEffect(() => {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) {
      setLoading(false);
      return;
    }
    try {
      const parsed = JSON.parse(raw) as StoredSession;
      setApiAccessToken(parsed.accessToken);
      setUser(parsed.user);
      if (navigator.onLine) {
        apiClient
          .getMe()
          .then((fresh) => {
            setUser(fresh);
            localStorage.setItem(
              SESSION_STORAGE_KEY,
              JSON.stringify({ accessToken: parsed.accessToken, user: fresh }),
            );
          })
          .catch(() => {
            // Mantener sesión en caché sin conexión
          })
          .finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    } catch {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      setLoading(false);
    }
  }, []);

  async function loginWithPassword(email: string, password: string): Promise<void> {
    if (!isSupabaseConfigured) {
      throw new Error("Configura VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY o usa el acceso local de desarrollo.");
    }
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    if (!res.ok) {
      throw new Error("Correo o contraseña incorrectos. El acceso es exclusivo para equipo autorizado.");
    }
    const data = (await res.json()) as { access_token?: string };
    if (!data.access_token) {
      throw new Error("No se recibió token de acceso de Supabase.");
    }
    setApiAccessToken(data.access_token);
    const profile = await apiClient.getMe();
    localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ accessToken: data.access_token, user: profile }),
    );
    setUser(profile);
  }

  async function loginDevRole(role: UserRole): Promise<void> {
    const token = `dev-${role}`;
    setApiAccessToken(token);
    let profile: UserProfile;
    try {
      profile = await apiClient.getMe();
    } catch {
      profile = DEV_FALLBACKS[role];
    }
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ accessToken: token, user: profile }));
    setUser(profile);
  }

  function logout(): void {
    setApiAccessToken(null);
    localStorage.removeItem(SESSION_STORAGE_KEY);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{ user, loading, isSupabaseConfigured, loginWithPassword, loginDevRole, logout }}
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
