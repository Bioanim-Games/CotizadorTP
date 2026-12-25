import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import { apiClient } from "@/services/apiClient";
import type { ImportPreview } from "@/types/domain";

interface MassUploaderTabProps {
  isOnline: boolean;
  onRefresh: () => Promise<void>;
}

export function MassUploaderTab({ isOnline, onRefresh }: MassUploaderTabProps) {
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [showPermanentModal, setShowPermanentModal] = useState(false);
  const [permanentChecked, setPermanentChecked] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleDownloadTemplate() {
    setError(null);
    try {
      const blob = await apiClient.downloadImportTemplate();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "Plantilla_Importacion_Tono_Persianas.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo descargar la plantilla.");
    }
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError(null);
    setResultMsg(null);
    setPreview(null);
    try {
      const data = await apiClient.previewImport(file);
      setPreview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo analizar el archivo.");
    } finally {
      setLoading(false);
      e.target.value = "";
    }
  }

  async function handleApply(applyUpdates: boolean, confirmPermanentOverride: boolean) {
    if (!preview) return;
    setApplying(true);
    setError(null);
    try {
      const res = await apiClient.applyImport({
        preview_session_id: preview.preview_session_id,
        apply_updates: applyUpdates,
        confirm_permanent_override: confirmPermanentOverride,
      });
      setResultMsg(res.message);
      setPreview(null);
      setShowPermanentModal(false);
      setPermanentChecked(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al aplicar la importación.");
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <FileSpreadsheet className="h-4 w-4" /> Carga masiva segura (Excel .xlsx / CSV)
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Compara primero sin modificar nada. Las compras de materiales siempre agregan líneas nuevas con ID único.
            </p>
          </div>
          <button
            type="button"
            disabled={!isOnline}
            onClick={() => void handleDownloadTemplate()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium hover:bg-stone-100 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> Descargar plantilla .xlsx
          </button>
        </div>

        <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-stone-300 bg-stone-50 p-6 cursor-pointer hover:border-stone-500 transition">
          <Upload className="h-6 w-6 text-stone-500 mb-1.5" />
          <span className="text-sm font-medium text-stone-800">
            {loading ? "Analizando archivo..." : "Seleccionar archivo .xlsx o .csv"}
          </span>
          <span className="text-xs text-stone-500 mt-0.5">Solo vista previa — no modifica la base de datos todavía</span>
          <input
            type="file"
            accept=".xlsx,.csv"
            disabled={!isOnline || loading}
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
        </label>
      </div>

      {resultMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 flex items-center gap-2 text-sm text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{resultMsg}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">{error}</div>
      )}

      {preview && (
        <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-sm">Resultado de comparación · {preview.filename}</h4>
            <button type="button" onClick={() => setPreview(null)} className="text-xs text-stone-500 underline">
              Descartar
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
            <SummaryPill label="Nuevos catálogo" value={preview.summary.new_catalog_count} tone="emerald" />
            <SummaryPill label="Nuevas compras" value={preview.summary.append_purchases_count} tone="emerald" />
            <SummaryPill label="Cambios detectados" value={preview.summary.changed_records_count} tone="amber" />
            <SummaryPill label="Sin cambios" value={preview.summary.unchanged_count} tone="stone" />
            <SummaryPill label="Errores" value={preview.summary.invalid_count} tone="red" />
          </div>

          {preview.warning_message && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 font-medium">
              ⚠️ {preview.warning_message}
            </div>
          )}

          {preview.changes.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-stone-700">
                Cambios detectados ({preview.changes.length}) — revisa antes de decidir si deseas actualizar:
              </div>
              <div className="max-h-56 overflow-y-auto space-y-2 border border-stone-200 rounded-lg p-2.5 bg-stone-50">
                {preview.changes.map((chg) => (
                  <div key={chg.change_id} className="rounded-lg bg-white border border-stone-200 p-2.5 text-xs">
                    <div className="font-semibold text-stone-900">
                      {chg.record_label} <span className="text-stone-400">({chg.sheet}, fila {chg.row_number})</span>
                    </div>
                    <ul className="mt-1 space-y-0.5 text-stone-700">
                      {chg.diffs.map((d) => (
                        <li key={d.field}>
                          <span className="font-mono">{d.field}</span>:{" "}
                          <span className="line-through text-red-700">{d.old_value ?? "(vacío)"}</span> →{" "}
                          <span className="font-semibold text-emerald-800">{d.new_value ?? "(vacío)"}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}

          {preview.invalid_rows.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 space-y-1">
              <div className="font-semibold">Filas con error ({preview.invalid_rows.length}):</div>
              {preview.invalid_rows.map((inv, idx) => (
                <div key={idx}>
                  {inv.sheet} fila {inv.row_number}: {inv.reason}
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              disabled={applying}
              onClick={() => void handleApply(false, false)}
              className="rounded-lg bg-stone-900 text-white px-4 py-2 text-xs font-semibold hover:bg-stone-800 disabled:opacity-50"
            >
              {applying
                ? "Aplicando..."
                : `Agregar solo registros nuevos (${preview.summary.new_catalog_count + preview.summary.append_purchases_count})`}
            </button>

            {preview.changes.length > 0 && (
              <button
                type="button"
                disabled={applying}
                onClick={() => {
                  setPermanentChecked(false);
                  setShowPermanentModal(true);
                }}
                className="rounded-lg border border-red-300 bg-red-50 text-red-900 px-4 py-2 text-xs font-semibold hover:bg-red-100 disabled:opacity-50"
              >
                Agregar nuevos y actualizar {preview.changes.length} cambio(s)...
              </button>
            )}
          </div>
        </div>
      )}

      {showPermanentModal && preview && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-red-300 p-5 space-y-4 shadow-xl">
            <div className="flex items-start gap-2.5 text-red-800">
              <AlertTriangle className="h-6 w-6 shrink-0 text-red-600 mt-0.5" />
              <div>
                <h3 className="font-bold text-base">⚠️ ADVERTENCIA DE CAMBIO PERMANENTE</h3>
                <p className="text-xs text-stone-700 mt-1">
                  Esta acción sobrescribirá permanentemente los valores anteriores de{" "}
                  <strong>{preview.changes.length} registro(s)</strong> en la base de datos. Esta operación no se puede deshacer.
                </p>
              </div>
            </div>

            <label className="flex items-start gap-2 text-xs text-stone-800 cursor-pointer">
              <input
                type="checkbox"
                checked={permanentChecked}
                onChange={(e) => setPermanentChecked(e.target.checked)}
                className="mt-0.5"
              />
              <span>Confirmo que revisé los cambios listados y deseo sobrescribir permanentemente los valores anteriores.</span>
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPermanentModal(false)}
                className="rounded-lg border border-stone-300 px-3.5 py-2 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!permanentChecked || applying}
                onClick={() => void handleApply(true, true)}
                className="rounded-lg bg-red-700 text-white px-4 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {applying ? "Actualizando..." : "Confirmar actualización permanente"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryPill({ label, value, tone }: { label: string; value: number; tone: "emerald" | "amber" | "stone" | "red" }) {
  const map = {
    emerald: "bg-emerald-50 border-emerald-200 text-emerald-900",
    amber: "bg-amber-50 border-amber-200 text-amber-900",
    stone: "bg-stone-50 border-stone-200 text-stone-700",
    red: "bg-red-50 border-red-200 text-red-900",
  };
  return (
    <div className={`rounded-lg border p-2.5 ${map[tone]}`}>
      <div className="text-[11px]">{label}</div>
      <div className="text-xl font-bold">{value}</div>
    </div>
  );
}
