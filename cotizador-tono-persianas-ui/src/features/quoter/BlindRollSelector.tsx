import { AlertTriangle, Lightbulb, RotateCcw } from "lucide-react";
import { useMemo } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox } from "@/components/ui/SearchableCombobox";
import { getMaterialRollWidths } from "@/domain/clothSkuResolver";
import type { PreviewBlindResult } from "@/domain/quoteMath";
import type { DraftBlind } from "@/types/domain";

interface BlindRollSelectorProps {
  blind: DraftBlind;
  preview: PreviewBlindResult;
  readOnly: boolean;
  onUpdate: (patch: Partial<DraftBlind>) => void;
}

export function BlindRollSelector({
  blind: b,
  preview: prev,
  readOnly,
  onUpdate,
}: BlindRollSelectorProps) {
  const rollOptions = useMemo(() => {
    const seen = new Set<string>();
    const list = [...prev.availableRolls];
    if (prev.material && !list.some((m) => m.id === prev.material!.id)) {
      list.unshift(prev.material);
    }
    return list
      .filter((m) => {
        if (seen.has(m.id)) return false;
        seen.add(m.id);
        return true;
      })
      .map((m) => {
        const widths = getMaterialRollWidths(m);
        const wText = widths.length > 0 ? `${widths.join(" / ")} cm` : "Ancho N/D";
        const price = Number(m.effective_price?.effective_base_unit_price ?? 0);
        const isRec = prev.recommendedMaterial?.id === m.id;
        return {
          value: m.id,
          label: `${m.internal_code} (${wText})`,
          sublabel: `${m.name} · $${price.toFixed(2)}/${m.base_unit_of_measure}`,
          badge: isRec ? "Recomendado" : undefined,
          badgeTone: isRec ? ("emerald" as const) : undefined,
        };
      });
  }, [prev.availableRolls, prev.material, prev.recommendedMaterial]);

  const isUsingDifferentRoll =
    Boolean(b.manual_material_override) &&
    Boolean(prev.recommendedMaterial) &&
    prev.material?.id !== prev.recommendedMaterial?.id;

  return (
    <div className="rounded-lg bg-stone-50 border border-stone-200 p-3 text-xs space-y-2.5">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
        <div className="md:col-span-6">
          <label className="flex items-center gap-1 text-[11px] font-medium text-stone-700 mb-1">
            <span>Rollo seleccionado</span>
            <FieldHelpButton helpKey="rollo_seleccionado" />
          </label>
          {!readOnly && rollOptions.length > 1 ? (
            <SearchableCombobox
              value={prev.material?.id ?? ""}
              options={rollOptions}
              onChange={(val) => {
                if (!val) return;
                const isRec = prev.recommendedMaterial?.id === val;
                onUpdate({
                  material_id: isRec ? "" : val,
                  manual_material_override: !isRec,
                });
              }}
              placeholder="Elegir ancho de rollo en este color..."
              inputClassName="text-xs py-1.5 font-mono"
            />
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 py-1">
              <span className="font-mono font-semibold text-stone-900">
                {prev.material?.internal_code ?? "Sin rollo compatible"}
                {prev.material ? ` (${prev.selectedRollWidthCm} cm)` : ""}
              </span>
              {prev.material && (
                <span className="rounded bg-stone-200/80 px-1.5 py-0.5 text-[10px] font-medium text-stone-700">
                  Único ancho en este color
                </span>
              )}
            </div>
          )}
        </div>

        <div className="md:col-span-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-stone-700 pb-1">
          <span>
            Efectivo: <strong>{prev.effectiveWidthCm} × {prev.effectiveDropCm} cm</strong>
          </span>
          <span>
            {prev.isRotated ? "Rotada verticalmente" : `${prev.appliedLienzos} lienzo(s)`} ·{" "}
            <strong>{prev.fabricLinearMeters} m</strong>
          </span>
          <span>
            Precio neto:{" "}
            <strong>${prev.unitNetPrice.toLocaleString("es-MX", { minimumFractionDigits: 2 })}</strong>
          </span>
        </div>
      </div>

      {isUsingDifferentRoll && prev.recommendedMaterial && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-amber-900 space-y-1.5">
          <div className="flex items-start gap-1.5 font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
            <span>
              {prev.rollOverrideWarning ||
                "Estás usando un rollo distinto al recomendado automáticamente."}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-amber-200/80">
            <span className="text-[11px]">
              Rollo recomendado:{" "}
              <strong className="font-mono">{prev.recommendedMaterial.internal_code}</strong>{" "}
              {prev.recommendedRollWidthCm ? `(${prev.recommendedRollWidthCm} cm)` : ""}
            </span>
            {!readOnly && (
              <button
                type="button"
                onClick={() => onUpdate({ material_id: "", manual_material_override: false })}
                className="inline-flex items-center gap-1 rounded-md bg-amber-900 text-white px-2.5 py-1 text-[11px] font-semibold hover:bg-amber-800"
              >
                <RotateCcw className="h-3 w-3" /> Usar rollo recomendado
              </button>
            )}
          </div>
        </div>
      )}

      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-stone-200">
          <label className="text-[11px] text-stone-600 flex items-center gap-1">
            <span>Ajuste manual de lienzos:</span>
            <FieldHelpButton helpKey="lienzos" />
          </label>
          <input
            type="number"
            min="1"
            placeholder={String(prev.calculatedLienzos)}
            value={b.manual_lienzos ?? ""}
            onChange={(e) =>
              onUpdate({ manual_lienzos: e.target.value ? Number(e.target.value) : null })
            }
            className="w-16 rounded border border-stone-300 bg-white px-2 py-1 text-xs"
          />
          {b.manual_lienzos !== null && (
            <input
              value={b.lienzo_override_reason}
              onChange={(e) => onUpdate({ lienzo_override_reason: e.target.value })}
              placeholder="Motivo del cambio de lienzos"
              className="flex-1 min-w-40 rounded border border-amber-400 bg-white px-2 py-1 text-xs"
            />
          )}
        </div>
      )}

      {prev.stalePriceWarning && (
        <div className="rounded-lg border border-red-300 bg-red-50 px-2.5 py-2 text-red-800 font-semibold flex items-start gap-1.5">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
          <span>
            {prev.staleWarningMessage ||
              ">6 meses sin compra para esta tela/medida (se usa el último precio registrado)."}
          </span>
        </div>
      )}

      {prev.siblingSizeSuggestion && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-amber-900 flex items-start gap-1.5">
          <Lightbulb className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
          <span>{prev.siblingSizeSuggestion.suggestion_message}</span>
        </div>
      )}

      {prev.validationErrors.map((err, i) => (
        <div key={i} className="text-red-700 font-semibold flex items-center gap-1.5">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{err}</span>
        </div>
      ))}
      {prev.warnings.map((w, i) => (
        <div key={i} className="text-amber-800 font-medium flex items-start gap-1.5">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{w}</span>
        </div>
      ))}
    </div>
  );
}
