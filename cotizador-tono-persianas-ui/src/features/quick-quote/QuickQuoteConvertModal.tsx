import { AlertTriangle, FilePlus2, Lock, PlusCircle } from "lucide-react";
import type { QuoteDestinationKind } from "@/domain/quickQuoteTransfer";
import type { QuoteDraftRecord } from "@/types/domain";

interface QuickQuoteConvertModalProps {
  destination: QuoteDestinationKind | null;
  activeDraft: QuoteDraftRecord;
  itemCount: number;
  onAppendToCurrent: () => void;
  onCreateNew: () => void;
  onClose: () => void;
}

export function QuickQuoteConvertModal({
  destination,
  activeDraft,
  itemCount,
  onAppendToCurrent,
  onCreateNew,
  onClose,
}: QuickQuoteConvertModalProps) {
  if (!destination || destination === "CLEAN_NEW") return null;

  const blindWord = itemCount === 1 ? "persiana" : "persianas";
  const existingCount = activeDraft.blinds.length;
  const existingWord = existingCount === 1 ? "persiana" : "persianas";
  const folioLabel = activeDraft.folioDisplay || "Borrador sin folio";
  const clientLabel = activeDraft.client_name_snapshot.trim() || "Cliente sin nombre";

  if (destination === "BLOCKED_READONLY") {
    let reasonText =
      "La cotización abierta actualmente en el Cotizador pertenece a otro vendedor y es de solo lectura.";
    if (activeDraft.status === "VENDIDA") {
      reasonText =
        "La cotización abierta actualmente en el Cotizador ya está marcada como VENDIDA y es inmutable; no se puede modificar.";
    } else if (activeDraft.status === "CANCELADA") {
      reasonText =
        "La cotización abierta actualmente en el Cotizador está CANCELADA y es de solo lectura.";
    }

    return (
      <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 p-5 space-y-4 shadow-xl">
          <div className="flex items-start gap-2.5">
            <div className="rounded-lg bg-red-50 border border-red-200 p-2 text-red-700 shrink-0">
              <Lock className="h-4 w-4" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-sm text-stone-900">
                La cotización actual no se puede modificar
              </h3>
              <p className="text-xs text-stone-600">{reasonText}</p>
            </div>
          </div>

          <div className="rounded-lg bg-stone-50 border border-stone-200 px-3 py-2 text-xs text-stone-700">
            <div>
              <strong>Cotización abierta:</strong> {folioLabel} ({activeDraft.status})
            </div>
            <div className="text-stone-500">
              {clientLabel} · {existingCount} {existingWord}
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={onCreateNew}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-stone-900 text-white py-2.5 px-3 text-xs font-semibold hover:bg-stone-800"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Crear nueva cotización con {itemCount} {blindWord}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-lg border border-stone-300 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (destination === "SENT_WARNING") {
    return (
      <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white border border-amber-300 p-5 space-y-4 shadow-xl">
          <div className="flex items-start gap-2.5">
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-2 text-amber-700 shrink-0">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-sm text-amber-950">
                Estás por modificar una cotización ya ENVIADA al cliente
              </h3>
              <p className="text-xs text-stone-600">
                La cotización abierta en el Cotizador ya fue enviada al cliente. ¿Deseas agregar estas{" "}
                <strong>
                  {itemCount} {blindWord}
                </strong>{" "}
                a esa cotización o prefieres iniciar una cotización nueva?
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-amber-50/70 border border-amber-200 px-3 py-2 text-xs text-amber-950">
            <div>
              <strong>Cotización ENVIADA:</strong> {folioLabel}
            </div>
            <div className="text-amber-800">
              {clientLabel} · {existingCount} {existingWord} actualmente
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={onCreateNew}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-stone-900 text-white py-2.5 px-3 text-xs font-semibold hover:bg-stone-800"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Crear una nueva cotización (recomendado)
            </button>
            <button
              type="button"
              onClick={onAppendToCurrent}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-400 bg-amber-50 text-amber-950 py-2.5 px-3 text-xs font-semibold hover:bg-amber-100"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Sí, agregar a esta cotización ENVIADA
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-lg border border-stone-300 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>
    );
  }

  // DRAFT_DIRTY
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 p-5 space-y-4 shadow-xl">
        <div className="space-y-1">
          <h3 className="font-bold text-sm text-stone-900">
            ¿Dónde deseas agregar {itemCount === 1 ? "esta persiana" : `estas ${itemCount} persianas`}?
          </h3>
          <p className="text-xs text-stone-600">
            Tienes una cotización en borrador abierta en el Cotizador. Puedes anexar{" "}
            {itemCount === 1 ? "la opción seleccionada" : `las ${itemCount} opciones seleccionadas`} o
            crear una cotización nueva.
          </p>
        </div>

        <div className="rounded-lg bg-stone-50 border border-stone-200 px-3 py-2 text-xs text-stone-700">
          <div>
            <strong>Borrador activo:</strong> {folioLabel}
          </div>
          <div className="text-stone-500">
            {clientLabel} · {existingCount} {existingWord} actualmente
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={onAppendToCurrent}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-stone-900 text-white py-2.5 px-3 text-xs font-semibold hover:bg-stone-800"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Agregar a la cotización actual
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white text-stone-900 py-2.5 px-3 text-xs font-semibold hover:bg-stone-50"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            Guardar borrador actual y crear nueva cotización
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-lg border border-stone-200 py-2 text-xs font-medium text-stone-600 hover:bg-stone-50"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
