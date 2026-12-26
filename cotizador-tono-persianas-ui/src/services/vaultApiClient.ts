import { ApiError, getApiAccessToken } from "@/services/apiClient";
import type {
  UserRole,
  VaultAuditLog,
  VaultStatus,
  VaultUnlockResponse,
  VaultUser,
} from "@/types/domain";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

async function vaultRequest<T>(
  path: string,
  options?: {
    method?: string;
    body?: unknown;
    vaultToken?: string | null;
    includeBearer?: boolean;
  },
): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options?.vaultToken) {
    headers["X-Vault-Token"] = options.vaultToken;
  }
  if (options?.includeBearer) {
    const bearer = getApiAccessToken();
    if (bearer) {
      headers["Authorization"] = `Bearer ${bearer}`;
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: options?.method ?? "GET",
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    let msg = "No se pudo completar la operación en la Bóveda.";
    let code = "VAULT_ERROR";
    try {
      const data = await res.json();
      if (data?.error?.message) msg = data.error.message;
      if (data?.error?.code) code = data.error.code;
    } catch {
      // Mensaje de respaldo en español
    }
    throw new ApiError(msg, res.status, code);
  }
  return res.json() as Promise<T>;
}

export const vaultApiClient = {
  getStatus: () => vaultRequest<VaultStatus>("/api/v1/vault/status"),

  setupMasterPassword: (master_password: string) =>
    vaultRequest<VaultUnlockResponse>("/api/v1/vault/setup", {
      method: "POST",
      body: { master_password },
    }),

  unlock: (body: { mode: "master" | "owner"; master_password?: string; owner_password?: string }) =>
    vaultRequest<VaultUnlockResponse>("/api/v1/vault/unlock", {
      method: "POST",
      body,
      includeBearer: body.mode === "owner",
    }),

  listUsers: (vaultToken: string) =>
    vaultRequest<VaultUser[]>("/api/v1/vault/users", { vaultToken }),

  createUser: (
    vaultToken: string,
    body: {
      email: string;
      full_name: string;
      role: UserRole;
      operator_code: string;
      password: string;
      must_change_password?: boolean;
    },
  ) =>
    vaultRequest<VaultUser>("/api/v1/vault/users", {
      method: "POST",
      body,
      vaultToken,
    }),

  updateUser: (
    vaultToken: string,
    userId: string,
    body: {
      email?: string;
      full_name?: string;
      role?: UserRole;
      operator_code?: string;
      is_active?: boolean;
      new_password?: string;
      must_change_password?: boolean;
    },
  ) =>
    vaultRequest<VaultUser>(`/api/v1/vault/users/${userId}`, {
      method: "PATCH",
      body,
      vaultToken,
    }),

  unlockUserAccount: (vaultToken: string, userId: string) =>
    vaultRequest<VaultUser>(`/api/v1/vault/users/${userId}/unlock`, {
      method: "POST",
      vaultToken,
    }),

  rotateMasterPassword: (
    vaultToken: string,
    body: { current_master_password: string; new_master_password: string },
  ) =>
    vaultRequest<{ message: string }>("/api/v1/vault/rotate-master-password", {
      method: "POST",
      body,
      vaultToken,
    }),

  listAuditLogs: (vaultToken: string, targetUserId?: string | null) => {
    const qs = targetUserId ? `?target_user_id=${encodeURIComponent(targetUserId)}` : "";
    return vaultRequest<VaultAuditLog[]>(`/api/v1/vault/audit-logs${qs}`, { vaultToken });
  },
};
