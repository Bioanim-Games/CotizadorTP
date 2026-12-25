import { ChevronDown, ChevronRight, Layers, Plus, RotateCcw } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox } from "@/components/ui/SearchableCombobox";
import type { PreviewBomLine } from "@/domain/bomPreviewMath";
import { InsumoLineRow } from "@/features/quoter/InsumoLineRow";
import type { BomOverrideInput, BomTemplate, CodeChangeLog, Material } from "@/types/domain";

interface QuickQuoteInsumosEditorProps {
  bomLines: PreviewBomLine[];
  hasOverrides: boolean;
  templateId: string | null;
  templates: BomTemplate[];
  hardwareMaterials: Material[];
  codeHistory?: CodeChangeLog[];
  taxRate: number;
  onChangeTemplate: (tplId: string | null) => void;
  onChangeLines: (lines: BomOverrideInput[] | null) => void;
}

export function QuickQuoteInsumosEditor({
  bomLines,
  hasOverrides,
  templateId,
  templates,
  hardwareMaterials,
  codeHistory,
  taxRate,
  onChangeTemplate,
  onChangeLines,
}: QuickQuoteInsumosEditorProps) {
  const [expanded, setExpanded] = useState(true);
  const [focusLineId, setFocusLineId] = useState<string | null>(null);
  const clearFocus = useCallback(() => setFocusLineId(null), []);

  const taxFactor = 1 + (taxRate > 0 ? taxRate : 0.16);

  const hwOptions = useMemo(
    () =>
      hardwareMaterials.map((hm) => ({
        value: hm.id,
        label: `${hm.internal_code} — ${hm.name}`,
        sublabel: hm.supplier_name
          ? `Proveedor: ${hm.supplier_name} · $${Number(hm.effective_price?.effective_base_unit_price ?? 0).toFixed(2)}/${hm.base_unit_of_measure}`
          : `$${Number(hm.effective_price?.effective_base_unit_price ?? 0).toFixed(2)}/${hm.base_unit_of_measure}`,
      })),
    [hardwareMaterials],
  );

  const tplOptions = useMemo(
    () => [
      { value: "", label: "Predeterminado del producto final" },
      ...templates.map((t) => ({ value: t.id, label: `${t.code} — ${t.name}` })),
    ],
    [templates],
  );

  function toOverrideArray(): BomOverrideInput[] {
    return bomLines.map((l) => ({
      localLineId: l.localLineId,
      material_id: l.material_id,
      custom_name: l.is_custom_item ? l.name : undefined,
      custom_unit: l.is_custom_item ? l.unit : undefined,
      quantity: l.quantity,
      manual_unit_price: l.manual_unit_price,
      is_manual_edit: l.is_manual_edit,
      is_blank_row: l.is_blank_row,
    }));
  }

  const totalNet = bomLines.reduce((sum, l) => sum + l.line_cost, 0);
  const totalConIva = totalNet * taxFactor;

  return (
    <div className="rounded-xl border border-stone-200 bg-white overflow-visible">
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-stone-100">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-900"
        >
          {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          <Layers className="h-4 w-4 text-stone-600" />
          <span>Plantilla de insumos ({bomLines.filter((l) => !l.is_blank_row).length})</span>
          <FieldHelpButton helpKey="lista_insumos" />
        </button>

        <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
          <span>
            Insumos neto: <strong>${totalNet.toFixed(2)}</strong>
          </span>
          <span className="text-emerald-800">
            c/IVA: <strong>${totalConIva.toFixed(2)}</strong>
          </span>
          {hasOverrides && (
            <button
              type="button"
              onClick={() => onChangeLines(null)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-600 hover:text-stone-900 underline"
            >
              <RotateCcw className="h-3 w-3" /> Restaurar plantilla
            </button>
          )}
        </div>
      </div>

      {expanded && (
        <div className="p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500">
              Ajusta cantidades, precios o agrega insumos antes de calcular; tus cambios se transfieren al
              convertir a cotización formal.
            </span>
            <div className="w-full sm:w-64">
              <SearchableCombobox
                value={templateId ?? ""}
                options={tplOptions}
                onChange={(val) => {
                  onChangeTemplate(val || null);
                  onChangeLines(null);
                }}
                placeholder="Paquete de insumos..."
                inputClassName="text-xs py-1.5"
              />
            </div>
          </div>

          <div className="rounded-lg border border-stone-200 overflow-visible">
            <div className="hidden sm:grid grid-cols-12 gap-1.5 px-2 py-1.5 bg-stone-100 border-b border-stone-200 text-[11px] font-semibold text-stone-700">
              <div className="col-span-4">Insumo (catálogo o escribe y Enter)</div>
              <div className="col-span-1 text-right">Cant.</div>
              <div className="col-span-1 text-center">Unid.</div>
              <div className="col-span-2 text-right">Unit. neto</div>
              <div className="col-span-2 text-right">Neto</div>
              <div className="col-span-1 text-right text-emerald-800">c/IVA</div>
              <div className="col-span-1 text-center" />
            </div>

            {bomLines.length === 0 ? (
              <div className="p-4 text-center text-xs text-stone-400">
                Esta selección no tiene insumos precargados. Haz clic en <strong>+ Agregar insumo</strong>.
              </div>
            ) : (
              bomLines.map((line, lIdx) => (
                <InsumoLineRow
                  key={line.localLineId}
                  line={line}
                  hwOptions={hwOptions}
                  taxRate={taxRate}
                  codeHistory={codeHistory}
                  readOnly={false}
                  autoFocusOnMount={focusLineId === line.localLineId}
                  onFocused={clearFocus}
                  onSelectMaterial={(matId, customName) => {
                    const next = toOverrideArray();
                    if (matId) {
                      next[lIdx] = {
                        ...next[lIdx],
                        material_id: matId,
                        custom_name: undefined,
                        custom_unit: undefined,
                        manual_unit_price: null,
                        is_manual_edit: true,
                        is_blank_row: false,
                      };
                    } else {
                      next[lIdx] = {
                        ...next[lIdx],
                        material_id: null,
                        custom_name: customName || "Insumo personalizado",
                        custom_unit: next[lIdx].custom_unit || "pza",
                        manual_unit_price: next[lIdx].manual_unit_price ?? 0,
                        is_manual_edit: true,
                        is_blank_row: false,
                      };
                    }
                    onChangeLines(next);
                  }}
                  onChangeQuantity={(qty) => {
                    const next = toOverrideArray();
                    next[lIdx] = { ...next[lIdx], quantity: qty, is_manual_edit: true };
                    onChangeLines(next);
                  }}
                  onChangeCustomUnit={(unit) => {
                    const next = toOverrideArray();
                    next[lIdx] = { ...next[lIdx], custom_unit: unit, is_manual_edit: true };
                    onChangeLines(next);
                  }}
                  onChangeManualUnitPrice={(price) => {
                    const next = toOverrideArray();
                    next[lIdx] = { ...next[lIdx], manual_unit_price: price, is_manual_edit: true };
                    onChangeLines(next);
                  }}
                  onRemove={() => {
                    const next = toOverrideArray().filter((_, i) => i !== lIdx);
                    onChangeLines(next);
                  }}
                />
              ))
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              const next = toOverrideArray();
              const newId = crypto.randomUUID();
              next.push({
                localLineId: newId,
                material_id: null,
                custom_name: "",
                custom_unit: "pza",
                quantity: 1,
                manual_unit_price: null,
                is_manual_edit: true,
                is_blank_row: true,
              });
              onChangeLines(next);
              setFocusLineId(newId);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100"
          >
            <Plus className="h-3.5 w-3.5" /> Agregar insumo
          </button>
        </div>
      )}
    </div>
  );
}
