import { AlertTriangle, Ban, Lock, RotateCcw } from "lucide-react";

interface QuoterStatusBannersProps {
  isSold: boolean;
  isCancelled: boolean;
  isForeignLocked: boolean;
  ownerName: string;
  hasManualOverrides: boolean;
  canRestoreCancelled: boolean;
  busy: boolean;
  notice: string | null;
  error: string | null;
  onRestoreCancelled: () => void;
}

export function QuoterStatusBanners({
  isSold,
  isCancelled,
  isForeignLocked,
  ownerName,
  hasManualOverrides,
  canRestoreCancelled,
  busy,
  notice,
  error,
  onRestoreCancelled,
}: QuoterStatusBannersProps) {
  return (
    <>
      {isSold && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <Lock className="h-4 w-4 shrink-0" />
          <span>Cotización en estado VENDIDA (Solo lectura). Para crear una nueva versión, usa Clonar.</span>
        </div>
      )}

      {isCancelled && (
        <div className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Ban className="h-4 w-4 shrink-0 text-red-600" />
            <span>Cotización CANCELADA. Puedes revertir la cancelación para retomarla en cualquier momento.</span>
          </div>
          {canRestoreCancelled && (
            <button
              type="button"
              disabled={busy}
              onClick={onRestoreCancelled}
              className="inline-flex items-center gap-1 rounded-lg bg-red-700 text-white px-3 py-1 text-xs font-semibold hover:bg-red-800"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Revertir cancelación
            </button>
          )}
        </div>
      )}

      {isForeignLocked && (
        <div className="rounded-xl border border-stone-300 bg-stone-100 px-3.5 py-2.5 text-xs font-medium text-stone-800 flex items-center gap-2">
          <Lock className="h-4 w-4 shrink-0 text-stone-600" />
          <span>
            Cotización asignada a <strong>{ownerName || "otro usuario"}</strong>. Solo el propietario actual,
            el Dueño o un Administrador puede modificarla o eliminarla. Puedes consultarla, descargar su PDF o clonarla.
          </span>
        </div>
      )}

      {hasManualOverrides && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
          <span>Cotización con modificaciones manuales</span>
        </div>
      )}

      {notice && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
          {error}
        </div>
      )}
    </>
  );
}
