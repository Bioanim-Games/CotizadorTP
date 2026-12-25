import { AlertTriangle, Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { CodeRenameHint } from "@/components/ui/CodeRenameHint";
import { SearchableCombobox, type ComboboxOption } from "@/components/ui/SearchableCombobox";
import type { PreviewBomLine } from "@/domain/bomPreviewMath";
import type { CodeChangeLog } from "@/types/domain";

interface InsumoLineRowProps {
  line: PreviewBomLine;
  hwOptions: ComboboxOption[];
  taxRate: number;
  codeHistory?: CodeChangeLog[];
  readOnly: boolean;
  autoFocusOnMount?: boolean;
  onFocused?: () => void;
  onSelectMaterial: (materialId: string | null, customName?: string) => void;
  onChangeQuantity: (qty: number) => void;
  onChangeCustomUnit: (unit: string) => void;
  onChangeManualUnitPrice: (price: number | null) => void;
  onRemove: () => void;
}

export function InsumoLineRow({
  line,
  hwOptions,
  taxRate,
  codeHistory,
  readOnly,
  autoFocusOnMount = false,
  onFocused,
  onSelectMaterial,
  onChangeQuantity,
  onChangeCustomUnit,
  onChangeManualUnitPrice,
  onRemove,
}: InsumoLineRowProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!autoFocusOnMount) return;
    requestAnimationFrame(() => {
      rowRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => {
        inputRef.current?.focus();
        onFocused?.();
      }, 150);
    });
  }, [autoFocusOnMount, onFocused]);

  const isBlank = Boolean(line.is_blank_row);
  const isManualPrice = !isBlank && !line.is_custom_item && line.manual_unit_price !== null;
  const comboboxValue = isBlank ? "" : line.is_custom_item ? line.name : (line.material_id ?? "");
  const taxFactor = 1 + (taxRate > 0 ? taxRate : 0.16);
  const lineCostConIva = line.line_cost * taxFactor;

  return (
    <div
      ref={rowRef}
      className="odd:bg-white even:bg-stone-50/90 hover:bg-amber-50/40 border-b border-stone-200/80 px-2 py-2 transition"
    >
      {/* Top aligned input grid (all boxes on exact same horizontal line) */}
      <div className="grid grid-cols-12 gap-1.5 items-start text-xs">
        <div className="col-span-12 sm:col-span-4">
          {!readOnly ? (
            <SearchableCombobox
              inputRef={inputRef}
              value={comboboxValue}
              options={hwOptions}
              allowCustomValue
              customValuePrefix="Agregar manual (Enter):"
              placeholder="Buscar insumo o escribir y presionar Enter..."
              onChange={(val, matched) => {
                if (matched) {
                  onSelectMaterial(matched.value);
                } else if (val.trim()) {
                  onSelectMaterial(null, val.trim());
                }
              }}
              inputClassName="h-8 text-xs py-1"
            />
          ) : (
            <div className="min-h-8 flex flex-wrap items-center gap-1.5 font-mono font-semibold text-stone-900">
              <span>{line.is_custom_item ? line.name : `${line.internal_code} — ${line.name}`}</span>
              {!line.is_custom_item && (
                <CodeRenameHint code={line.internal_code} history={codeHistory} entityType="MATERIAL" />
              )}
            </div>
          )}
        </div>

        <div className="col-span-3 sm:col-span-1">
          <input
            type="number"
            step="0.1"
            min="0.01"
            disabled={readOnly}
            value={isBlank ? "" : line.quantity}
            placeholder="1"
            onChange={(e) => onChangeQuantity(Math.max(0.01, Number(e.target.value) || 0.01))}
            className="w-full h-8 rounded-lg border border-stone-300 bg-white px-1.5 text-right text-xs tabular-nums disabled:bg-stone-100"
          />
        </div>

        <div className="col-span-2 sm:col-span-1">
          {(line.is_custom_item || isBlank) && !readOnly ? (
            <input
              value={isBlank ? "" : line.unit}
              onChange={(e) => onChangeCustomUnit(e.target.value)}
              placeholder="pza"
              className="w-full h-8 rounded-lg border border-stone-300 bg-white px-1 text-center text-xs"
            />
          ) : (
            <div className="h-8 flex items-center justify-center text-stone-500 font-medium">
              {line.unit}
            </div>
          )}
        </div>

        <div className="col-span-4 sm:col-span-2">
          <input
            type="number"
            step="0.01"
            min="0"
            disabled={readOnly}
            placeholder={
              isBlank
                ? "0.00"
                : line.is_custom_item
                  ? "0.00"
                  : line.auto_unit_price.toFixed(2)
            }
            value={
              isBlank
                ? (line.manual_unit_price ?? "")
                : line.is_custom_item
                  ? (line.manual_unit_price ?? "")
                  : line.manual_unit_price !== null
                    ? line.manual_unit_price
                    : ""
            }
            onChange={(e) => {
              const raw = e.target.value.trim();
              if (raw === "") {
                onChangeManualUnitPrice(null);
              } else {
                const parsed = Number(raw);
                if (!Number.isNaN(parsed) && parsed >= 0) {
                  onChangeManualUnitPrice(parsed);
                }
              }
            }}
            className={`w-full h-8 rounded-lg border px-2 text-right text-xs tabular-nums disabled:bg-stone-100 ${
              isManualPrice
                ? "border-amber-400 bg-amber-50 font-semibold text-amber-950"
                : "border-stone-300 bg-white"
            }`}
          />
        </div>

        <div className="col-span-4 sm:col-span-2 h-8 flex items-center justify-end font-semibold text-stone-900 tabular-nums">
          ${line.line_cost.toFixed(2)}
        </div>

        <div className="col-span-4 sm:col-span-1 h-8 flex items-center justify-end font-semibold text-emerald-800 tabular-nums">
          ${lineCostConIva.toFixed(2)}
        </div>

        <div className="col-span-1 h-8 flex items-center justify-center">
          {!readOnly && (
            <button
              type="button"
              onClick={onRemove}
              title="Quitar insumo"
              className="p-1 text-red-600 hover:bg-red-50 rounded"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Dedicated lower status/label sub-row: pushes next line evenly with zero input misalignment */}
      {!isBlank && (line.is_custom_item || isManualPrice || line.stale_price_warning) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px]">
          {line.is_custom_item && (
            <span className="inline-flex items-center rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 font-semibold text-blue-800">
              Insumo agregado manualmente
            </span>
          )}
          {isManualPrice && (
            <span className="inline-flex items-center rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 font-semibold text-amber-900">
              Modificado manualmente (borra el precio para retomar el automático: ${line.auto_unit_price.toFixed(2)}/{line.unit})
            </span>
          )}
          {!line.is_custom_item && !isManualPrice && line.stale_price_warning && (
            <span className="inline-flex items-center gap-1 font-semibold text-red-700">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span>&gt;6 meses sin compra</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
