import { AlertTriangle } from "lucide-react";

export type NewQuoteModalMode = "NONE" | "ASK_SAVE" | "CONFIRM_DELETE";

interface NewQuoteGuardModalProps {
  mode: NewQuoteModalMode;
  onSaveDraftAndNew: () => void;
  onRequestDiscard: () => void;
  onBackToAskSave: () => void;
  onPermanentDiscardAndNew: () => void;
  onClose: () => void;
}

export function NewQuoteGuardModal({
  mode,
  onSaveDraftAndNew,
  onRequestDiscard,
  onBackToAskSave,
  onPermanentDiscardAndNew,
  onClose,
}: NewQuoteGuardModalProps) {
  if (mode === "NONE") return null;

  if (mode === "ASK_SAVE") {
    return (
      <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 p-5 space-y-3 shadow-xl">
          <h3 className="font-bold text-sm text-stone-900">
            ¿Guardar la cotización actual como borrador?
          </h3>
          <p className="text-xs text-stone-600">
            Tienes cambios en esta cotización. Elige si deseas guardarla como borrador antes de abrir una nueva.
          </p>
          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={onSaveDraftAndNew}
              className="w-full rounded-lg bg-stone-900 text-white py-2 text-xs font-semibold"
            >
              Guardar como borrador y crear nueva
            </button>
            <button
              type="button"
              onClick={onRequestDiscard}
              className="w-full rounded-lg border border-red-300 bg-red-50 text-red-900 py-2 text-xs font-semibold"
            >
              No guardar (descartar cambios)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-lg border border-stone-300 py-2 text-xs font-medium"
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-red-300 p-5 space-y-3 shadow-xl">
        <div className="flex items-start gap-2 text-red-800">
          <AlertTriangle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
          <div>
            <h3 className="font-bold text-sm">⚠️ ADVERTENCIA PERMANENTE</h3>
            <p className="text-xs text-stone-700 mt-1">
              Todos los cambios realizados en esta cotización se eliminarán permanentemente y no se podrán recuperar. ¿Deseas continuar?
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onBackToAskSave}
            className="rounded-lg border border-stone-300 px-3.5 py-2 text-xs font-medium"
          >
            Volver
          </button>
          <button
            type="button"
            onClick={onPermanentDiscardAndNew}
            className="rounded-lg bg-red-700 text-white px-4 py-2 text-xs font-semibold"
          >
            Sí, eliminar permanentemente
          </button>
        </div>
      </div>
    </div>
  );
}
