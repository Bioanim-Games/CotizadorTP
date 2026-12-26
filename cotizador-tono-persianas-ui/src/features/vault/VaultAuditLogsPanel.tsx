import { History, X } from "lucide-react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import type { VaultAuditLog, VaultUser } from "@/types/domain";

interface VaultAuditLogsPanelProps {
  logs: VaultAuditLog[];
  selectedUser: VaultUser | null;
  loading?: boolean;
  onClearUserFilter: () => void;
}

const EVENT_META: Record<string, { label: string; badgeClass: string }> = {
  VAULT_USER_CREATED: {
    label: "Usuario registrado",
    badgeClass: "bg-blue-50 text-blue-800 border-blue-200",
  },
  VAULT_USER_ENABLED: {
    label: "Usuario habilitado",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  VAULT_USER_DISABLED: {
    label: "Usuario deshabilitado",
    badgeClass: "bg-red-50 text-red-800 border-red-200",
  },
  VAULT_USER_UPDATED: {
    label: "Usuario editado",
    badgeClass: "bg-amber-50 text-amber-900 border-amber-200",
  },
  VAULT_USER_UNLOCKED: {
    label: "Cuenta desbloqueada",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  VAULT_UNLOCKED: {
    label: "Bóveda desbloqueada",
    badgeClass: "bg-stone-100 text-stone-700 border-stone-200",
  },
  VAULT_UNLOCK_FAILED: {
    label: "Intento fallido de acceso",
    badgeClass: "bg-red-100 text-red-900 border-red-300",
  },
  VAULT_INITIALIZED: {
    label: "Llave Maestra configurada",
    badgeClass: "bg-amber-100 text-amber-950 border-amber-300",
  },
  VAULT_MASTER_PASSWORD_ROTATED: {
    label: "Llave Maestra actualizada",
    badgeClass: "bg-amber-100 text-amber-950 border-amber-300",
  },
};

const LEGACY_FIELD_LABELS: Record<string, string> = {
  full_name: "Nombre",
  email: "Correo",
  role: "Rol",
  operator_code: "Código folio",
  is_active: "Estado",
  password_reset: "Contraseña",
  must_change_password: "Cambio obligatorio de contraseña",
};

interface FieldChangeRow {
  label: string;
  from?: string;
  to?: string;
}

function extractChangeLines(log: VaultAuditLog): string[] {
  const details = log.details_json ?? {};

  if (Array.isArray(details.field_changes) && details.field_changes.length > 0) {
    return (details.field_changes as FieldChangeRow[]).map((ch) =>
      ch.from !== undefined && ch.to !== undefined
        ? `${ch.label}: ${ch.from} → ${ch.to}`
        : `${ch.label}: ${ch.to ?? ""}`,
    );
  }

  if (log.event_type === "VAULT_USER_CREATED") {
    const parts: string[] = [];
    if (details.role_label || details.role) {
      parts.push(`Rol: ${String(details.role_label ?? details.role)}`);
    }
    if (details.operator_code) parts.push(`Código: ${String(details.operator_code)}`);
    if (parts.length > 0) return [parts.join(" · ")];
  }

  if (details.changes && typeof details.changes === "object") {
    return Object.entries(details.changes as Record<string, unknown>).map(([k, v]) => {
      const label = LEGACY_FIELD_LABELS[k] ?? k;
      if (k === "is_active") return `${label}: ${v ? "Habilitado" : "Deshabilitado"}`;
      if (k === "password_reset") return "Contraseña: Restablecida";
      return `${label}: ${String(v)}`;
    });
  }

  return [];
}

function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function VaultAuditLogsPanel({
  logs,
  selectedUser,
  loading = false,
  onClearUserFilter,
}: VaultAuditLogsPanelProps) {
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
          <History className="h-4 w-4 text-stone-700" />
          <span>Bitácora de actividad y cambios</span>
          <FieldHelpButton helpKey="boveda_bitacora" />
        </div>
        {selectedUser && (
          <button
            type="button"
            onClick={onClearUserFilter}
            className="inline-flex items-center gap-1 rounded-full bg-stone-100 border border-stone-300 px-2.5 py-0.5 text-[11px] font-medium text-stone-700 hover:bg-stone-200"
          >
            <span>Ver todos</span>
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {selectedUser && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-semibold">Historial de:</span> {selectedUser.full_name} (
            {selectedUser.email})
          </div>
          <div className="text-[11px] text-amber-900">
            <strong>Alta:</strong> {fmtDateTime(selectedUser.created_at)}
            {selectedUser.updated_at && (
              <>
                {" · "}
                <strong>Última edición:</strong> {fmtDateTime(selectedUser.updated_at)}
              </>
            )}
          </div>
        </div>
      )}

      <div className="max-h-72 overflow-y-auto divide-y divide-stone-100 text-xs pr-1">
        {loading ? (
          <div className="text-stone-400 py-5 text-center">Cargando historial...</div>
        ) : logs.length === 0 ? (
          <div className="text-stone-400 py-5 text-center">
            {selectedUser
              ? "Aún no hay cambios registrados en la bitácora para este usuario."
              : "Sin eventos registrados."}
          </div>
        ) : (
          logs.map((log) => {
            const meta = EVENT_META[log.event_type] ?? {
              label: log.event_type,
              badgeClass: "bg-stone-100 text-stone-700 border-stone-200",
            };
            const changeLines = extractChangeLines(log);
            const actorLabel = log.actor_name || "Llave Maestra";
            return (
              <div key={log.id} className="py-2.5 space-y-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    {log.target_name && (
                      <span className="font-medium text-stone-900">{log.target_name}</span>
                    )}
                  </div>
                  <span className="text-[10px] text-stone-400 shrink-0 tabular-nums">
                    {fmtDateTime(log.created_at)}
                  </span>
                </div>

                {changeLines.length > 0 && (
                  <ul className="pl-2 border-l-2 border-stone-200 space-y-0.5 text-[11px] text-stone-700">
                    {changeLines.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                )}

                <div className="text-[10px] text-stone-500">
                  Realizado por: <span className="font-medium text-stone-600">{actorLabel}</span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
