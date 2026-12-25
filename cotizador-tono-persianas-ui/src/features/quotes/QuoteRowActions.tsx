import { Ban, FolderOpen, RotateCcw, Trash2, UserCheck } from "lucide-react";
import {
  canDeleteQuoteDraft,
  canManageQuoteDraft,
  canReassignQuoteDraft,
} from "@/domain/folioUtils";
import type { QuoteDraftRecord, UserProfile } from "@/types/domain";

interface QuoteRowActionsProps {
  draft: QuoteDraftRecord;
  user: UserProfile;
  isOnline: boolean;
  busy: boolean;
  onOpen: () => void;
  onReassign: () => void;
  onCancel: () => void;
  onRestore: () => void;
  onDelete: () => void;
}

export function QuoteRowActions({
  draft,
  user,
  isOnline,
  busy,
  onOpen,
  onReassign,
  onCancel,
  onRestore,
  onDelete,
}: QuoteRowActionsProps) {
  const canManage = canManageQuoteDraft(draft, user);
  const canReassign = canReassignQuoteDraft(draft, user) && isOnline;
  const canDelete = canDeleteQuoteDraft(draft, user) && (!draft.serverId || isOnline);
  const canCancel =
    canManage && isOnline && Boolean(draft.serverId) && (draft.status === "BORRADOR" || draft.status === "ENVIADA");
  const canRestore = canManage && isOnline && Boolean(draft.serverId) && draft.status === "CANCELADA";

  return (
    <div className="flex items-center justify-end gap-1">
      <button
        type="button"
        onClick={onOpen}
        title="Abrir cotización"
        className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-800 hover:bg-stone-100"
      >
        <FolderOpen className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Abrir</span>
      </button>

      {canReassign && (
        <button
          type="button"
          disabled={busy}
          onClick={onReassign}
          title="Reasignar propietario"
          className="rounded-lg border border-stone-300 bg-white p-1.5 text-stone-700 hover:bg-stone-100 disabled:opacity-50"
        >
          <UserCheck className="h-3.5 w-3.5" />
        </button>
      )}

      {canCancel && (
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          title="Cancelar cotización (reversible)"
          className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100 disabled:opacity-50"
        >
          <Ban className="h-3.5 w-3.5" />
        </button>
      )}

      {canRestore && (
        <button
          type="button"
          disabled={busy}
          onClick={onRestore}
          title="Revertir cancelación (reactivar)"
          className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Reactivar</span>
        </button>
      )}

      {canDelete && (
        <button
          type="button"
          disabled={busy}
          onClick={onDelete}
          title="Eliminar borrador"
          className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
