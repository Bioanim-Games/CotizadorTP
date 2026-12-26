import {
  ArrowLeft,
  CheckCircle2,
  HelpCircle,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { VaultAuditLogsPanel } from "@/features/vault/VaultAuditLogsPanel";
import { VaultHelpModal } from "@/features/vault/VaultHelpModal";
import { VaultLockGate } from "@/features/vault/VaultLockGate";
import { VaultRotateMasterCard } from "@/features/vault/VaultRotateMasterCard";
import { VaultUserFormModal } from "@/features/vault/VaultUserFormModal";
import { VaultUsersTableSection } from "@/features/vault/VaultUsersTableSection";
import { ApiError } from "@/services/apiClient";
import { vaultApiClient } from "@/services/vaultApiClient";
import type { UserRole, VaultAuditLog, VaultStatus, VaultUser } from "@/types/domain";

const ROLE_ORDER: Record<UserRole, number> = { owner: 0, admin: 1, operator: 2 };

function sortUsersCanonical(list: VaultUser[]): VaultUser[] {
  return [...list].sort((a, b) => {
    const activeDiff = (a.is_active ? 0 : 1) - (b.is_active ? 0 : 1);
    if (activeDiff !== 0) return activeDiff;
    const roleDiff = (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9);
    if (roleDiff !== 0) return roleDiff;
    return a.full_name.localeCompare(b.full_name, "es", { sensitivity: "base" });
  });
}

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
  const [orderedUserIds, setOrderedUserIds] = useState<string[]>([]);
  const [auditLogs, setAuditLogs] = useState<VaultAuditLog[]>([]);
  const [historyUserId, setHistoryUserId] = useState<string | null>(null);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<VaultUser | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const auditPanelRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    let cancelled = false;
    async function initStatus() {
      try {
        const st = await vaultApiClient.getStatus();
        if (!cancelled) setStatus(st);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo consultar el estado de la Bóveda.");
        }
      } finally {
        if (!cancelled) setLoadingStatus(false);
      }
    }
    void initStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleVaultAuthError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof ApiError && err.status === 401) {
      setVaultToken(null);
      setExpiresAt(null);
      setError("La sesión de la Bóveda expiró (15 min). Desbloquéala nuevamente.");
    } else {
      setError(err instanceof Error ? err.message : fallback);
    }
  }, []);

  const loadVaultData = useCallback(
    async (token: string, opts?: { resetOrder?: boolean; targetUserId?: string | null }) => {
      try {
        const filterUid = opts && "targetUserId" in opts ? opts.targetUserId : historyUserId;
        const [uList, logs] = await Promise.all([
          vaultApiClient.listUsers(token),
          vaultApiClient.listAuditLogs(token, filterUid),
        ]);
        setUsers(uList);
        setOrderedUserIds((prev) => {
          if (opts?.resetOrder || prev.length === 0) {
            return sortUsersCanonical(uList).map((u) => u.id);
          }
          const incomingIds = new Set(uList.map((u) => u.id));
          const preserved = prev.filter((id) => incomingIds.has(id));
          const preservedSet = new Set(preserved);
          const newlyAdded = sortUsersCanonical(uList.filter((u) => !preservedSet.has(u.id))).map(
            (u) => u.id,
          );
          return [...newlyAdded, ...preserved];
        });
        setAuditLogs(logs);
      } catch (err) {
        handleVaultAuthError(err, "Error al cargar los datos de la Bóveda.");
      }
    },
    [handleVaultAuthError, historyUserId],
  );

  const displayedUsers = useMemo(() => {
    const byId = new Map(users.map((u) => [u.id, u]));
    const ordered: VaultUser[] = [];
    for (const id of orderedUserIds) {
      const found = byId.get(id);
      if (found) {
        ordered.push(found);
        byId.delete(id);
      }
    }
    for (const rest of byId.values()) ordered.push(rest);
    return ordered;
  }, [users, orderedUserIds]);

  const isOrderOutOfSync = useMemo(() => {
    const canonical = sortUsersCanonical(users).map((u) => u.id);
    if (canonical.length !== displayedUsers.length) return false;
    return canonical.some((id, idx) => displayedUsers[idx]?.id !== id);
  }, [users, displayedUsers]);

  const selectedHistoryUser = useMemo(
    () => (historyUserId ? users.find((u) => u.id === historyUserId) ?? null : null),
    [users, historyUserId],
  );

  async function handleSelectHistoryUser(target: VaultUser | null) {
    if (!vaultToken) return;
    const nextId = target && target.id !== historyUserId ? target.id : null;
    setHistoryUserId(nextId);
    setLoadingLogs(true);
    try {
      const logs = await vaultApiClient.listAuditLogs(vaultToken, nextId);
      setAuditLogs(logs);
      if (nextId) {
        requestAnimationFrame(() =>
          auditPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
        );
      }
    } catch (err) {
      handleVaultAuthError(err, "No se pudo cargar el historial del usuario.");
    } finally {
      setLoadingLogs(false);
    }
  }

  async function handleToggleUserEnabled(target: VaultUser, nextEnabled: boolean) {
    if (!vaultToken || target.role === "owner") return;
    setBusyUserId(target.id);
    setError(null);
    setNotice(null);
    try {
      await vaultApiClient.updateUser(vaultToken, target.id, { is_active: nextEnabled });
      setNotice(
        nextEnabled
          ? `${target.full_name} fue habilitado correctamente.`
          : `${target.full_name} fue deshabilitado (pulsa "Ordenar" para moverlo abajo).`,
      );
      await loadVaultData(vaultToken, { resetOrder: false });
    } catch (err) {
      handleVaultAuthError(err, "No se pudo cambiar el estado del usuario.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleUnlockAccount(userId: string) {
    if (!vaultToken) return;
    setBusyUserId(userId);
    setError(null);
    try {
      await vaultApiClient.unlockUserAccount(vaultToken, userId);
      setNotice("Cuenta desbloqueada correctamente.");
      await loadVaultData(vaultToken, { resetOrder: false });
    } catch (err) {
      handleVaultAuthError(err, "No se pudo desbloquear la cuenta.");
    } finally {
      setBusyUserId(null);
    }
  }

  function handleSortNow() {
    setOrderedUserIds(sortUsersCanonical(users).map((u) => u.id));
    setNotice("Lista ordenada: usuarios habilitados arriba y deshabilitados abajo.");
  }

  function handleLockNow() {
    setVaultToken(null);
    setExpiresAt(null);
    setUsers([]);
    setOrderedUserIds([]);
    setAuditLogs([]);
    setHistoryUserId(null);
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
          setHistoryUserId(null);
          if (setupCreated) {
            setStatus({ configured: true, is_locked: false, locked_until: null });
            setNotice("Llave Maestra guardada en la base de datos. Ya puedes registrar usuarios.");
          } else {
            setNotice(null);
          }
          await loadVaultData(res.vault_token, { resetOrder: true, targetUserId: null });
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
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/15 text-amber-200 px-3 py-1.5 text-xs font-medium hover:bg-amber-500/25"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>Ayuda</span>
          </button>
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

        <VaultUsersTableSection
          users={displayedUsers}
          isOrderOutOfSync={isOrderOutOfSync}
          busyUserId={busyUserId}
          selectedHistoryUserId={historyUserId}
          onSortNow={handleSortNow}
          onOpenCreate={() => {
            setEditingUser(null);
            setModalOpen(true);
          }}
          onOpenEdit={(u) => {
            setEditingUser(u);
            setModalOpen(true);
          }}
          onToggleEnabled={(u, next) => void handleToggleUserEnabled(u, next)}
          onUnlockAccount={(uid) => void handleUnlockAccount(uid)}
          onViewHistory={(u) => void handleSelectHistoryUser(u)}
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <VaultRotateMasterCard
            vaultToken={vaultToken}
            onError={(err, fallback) => {
              setNotice(null);
              handleVaultAuthError(err, fallback);
            }}
            onSuccess={async (okMsg) => {
              setError(null);
              setNotice(okMsg);
              await loadVaultData(vaultToken, { resetOrder: false });
            }}
          />

          <div ref={auditPanelRef}>
            <VaultAuditLogsPanel
              logs={auditLogs}
              selectedUser={selectedHistoryUser}
              loading={loadingLogs}
              onClearUserFilter={() => void handleSelectHistoryUser(null)}
            />
          </div>
        </div>
      </main>

      {modalOpen && (
        <VaultUserFormModal
          vaultToken={vaultToken}
          editingUser={editingUser}
          onClose={() => setModalOpen(false)}
          onSaved={async () => {
            setNotice(
              editingUser
                ? "Usuario actualizado correctamente."
                : "Usuario registrado en la base de datos.",
            );
            await loadVaultData(vaultToken, { resetOrder: false });
          }}
        />
      )}

      <VaultHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
