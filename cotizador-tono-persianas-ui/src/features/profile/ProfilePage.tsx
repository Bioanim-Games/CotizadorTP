import { CheckCircle2, KeyRound, Shield, UserCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/context/AuthContext";
import { apiClient } from "@/services/apiClient";
import type { UserRole } from "@/types/domain";

const ROLE_LABELS: Record<UserRole, string> = {
  owner: "Dueño",
  admin: "Administrador",
  operator: "Operador",
};

interface ProfilePageProps {
  isOnline: boolean;
}

export function ProfilePage({ isOnline }: ProfilePageProps) {
  const { user, refreshUser } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!user) return null;

  const requiresCurrent = Boolean(user.has_password);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!isOnline) {
      setError("Necesitas conexión a internet para actualizar tu contraseña.");
      return;
    }
    if (newPassword.length < 8) {
      setError("La nueva contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("La nueva contraseña y su confirmación no coinciden.");
      return;
    }

    setSaving(true);
    try {
      await apiClient.changeMyPassword({
        current_password: requiresCurrent ? currentPassword : null,
        new_password: newPassword,
      });
      await refreshUser();
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess("Tu contraseña se actualizó y quedó guardada de forma segura.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar tu contraseña.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div>
        <h1 className="font-heading text-2xl font-semibold text-stone-900">Mi Perfil</h1>
        <p className="text-xs text-stone-500 mt-0.5">
          Consulta tu cuenta en Toño Persianas y administra tu contraseña personal.
        </p>
      </div>

      {/* Datos de la cuenta */}
      <section className="rounded-xl border border-stone-200 bg-white p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
          <UserCheck className="h-4 w-4 text-stone-700" />
          <span>Datos de tu cuenta</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg bg-stone-50 border border-stone-200 px-3 py-2">
            <div className="text-[11px] text-stone-500">Nombre completo</div>
            <div className="font-medium text-stone-900">{user.full_name}</div>
          </div>
          <div className="rounded-lg bg-stone-50 border border-stone-200 px-3 py-2">
            <div className="text-[11px] text-stone-500">Correo electrónico</div>
            <div className="font-medium text-stone-900 break-all">{user.email}</div>
          </div>
          <div className="rounded-lg bg-stone-50 border border-stone-200 px-3 py-2">
            <div className="text-[11px] text-stone-500">Rol asignado</div>
            <div className="font-semibold text-stone-900">{ROLE_LABELS[user.role]}</div>
          </div>
          <div className="rounded-lg bg-stone-50 border border-stone-200 px-3 py-2">
            <div className="text-[11px] text-stone-500">Código de operador (folios)</div>
            <div className="font-mono font-semibold text-stone-900">{user.operator_code || "OP"}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium border ${
              user.has_password
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-amber-50 text-amber-800 border-amber-200"
            }`}
          >
            {user.has_password ? "Contraseña configurada" : "Sin contraseña configurada aún"}
          </span>
          {user.last_login_at && (
            <span className="text-stone-500">
              Último acceso: {new Date(user.last_login_at).toLocaleString("es-MX")}
            </span>
          )}
        </div>
      </section>

      {/* Cambio de contraseña */}
      <section className="rounded-xl border border-stone-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
          <KeyRound className="h-4 w-4 text-stone-700" />
          <span>{requiresCurrent ? "Cambiar mi contraseña" : "Configurar mi contraseña"}</span>
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
            {error}
          </div>
        )}
        {success && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {requiresCurrent && (
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Contraseña actual</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Ingresa tu contraseña actual"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Nueva contraseña (mín. 8 caracteres)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Confirmar nueva contraseña</label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="pt-1">
            <button
              type="submit"
              disabled={saving || !isOnline}
              className="rounded-lg bg-stone-900 text-white px-4 py-2 text-sm font-medium hover:bg-stone-800 disabled:opacity-50"
            >
              {saving ? "Guardando..." : "Guardar contraseña"}
            </button>
          </div>
        </form>
      </section>

      {/* Tarjeta 2FA preparada para Etapa 3 */}
      <section className="rounded-xl border border-stone-200 bg-stone-50 p-5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-stone-800">
            <Shield className="h-4 w-4 text-stone-600" />
            <span>Autenticación en 2 pasos (2FA)</span>
          </div>
          <span className="rounded-full border border-stone-300 bg-white px-2.5 py-0.5 text-[11px] font-medium text-stone-600">
            Preparado para Etapa 3
          </span>
        </div>
        <p className="text-xs text-stone-600">
          Aquí podrás vincular tu app de autenticación (Google Authenticator, Microsoft Authenticator o Authy) con
          código QR y 8 códigos de respaldo de un solo uso cuando activemos la Etapa 3.
        </p>
      </section>
    </div>
  );
}
