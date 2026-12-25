import { UserCheck, X } from "lucide-react";
import { useMemo, useState } from "react";
import { SearchableCombobox } from "@/components/ui/SearchableCombobox";
import type { UserProfile } from "@/types/domain";

interface QuoteReassignModalProps {
  open: boolean;
  folioLabel: string;
  currentOwnerId: string | null;
  users: UserProfile[];
  busy: boolean;
  onConfirm: (newOwnerId: string) => Promise<void>;
  onClose: () => void;
}

const ROLE_LABEL: Record<string, string> = {
  owner: "Dueño",
  admin: "Administrador",
  operator: "Operador",
};

export function QuoteReassignModal({
  open,
  folioLabel,
  currentOwnerId,
  users,
  busy,
  onConfirm,
  onClose,
}: QuoteReassignModalProps) {
  const [selectedUserId, setSelectedUserId] = useState(currentOwnerId ?? "");

  const options = useMemo(
    () =>
      users
        .filter((u) => u.is_active)
        .map((u) => ({
          value: u.id,
          label: u.full_name,
          sublabel: u.email,
          badge: ROLE_LABEL[u.role] ?? u.role,
          badgeTone: (u.role === "owner" ? "emerald" : u.role === "admin" ? "blue" : "stone") as
            | "emerald"
            | "blue"
            | "stone",
        })),
    [users],
  );

  if (!open) return null;

  const effectiveId = selectedUserId || currentOwnerId || "";

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 space-y-4 shadow-xl border border-stone-200">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-stone-800 shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-stone-900">Reasignar propietario</h3>
              <p className="text-xs text-stone-500 font-mono">{folioLabel}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-stone-400 hover:text-stone-700">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs text-stone-600">
          El nuevo propietario podrá editar y administrar esta cotización. Todos los demás usuarios
          seguirán pudiendo consultarla y clonarla, pero no modificarla ni eliminarla.
        </p>

        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">
            Seleccionar nuevo propietario
          </label>
          <SearchableCombobox
            value={effectiveId}
            options={options}
            onChange={(val) => setSelectedUserId(val)}
            placeholder="Buscar usuario por nombre o correo..."
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg border border-stone-300 px-3.5 py-2 text-xs font-medium hover:bg-stone-100"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy || !effectiveId || effectiveId === currentOwnerId}
            onClick={() => void onConfirm(effectiveId)}
            className="rounded-lg bg-stone-900 text-white px-4 py-2 text-xs font-semibold hover:bg-stone-800 disabled:opacity-50"
          >
            {busy ? "Reasignando..." : "Guardar propietario"}
          </button>
        </div>
      </div>
    </div>
  );
}
