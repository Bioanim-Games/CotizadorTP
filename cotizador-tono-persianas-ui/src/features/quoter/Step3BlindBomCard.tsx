import { Layers, Plus, Wrench } from "lucide-react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox } from "@/components/ui/SearchableCombobox";
import type { PreviewBlindResult } from "@/domain/quoteMath";
import { InsumoLineRow } from "@/features/quoter/InsumoLineRow";
import type { BomOverrideInput, CodeChangeLog, DraftBlind } from "@/types/domain";

interface Step3BlindBomCardProps {
  blind: DraftBlind;
  index: number;
  preview?: PreviewBlindResult;
  markupMultiplier: number;
  taxRate: number;
  hwOptions: Array<{ value: string; label: string; sublabel?: string }>;
  tplOptions: Array<{ value: string; label: string }>;
  codeHistory?: CodeChangeLog[];
  isOnline: boolean;
  readOnly: boolean;
  focusLineId: string | null;
  onClearFocus: () => void;
  onSetFocusLineId: (id: string) => void;
  onChangeTemplate: (tplId: string | null) => void;
  onUpdateLines: (lines: BomOverrideInput[]) => void;
  onOpenSavePrompt: () => void;
  ensureManualLines: () => BomOverrideInput[];
}

export function Step3BlindBomCard({
  blind: b,
  index: idx,
  preview: prev,
  markupMultiplier,
  taxRate,
  hwOptions,
  tplOptions,
  codeHistory,
  isOnline,
  readOnly,
  focusLineId,
  onClearFocus,
  onSetFocusLineId,
  onChangeTemplate,
  onUpdateLines,
  onOpenSavePrompt,
  ensureManualLines,
}: Step3BlindBomCardProps) {
  const taxFactor = 1 + taxRate;
  const taxPct = Math.round(taxRate * 100);
  const fabricNet = prev?.fabricCost ?? 0;
  const hwNet = prev?.hardwareCost ?? 0;
  const clientNet = prev?.unitNetPrice ?? 0;
  const isService = Boolean(prev?.isServiceItem || b.is_service_item);
  const includeFabric = prev?.includeFabric ?? b.include_fabric !== false;
  const isCourtesy = Boolean(prev?.isCourtesy || b.is_courtesy);

  return (
    <div
      className={`rounded-xl border p-4 space-y-3 ${
        isService ? "border-amber-200 bg-amber-50/20" : "border-stone-200 bg-white"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold flex flex-wrap items-center gap-1.5">
          {isService ? <Wrench className="h-4 w-4 text-amber-700" /> : <Layers className="h-4 w-4" />}
          <span>
            {isService ? `Reparación #${idx + 1}` : `Persiana #${idx + 1}`} ·{" "}
            {prev?.productCodeSnapshot ?? "---"}
            {isService && b.custom_description?.trim() ? ` · ${b.custom_description.trim()}` : ""}{" "}
            ({b.room_label || "Sin ubicación"})
          </span>
          {!includeFabric && (
            <span className="rounded bg-stone-100 border border-stone-200 px-1.5 py-0.5 text-[10px] font-semibold text-stone-700">
              Solo insumos
            </span>
          )}
          {isCourtesy && (
            <span className="rounded bg-emerald-100 border border-emerald-300 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
              Cortesía ($0)
            </span>
          )}
        </div>
        {!readOnly && (
          <div className="w-full sm:w-72">
            <SearchableCombobox
              value={b.bom_template_id ?? ""}
              options={tplOptions}
              onChange={(val) => onChangeTemplate(val || null)}
              placeholder={isService ? "Plantilla de reparación" : "Paquete de insumos (opcional)"}
              inputClassName="text-xs py-1.5 bg-white"
            />
          </div>
        )}
      </div>

      {/* Summary Strip showing BOTH Net (sin IVA) and Con IVA */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs bg-stone-50 rounded-lg p-2.5 border border-stone-200/80">
        <div className="tabular-nums">
          <div className="text-[11px] text-stone-500">Costo tela</div>
          {includeFabric ? (
            <div>
              <strong className="text-stone-900">${fabricNet.toFixed(2)}</strong>{" "}
              <span className="text-stone-500">neto</span> ·{" "}
              <strong className="text-emerald-800">${(fabricNet * taxFactor).toFixed(2)}</strong>{" "}
              <span className="text-emerald-700">c/IVA</span>
            </div>
          ) : (
            <div className="text-stone-500">Sin tela ($0.00)</div>
          )}
        </div>
        <div className="tabular-nums">
          <div className="text-[11px] text-stone-500">Costo insumos</div>
          <div>
            <strong className="text-stone-900">${hwNet.toFixed(2)}</strong>{" "}
            <span className="text-stone-500">neto</span> ·{" "}
            <strong className="text-emerald-800">${(hwNet * taxFactor).toFixed(2)}</strong>{" "}
            <span className="text-emerald-700">c/IVA</span>
          </div>
        </div>
        <div className="tabular-nums">
          <div className="text-[11px] text-stone-500">
            Precio cliente ({markupMultiplier}×)
          </div>
          {isCourtesy ? (
            <div className="text-emerald-800 font-semibold">
              - (Cortesía $0 · Ref. ${(prev?.calculatedUnitNetPrice ?? 0).toFixed(2)})
            </div>
          ) : (
            <div>
              <strong className="text-stone-900">${clientNet.toFixed(2)}</strong>{" "}
              <span className="text-stone-500">neto</span> ·{" "}
              <strong className="text-emerald-800">${(clientNet * taxFactor).toFixed(2)}</strong>{" "}
              <span className="text-emerald-700">c/IVA ({taxPct}%)</span>
            </div>
          )}
        </div>
      </div>

      {/* Table Header for instant column traceability (with Net & Con IVA) */}
      <div className="rounded-lg border border-stone-200 bg-white overflow-visible">
        <div className="hidden sm:grid grid-cols-12 gap-1.5 px-2 py-1.5 bg-stone-100 border-b border-stone-200 text-[11px] font-semibold text-stone-700">
          <div className="col-span-4">Insumo (catálogo o escribe y Enter)</div>
          <div className="col-span-1 text-right">Cant.</div>
          <div className="col-span-1 text-center">Unid.</div>
          <div className="col-span-2 flex items-center justify-end gap-1">
            <span>Unit. neto</span>
            <FieldHelpButton helpKey="insumo_precio_manual" />
          </div>
          <div className="col-span-2 text-right">Neto</div>
          <div className="col-span-1 text-right text-emerald-800">c/IVA</div>
          <div className="col-span-1 text-center" />
        </div>

        {(prev?.bomLines ?? []).length === 0 ? (
          <div className="p-4 text-center text-xs text-stone-400">
            Sin insumos en esta partida. Haz clic en <strong>+ Agregar insumo</strong> para añadir uno.
          </div>
        ) : (
          (prev?.bomLines ?? []).map((line, lIdx) => (
            <InsumoLineRow
              key={line.localLineId}
              line={line}
              hwOptions={hwOptions}
              taxRate={taxRate}
              codeHistory={codeHistory}
              readOnly={readOnly}
              autoFocusOnMount={focusLineId === line.localLineId}
              onFocused={onClearFocus}
              onSelectMaterial={(matId, customName) => {
                const lines = ensureManualLines();
                if (matId) {
                  lines[lIdx] = {
                    ...lines[lIdx],
                    material_id: matId,
                    custom_name: undefined,
                    custom_unit: undefined,
                    manual_unit_price: null,
                    is_manual_edit: true,
                    is_blank_row: false,
                  };
                } else {
                  lines[lIdx] = {
                    ...lines[lIdx],
                    material_id: null,
                    custom_name: customName || "Insumo personalizado",
                    custom_unit: lines[lIdx].custom_unit || "pza",
                    manual_unit_price: lines[lIdx].manual_unit_price ?? 0,
                    is_manual_edit: true,
                    is_blank_row: false,
                  };
                }
                onUpdateLines(lines);
              }}
              onChangeQuantity={(qty) => {
                const lines = ensureManualLines();
                lines[lIdx] = { ...lines[lIdx], quantity: qty, is_manual_edit: true };
                onUpdateLines(lines);
              }}
              onChangeCustomUnit={(unit) => {
                const lines = ensureManualLines();
                lines[lIdx] = { ...lines[lIdx], custom_unit: unit, is_manual_edit: true };
                onUpdateLines(lines);
              }}
              onChangeManualUnitPrice={(price) => {
                const lines = ensureManualLines();
                lines[lIdx] = { ...lines[lIdx], manual_unit_price: price, is_manual_edit: true };
                onUpdateLines(lines);
              }}
              onRemove={() => {
                const lines = ensureManualLines().filter((_, i) => i !== lIdx);
                onUpdateLines(lines);
              }}
            />
          ))
        )}
      </div>

      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              const lines = ensureManualLines();
              const newId = crypto.randomUUID();
              lines.push({
                localLineId: newId,
                material_id: null,
                custom_name: "",
                custom_unit: "pza",
                quantity: 1,
                manual_unit_price: null,
                is_manual_edit: true,
                is_blank_row: true,
              });
              onUpdateLines(lines);
              onSetFocusLineId(newId);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100"
          >
            <Plus className="h-3.5 w-3.5" /> Agregar insumo
          </button>

          {prev?.bomDiverged && isOnline && (
            <button
              type="button"
              onClick={onOpenSavePrompt}
              className="rounded-lg bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1.5 text-xs font-semibold"
            >
              Guardar cambios en plantilla...
            </button>
          )}
        </div>
      )}
    </div>
  );
}
