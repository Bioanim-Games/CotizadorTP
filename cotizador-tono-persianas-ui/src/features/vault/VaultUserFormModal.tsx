import { X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { vaultApiClient } from "@/services/vaultApiClient";
import type { UserRole, VaultUser } from "@/types/domain";

interface VaultUserFormModalProps {
  vaultToken: string;
  editingUser: VaultUser | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function VaultUserFormModal({
  vaultToken,
  editingUser,
  onClose,
  onSaved,
}: VaultUserFormModalProps) {
  const [fullName, setFullName] = useState(editingUser?.full_name ?? "");
  const [email, setEmail] = useState(editingUser?.email ?? "");
  const [role, setRole] = useState<UserRole>(editingUser?.role ?? "operator");
  const [operatorCode, setOperatorCode] = useState(editingUser?.operator_code ?? "");
  const [password, setPassword] = useState("");
  const [mustChangePassword, setMustChangePassword] = useState(
    editingUser ? editingUser.must_change_password : false,
  );
  const [isActive, setIsActive] = useState(editingUser ? editingUser.is_active : true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isOwnerProtected = editingUser?.role === "owner" || role === "owner";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!editingUser && password.length < 8) {
      setError("La contraseña inicial debe tener al menos 8 caracteres.");
      return;
    }
    if (editingUser && password && password.length < 8) {
      setError("La nueva contraseña debe tener al menos 8 caracteres.");
      return;
    }

    setSaving(true);
    try {
      if (editingUser) {
        await vaultApiClient.updateUser(vaultToken, editingUser.id, {
          full_name: fullName.trim(),
          email: email.trim(),
          role,
          operator_code: operatorCode.trim().toUpperCase(),
          is_active: isOwnerProtected ? true : isActive,
          new_password: password || undefined,
          must_change_password: mustChangePassword,
        });
      } else {
        await vaultApiClient.createUser(vaultToken, {
          full_name: fullName.trim(),
          email: email.trim(),
          role,
          operator_code: operatorCode.trim().toUpperCase(),
          password,
          must_change_password: mustChangePassword,
        });
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el usuario.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white shadow-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-lg font-semibold text-stone-900">
            {editingUser ? "Editar usuario" : "Registrar nuevo usuario"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Nombre completo</label>
            <input
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ej. Toño Pérez"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Correo electrónico</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nombre@tonopersianas.mx"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
                <span>Rol</span>
                <FieldHelpButton helpKey="boveda_roles" />
              </label>
              <select
                value={role}
                onChange={(e) => {
                  const nextRole = e.target.value as UserRole;
                  setRole(nextRole);
                  if (nextRole === "owner") setIsActive(true);
                }}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm bg-white"
              >
                <option value="owner">Dueño</option>
                <option value="admin">Administrador</option>
                <option value="operator">Operador</option>
              </select>
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
                <span>Código folio (2–4 letras)</span>
                <FieldHelpButton helpKey="boveda_codigo_folio" />
              </label>
              <input
                required
                minLength={2}
                maxLength={4}
                value={operatorCode}
                onChange={(e) => setOperatorCode(e.target.value.toUpperCase())}
                placeholder="Ej. AP, AD, OP"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono uppercase"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              {editingUser
                ? "Nueva contraseña (dejar vacío para mantener la actual)"
                : "Contraseña inicial (mín. 8 caracteres)"}
            </label>
            <input
              type="password"
              required={!editingUser}
              minLength={editingUser ? undefined : 8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={mustChangePassword}
                onChange={(e) => setMustChangePassword(e.target.checked)}
              />
              <span>Pedir cambio de contraseña en su próximo inicio de sesión (Etapa 2)</span>
            </label>
            {editingUser &&
              (isOwnerProtected ? (
                <div className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-900">
                  El usuario con rol <strong>Dueño</strong> siempre permanece <strong>habilitado</strong> y no
                  puede deshabilitarse.
                </div>
              ) : (
                <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                  />
                  <span>Usuario habilitado</span>
                </label>
              ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-stone-300 px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-stone-900 text-white px-4 py-2 text-xs font-medium hover:bg-stone-800 disabled:opacity-50"
            >
              {saving ? "Guardando..." : editingUser ? "Guardar cambios" : "Registrar usuario"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
