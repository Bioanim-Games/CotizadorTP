import { AlertTriangle, Trash2, X } from "lucide-react";

interface DeleteDraftConfirmModalProps {
  open: boolean;
  folioLabel: string;
  clientName: string;
  isOnServer: boolean;
  busy: boolean;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

export function DeleteDraftConfirmModal({
  open,
  folioLabel,
  clientName,
  isOnServer,
  busy,
  onConfirm,
  onClose,
}: DeleteDraftConfirmModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 space-y-4 shadow-xl border border-red-200">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 text-red-900">
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold">Eliminar borrador permanentemente</h3>
              <p className="text-xs text-stone-600 mt-1">
                Se eliminará <strong>{folioLabel}</strong> ({clientName || "Sin cliente"})
                {isOnServer ? " tanto del servidor como de este dispositivo." : " de este dispositivo."}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-stone-400 hover:text-stone-700">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs text-stone-500">
          Esta acción no se puede deshacer. Solo se pueden eliminar borradores que nunca hayan sido
          marcados como enviados.
        </p>

        <div className="flex justify-end gap-2 pt-1">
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
            disabled={busy}
            onClick={() => void onConfirm()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 text-white px-4 py-2 text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {busy ? "Eliminando..." : "Sí, eliminar borrador"}
          </button>
        </div>
      </div>
    </div>
  );
}
