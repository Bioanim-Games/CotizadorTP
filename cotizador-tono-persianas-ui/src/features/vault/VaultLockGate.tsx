import { ArrowLeft, Lock, ShieldAlert } from "lucide-react";
import { useState, type FormEvent } from "react";
import { vaultApiClient } from "@/services/vaultApiClient";
import type { UserProfile, VaultStatus, VaultUnlockResponse } from "@/types/domain";

interface VaultLockGateProps {
  user: UserProfile | null;
  status: VaultStatus | null;
  loadingStatus: boolean;
  notice: string | null;
  error: string | null;
  onError: (msg: string | null) => void;
  onUnlocked: (res: VaultUnlockResponse, setupCreated?: boolean) => Promise<void>;
  onRefreshStatus: () => Promise<void>;
  onExitVault: () => void;
}

export function VaultLockGate({
  user,
  status,
  loadingStatus,
  notice,
  error,
  onError,
  onUnlocked,
  onRefreshStatus,
  onExitVault,
}: VaultLockGateProps) {
  const [unlockMode, setUnlockMode] = useState<"master" | "owner">("master");
  const [masterInput, setMasterInput] = useState("");
  const [confirmMasterInput, setConfirmMasterInput] = useState("");
  const [ownerPasswordInput, setOwnerPasswordInput] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleInitialSetup(e: FormEvent) {
    e.preventDefault();
    onError(null);
    if (masterInput.length < 10) {
      onError("La Llave Maestra debe tener al menos 10 caracteres.");
      return;
    }
    if (masterInput !== confirmMasterInput) {
      onError("La Llave Maestra y su confirmación no coinciden.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await vaultApiClient.setupMasterPassword(masterInput);
      setMasterInput("");
      setConfirmMasterInput("");
      await onUnlocked(res, true);
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo configurar la Llave Maestra.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUnlock(e: FormEvent) {
    e.preventDefault();
    onError(null);
    setSubmitting(true);
    try {
      const res = await vaultApiClient.unlock(
        unlockMode === "owner"
          ? { mode: "owner", owner_password: ownerPasswordInput || undefined }
          : { mode: "master", master_password: masterInput },
      );
      setMasterInput("");
      setOwnerPasswordInput("");
      await onUnlocked(res, false);
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo desbloquear la Bóveda.");
      await onRefreshStatus();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-dvh flex items-center justify-center bg-stone-950 p-4 text-stone-100">
      <div className="w-full max-w-sm rounded-2xl border border-stone-800 bg-stone-900 p-6 shadow-2xl space-y-5">
        <div className="text-center space-y-2">
          <div className="mx-auto h-12 w-12 rounded-full bg-stone-800 border border-stone-700 flex items-center justify-center">
            <Lock className="h-5 w-5 text-amber-400" />
          </div>
          <h1 className="font-heading text-xl font-semibold text-white">Bóveda Privada</h1>
          <p className="text-xs text-stone-400">
            Acceso restringido · Toño Persianas (sesión solo en memoria RAM, 15 min)
          </p>
        </div>

        {error && (
          <div className="rounded-lg bg-red-950/70 border border-red-800 px-3 py-2 text-xs text-red-200">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-lg bg-emerald-950/70 border border-emerald-800 px-3 py-2 text-xs text-emerald-200">
            {notice}
          </div>
        )}

        {loadingStatus ? (
          <div className="text-center text-xs text-stone-400 py-4">Verificando estado...</div>
        ) : status && !status.configured ? (
          <form onSubmit={handleInitialSetup} className="space-y-3">
            <div className="rounded-lg bg-amber-950/50 border border-amber-800/70 px-3 py-2 text-[11px] text-amber-200">
              Configuración inicial única: define la <strong>Llave Maestra</strong> que quedará guardada como hash
              seguro en la base de datos.
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-300 mb-1">
                Llave Maestra (mín. 10 caracteres)
              </label>
              <input
                type="password"
                required
                minLength={10}
                value={masterInput}
                onChange={(e) => setMasterInput(e.target.value)}
                className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-300 mb-1">Confirmar Llave Maestra</label>
              <input
                type="password"
                required
                minLength={10}
                value={confirmMasterInput}
                onChange={(e) => setConfirmMasterInput(e.target.value)}
                className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-amber-500 text-stone-950 py-2.5 text-sm font-semibold hover:bg-amber-400 disabled:opacity-50"
            >
              {submitting ? "Configurando..." : "Guardar Llave Maestra y Entrar"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleUnlock} className="space-y-3">
            {status?.is_locked && (
              <div className="rounded-lg bg-red-950/70 border border-red-800 px-3 py-2 text-xs text-red-200 flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>Bóveda bloqueada temporalmente por intentos fallidos.</span>
              </div>
            )}

            {user?.role === "owner" && (
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-stone-950 p-1 border border-stone-800">
                <button
                  type="button"
                  onClick={() => setUnlockMode("master")}
                  className={`rounded-md py-1.5 text-xs font-medium ${
                    unlockMode === "master" ? "bg-stone-800 text-white" : "text-stone-400"
                  }`}
                >
                  Llave Maestra
                </button>
                <button
                  type="button"
                  onClick={() => setUnlockMode("owner")}
                  className={`rounded-md py-1.5 text-xs font-medium ${
                    unlockMode === "owner" ? "bg-stone-800 text-white" : "text-stone-400"
                  }`}
                >
                  Sesión de Dueño
                </button>
              </div>
            )}

            {unlockMode === "master" ? (
              <div>
                <label className="block text-xs font-medium text-stone-300 mb-1">Llave Maestra</label>
                <input
                  type="password"
                  required
                  value={masterInput}
                  onChange={(e) => setMasterInput(e.target.value)}
                  placeholder="Ingresa la Llave Maestra"
                  className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-white"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-stone-300 mb-1">
                  Contraseña del Dueño ({user?.email})
                </label>
                <input
                  type="password"
                  required={Boolean(user?.has_password)}
                  value={ownerPasswordInput}
                  onChange={(e) => setOwnerPasswordInput(e.target.value)}
                  placeholder={
                    user?.has_password
                      ? "Confirma tu contraseña de Dueño"
                      : "Sin contraseña aún en Etapa 1 — pulsa Desbloquear"
                  }
                  className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-white"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || (unlockMode === "master" && Boolean(status?.is_locked))}
              className="w-full rounded-lg bg-amber-500 text-stone-950 py-2.5 text-sm font-semibold hover:bg-amber-400 disabled:opacity-50"
            >
              {submitting ? "Verificando..." : "Desbloquear Bóveda"}
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={onExitVault}
          className="w-full inline-flex items-center justify-center gap-1.5 text-xs text-stone-400 hover:text-white pt-1"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Volver al Cotizador</span>
        </button>
      </div>
    </div>
  );
}
