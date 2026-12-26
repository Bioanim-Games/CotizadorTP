import {
  ArrowUpDown,
  History,
  Pencil,
  Power,
  Search,
  Shield,
  Unlock,
  UserPlus,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import type { UserRole, VaultUser } from "@/types/domain";

const ROLE_LABELS: Record<UserRole, string> = {
  owner: "Dueño",
  admin: "Administrador",
  operator: "Operador",
};

type StatusFilter = "ALL" | "ENABLED" | "DISABLED";

interface VaultUsersTableSectionProps {
  users: VaultUser[];
  isOrderOutOfSync: boolean;
  busyUserId: string | null;
  selectedHistoryUserId: string | null;
  onSortNow: () => void;
  onOpenCreate: () => void;
  onOpenEdit: (user: VaultUser) => void;
  onToggleEnabled: (user: VaultUser, nextEnabled: boolean) => void;
  onUnlockAccount: (userId: string) => void;
  onViewHistory: (user: VaultUser) => void;
}

function normalizeSearch(text: string): string {
  return (text || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function fmtShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function VaultUsersTableSection({
  users,
  isOrderOutOfSync,
  busyUserId,
  selectedHistoryUserId,
  onSortNow,
  onOpenCreate,
  onOpenEdit,
  onToggleEnabled,
  onUnlockAccount,
  onViewHistory,
}: VaultUsersTableSectionProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const enabledCount = useMemo(() => users.filter((u) => u.is_active).length, [users]);
  const disabledCount = users.length - enabledCount;

  const filteredUsers = useMemo(() => {
    const q = normalizeSearch(search);
    return users.filter((u) => {
      if (statusFilter === "ENABLED" && !u.is_active) return false;
      if (statusFilter === "DISABLED" && u.is_active) return false;
      if (!q) return true;
      const haystack = normalizeSearch(
        `${u.full_name} ${u.email} ${u.operator_code} ${ROLE_LABELS[u.role]}`,
      );
      return haystack.includes(q);
    });
  }, [users, search, statusFilter]);

  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-stone-900 flex items-center gap-1.5">
            <span>Usuarios registrados ({users.length})</span>
            <FieldHelpButton helpKey="boveda_usuarios" />
          </h2>
          <p className="text-xs text-stone-500">
            Registra y administra Dueños, Administradores y Operadores directamente en la base de datos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSortNow}
            title="Ordenar colocando todos los usuarios habilitados arriba y deshabilitados abajo"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
              isOrderOutOfSync
                ? "border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100"
                : "border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
            }`}
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            <span>Ordenar</span>
            {isOrderOutOfSync && (
              <span className="h-1.5 w-1.5 rounded-full bg-amber-600" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={onOpenCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 text-white px-3.5 py-2 text-xs font-medium hover:bg-stone-800"
          >
            <UserPlus className="h-4 w-4" />
            <span>Registrar usuario</span>
          </button>
        </div>
      </div>

      {/* Search bar + Status filter pills */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-3.5 w-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, correo, código o rol..."
            className="w-full rounded-lg border border-stone-300 bg-white pl-8 pr-8 py-1.5 text-xs focus:border-stone-900 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
              aria-label="Limpiar búsqueda"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="inline-flex items-center rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-[11px] font-medium">
          {(
            [
              ["ALL", `Todos (${users.length})`],
              ["ENABLED", `Habilitados (${enabledCount})`],
              ["DISABLED", `Deshabilitados (${disabledCount})`],
            ] as Array<[StatusFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`rounded-md px-2.5 py-1 transition ${
                statusFilter === key
                  ? "bg-stone-900 text-white"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse">
          <thead>
            <tr className="border-b border-stone-200 text-stone-500">
              <th className="py-2 pr-3">Nombre / Correo / Alta</th>
              <th className="py-2 px-2">
                <span className="inline-flex items-center gap-1">
                  Rol <FieldHelpButton helpKey="boveda_roles" />
                </span>
              </th>
              <th className="py-2 px-2">
                <span className="inline-flex items-center gap-1">
                  Código <FieldHelpButton helpKey="boveda_codigo_folio" />
                </span>
              </th>
              <th className="py-2 px-2">
                <span className="inline-flex items-center gap-1">
                  Estado y seguridad <FieldHelpButton helpKey="boveda_estado_usuario" />
                </span>
              </th>
              <th className="py-2 pl-2 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-xs text-stone-400">
                  No se encontraron usuarios con ese criterio de búsqueda.
                </td>
              </tr>
            ) : (
              filteredUsers.map((u) => {
                const isLocked = Boolean(u.locked_until && new Date(u.locked_until) > new Date());
                const isOwner = u.role === "owner";
                const isBusy = busyUserId === u.id;
                const isSelectedHistory = selectedHistoryUserId === u.id;

                return (
                  <tr
                    key={u.id}
                    className={
                      isSelectedHistory
                        ? "bg-amber-50/50"
                        : u.is_active
                          ? "bg-white"
                          : "bg-stone-50/80"
                    }
                  >
                    <td className="py-2.5 pr-3">
                      <div
                        className={`font-semibold ${u.is_active ? "text-stone-900" : "text-stone-500"}`}
                      >
                        {u.full_name}
                      </div>
                      <div className="text-stone-500">{u.email}</div>
                      <div className="text-[10px] text-stone-400 mt-0.5">
                        Alta: {fmtShortDate(u.created_at)}
                      </div>
                    </td>

                    <td className="py-2.5 px-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium ${
                          isOwner
                            ? "bg-amber-50 text-amber-900 border-amber-300"
                            : u.is_active
                              ? "bg-stone-100 text-stone-800 border-stone-200"
                              : "bg-stone-100 text-stone-500 border-stone-200"
                        }`}
                      >
                        {isOwner && <Shield className="h-3 w-3 text-amber-700" />}
                        {ROLE_LABELS[u.role]}
                      </span>
                    </td>

                    <td
                      className={`py-2.5 px-2 font-mono font-semibold ${
                        u.is_active ? "text-stone-900" : "text-stone-500"
                      }`}
                    >
                      {u.operator_code}
                    </td>

                    <td className="py-2.5 px-2">
                      <div className="flex flex-wrap gap-1">
                        <span
                          className={`rounded-full px-2 py-0.5 border font-semibold ${
                            u.is_active
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : "bg-red-50 text-red-700 border-red-200"
                          }`}
                        >
                          {u.is_active ? "Habilitado" : "Deshabilitado"}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 border ${
                            u.has_password
                              ? "bg-stone-50 text-stone-700 border-stone-200"
                              : "bg-amber-50 text-amber-800 border-amber-200"
                          }`}
                        >
                          {u.has_password ? "Con contraseña" : "Sin contraseña"}
                        </span>
                        {isLocked && (
                          <span className="rounded-full px-2 py-0.5 bg-red-100 text-red-800 border border-red-300 font-semibold">
                            Bloqueado
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Actions cell ALWAYS 100% opaque & visibly enabled */}
                    <td className="py-2.5 pl-2 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {isLocked && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onUnlockAccount(u.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                          >
                            <Unlock className="h-3 w-3" /> Desbloquear
                          </button>
                        )}

                        {isOwner ? (
                          <span
                            title="El Dueño nunca puede ser deshabilitado"
                            className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50/70 px-2 py-1 text-[11px] font-medium text-amber-900"
                          >
                            <Shield className="h-3 w-3 text-amber-700" /> Protegido
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onToggleEnabled(u, !u.is_active)}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition disabled:opacity-50 ${
                              u.is_active
                                ? "border-red-200 bg-red-50 text-red-800 hover:bg-red-100"
                                : "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                            }`}
                          >
                            <Power className="h-3 w-3" />
                            <span>{u.is_active ? "Deshabilitar" : "Habilitar"}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onOpenEdit(u)}
                          className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2 py-1 text-[11px] font-medium text-stone-800 hover:bg-stone-100"
                        >
                          <Pencil className="h-3 w-3" /> Editar
                        </button>

                        <button
                          type="button"
                          onClick={() => onViewHistory(u)}
                          title="Ver fecha de alta e historial de cambios de este usuario"
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                            isSelectedHistory
                              ? "border-stone-900 bg-stone-900 text-white"
                              : "border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
                          }`}
                        >
                          <History className="h-3 w-3" /> Historial
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
