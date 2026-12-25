import {
  ArrowLeft,
  CheckCircle2,
  History,
  KeyRound,
  Lock,
  Pencil,
  ShieldCheck,
  Unlock,
  UserPlus,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/context/AuthContext";
import { VaultLockGate } from "@/features/vault/VaultLockGate";
import { VaultUserFormModal } from "@/features/vault/VaultUserFormModal";
import { ApiError } from "@/services/apiClient";
import { vaultApiClient } from "@/services/vaultApiClient";
import type { UserRole, VaultAuditLog, VaultStatus, VaultUser } from "@/types/domain";

const ROLE_LABELS: Record<UserRole, string> = {
  owner: "Dueño",
  admin: "Administrador",
  operator: "Operador",
};

interface VaultPageProps {
  onExitVault: () => void;
}

export function VaultPage({ onExitVault }: VaultPageProps) {
  const { user } = useAuth();
  const [status, setStatus] = useState<VaultStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  // Token de Bóveda mantenido estrictamente en memoria RAM (se limpia al recargar o salir)
  const [vaultToken, setVaultToken] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);

  const [users, setUsers] = useState<VaultUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<VaultAuditLog[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<VaultUser | null>(null);

  const [rotateCurrent, setRotateCurrent] = useState("");
  const [rotateNext, setRotateNext] = useState("");
  const [rotateConfirm, setRotateConfirm] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const st = await vaultApiClient.getStatus();
      setStatus(st);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo consultar el estado de la Bóveda.");
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  const loadVaultData = useCallback(async (token: string) => {
    try {
      const [uList, logs] = await Promise.all([
        vaultApiClient.listUsers(token),
        vaultApiClient.listAuditLogs(token),
      ]);
      setUsers(uList);
      setAuditLogs(logs);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setVaultToken(null);
        setExpiresAt(null);
        setError("La sesión de la Bóveda expiró (15 min). Desbloquéala nuevamente.");
      } else {
        setError(err instanceof Error ? err.message : "Error al cargar los datos de la Bóveda.");
      }
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  async function handleRotateMaster(e: FormEvent) {
    e.preventDefault();
    if (!vaultToken) return;
    setError(null);
    setNotice(null);
    if (rotateNext.length < 10) {
      setError("La nueva Llave Maestra debe tener al menos 10 caracteres.");
      return;
    }
    if (rotateNext !== rotateConfirm) {
      setError("La nueva Llave Maestra y su confirmación no coinciden.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await vaultApiClient.rotateMasterPassword(vaultToken, {
        current_master_password: rotateCurrent,
        new_master_password: rotateNext,
      });
      setRotateCurrent("");
      setRotateNext("");
      setRotateConfirm("");
      setNotice(res.message);
      await loadVaultData(vaultToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la Llave Maestra.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUnlockAccount(userId: string) {
    if (!vaultToken) return;
    setError(null);
    try {
      await vaultApiClient.unlockUserAccount(vaultToken, userId);
      setNotice("Cuenta desbloqueada correctamente.");
      await loadVaultData(vaultToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo desbloquear la cuenta.");
    }
  }

  function handleLockNow() {
    setVaultToken(null);
    setExpiresAt(null);
    setUsers([]);
    setAuditLogs([]);
    setNotice("Bóveda bloqueada.");
  }

  if (!vaultToken) {
    return (
      <VaultLockGate
        user={user}
        status={status}
        loadingStatus={loadingStatus}
        notice={notice}
        error={error}
        onError={setError}
        onRefreshStatus={refreshStatus}
        onExitVault={onExitVault}
        onUnlocked={async (res, setupCreated) => {
          setVaultToken(res.vault_token);
          setExpiresAt(res.expires_at);
          if (setupCreated) {
            setStatus({ configured: true, is_locked: false, locked_until: null });
            setNotice("Llave Maestra guardada en la base de datos. Ya puedes registrar usuarios.");
          } else {
            setNotice(null);
          }
          await loadVaultData(res.vault_token);
        }}
      />
    );
  }

  return (
    <div className="min-h-dvh bg-stone-100 text-stone-900">
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-stone-950 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-amber-400" />
          <div>
            <div className="font-heading text-base font-semibold leading-tight">
              Bóveda Privada de Usuarios — Toño Persianas
            </div>
            <div className="text-[11px] text-stone-400">
              Sesión en RAM expira: {expiresAt ? new Date(expiresAt).toLocaleTimeString("es-MX") : "15 min"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleLockNow}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-700 bg-stone-900 px-3 py-1.5 text-xs font-medium hover:bg-stone-800"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Bloquear ahora</span>
          </button>
          <button
            type="button"
            onClick={onExitVault}
            className="inline-flex items-center gap-1 rounded-lg bg-white text-stone-900 px-3 py-1.5 text-xs font-semibold hover:bg-stone-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Volver al Cotizador</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <section className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-stone-900">
                Usuarios registrados ({users.length})
              </h2>
              <p className="text-xs text-stone-500">
                Registra y administra Dueños, Administradores y Operadores directamente en la base de datos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingUser(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 text-white px-3.5 py-2 text-xs font-medium hover:bg-stone-800"
            >
              <UserPlus className="h-4 w-4" />
              <span>Registrar usuario</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500">
                  <th className="py-2 pr-3">Nombre / Correo</th>
                  <th className="py-2 px-2">Rol</th>
                  <th className="py-2 px-2">Código</th>
                  <th className="py-2 px-2">Seguridad</th>
                  <th className="py-2 pl-2 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {users.map((u) => {
                  const isLocked = Boolean(u.locked_until && new Date(u.locked_until) > new Date());
                  return (
                    <tr key={u.id} className={u.is_active ? "" : "opacity-60 bg-stone-50"}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-stone-900">{u.full_name}</div>
                        <div className="text-stone-500">{u.email}</div>
                      </td>
                      <td className="py-2.5 px-2">
                        <span className="rounded-full bg-stone-100 border border-stone-200 px-2 py-0.5 font-medium">
                          {ROLE_LABELS[u.role]}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 font-mono font-semibold">{u.operator_code}</td>
                      <td className="py-2.5 px-2">
                        <div className="flex flex-wrap gap-1">
                          <span
                            className={`rounded-full px-2 py-0.5 border ${
                              u.has_password
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            {u.has_password ? "Con contraseña" : "Sin contraseña"}
                          </span>
                          {!u.is_active && (
                            <span className="rounded-full px-2 py-0.5 bg-red-50 text-red-700 border border-red-200">
                              Inactivo
                            </span>
                          )}
                          {isLocked && (
                            <span className="rounded-full px-2 py-0.5 bg-red-100 text-red-800 border border-red-300">
                              Bloqueado
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 pl-2 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isLocked && (
                            <button
                              type="button"
                              onClick={() => void handleUnlockAccount(u.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
                            >
                              <Unlock className="h-3 w-3" /> Desbloquear
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUser(u);
                              setModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-100"
                          >
                            <Pencil className="h-3 w-3" /> Editar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
              <KeyRound className="h-4 w-4 text-stone-700" />
              <span>Rotar Llave Maestra de la Bóveda</span>
            </div>
            <form onSubmit={handleRotateMaster} className="space-y-2.5">
              <input
                type="password"
                required
                value={rotateCurrent}
                onChange={(e) => setRotateCurrent(e.target.value)}
                placeholder="Llave Maestra actual"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
              <input
                type="password"
                required
                minLength={10}
                value={rotateNext}
                onChange={(e) => setRotateNext(e.target.value)}
                placeholder="Nueva Llave Maestra (mín. 10 caracteres)"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
              <input
                type="password"
                required
                minLength={10}
                value={rotateConfirm}
                onChange={(e) => setRotateConfirm(e.target.value)}
                placeholder="Confirmar nueva Llave Maestra"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-stone-900 text-white px-3.5 py-2 text-xs font-medium hover:bg-stone-800 disabled:opacity-50"
              >
                Actualizar Llave Maestra
              </button>
            </form>
          </section>

          <section className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
              <History className="h-4 w-4 text-stone-700" />
              <span>Bitácora reciente de seguridad</span>
            </div>
            <div className="max-h-52 overflow-y-auto divide-y divide-stone-100 text-xs">
              {auditLogs.length === 0 ? (
                <div className="text-stone-400 py-4 text-center">Sin eventos registrados.</div>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="py-2 flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono font-semibold text-stone-800">{log.event_type}</div>
                      <div className="text-[11px] text-stone-500">
                        {log.target_name || log.actor_name || "Sistema / Llave Maestra"}
                      </div>
                    </div>
                    <span className="text-[10px] text-stone-400 shrink-0">
                      {new Date(log.created_at).toLocaleString("es-MX")}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </main>

      {modalOpen && (
        <VaultUserFormModal
          vaultToken={vaultToken}
          editingUser={editingUser}
          onClose={() => setModalOpen(false)}
          onSaved={async () => {
            setNotice(editingUser ? "Usuario actualizado correctamente." : "Usuario registrado en la base de datos.");
            await loadVaultData(vaultToken);
          }}
        />
      )}
    </div>
  );
}
