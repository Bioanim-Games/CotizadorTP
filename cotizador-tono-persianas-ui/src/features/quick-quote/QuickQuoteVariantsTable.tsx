import { AlertTriangle, ArrowRight, Eye, Minus, Plus, RotateCcw, RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { quickQuoteVariantKey } from "@/domain/fabricCodeBuilder";
import type { QuickQuoteResult, QuickQuoteVariant } from "@/types/domain";

interface QuickQuoteVariantsTableProps {
  result: QuickQuoteResult;
  productCode?: string | null;
  productName?: string | null;
  selectedKeys: Set<string>;
  manualLienzosByKey: Record<string, number>;
  allowRotation: boolean;
  globalRotationBusy: boolean;
  recalculatingKeys: Set<string>;
  onToggleKey: (variantKey: string) => void;
  onToggleAll: () => void;
  onToggleGlobalRotation: (nextAllow: boolean) => void;
  onToggleRowRotation: (variant: QuickQuoteVariant, nextAllow: boolean) => void;
  onChangeRowLienzos: (variant: QuickQuoteVariant, nextLienzos: number | null) => void;
  onOpenClientModal: () => void;
  onConvertSelected: () => void;
  onConvertSingle: (variant: QuickQuoteVariant) => void;
}

function fmtMoney(raw: string | number): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return "0.00";
  return num.toLocaleString("es-MX", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function QuickQuoteVariantsTable({
  result,
  productCode,
  productName,
  selectedKeys,
  manualLienzosByKey,
  allowRotation,
  globalRotationBusy,
  recalculatingKeys,
  onToggleKey,
  onToggleAll,
  onToggleGlobalRotation,
  onToggleRowRotation,
  onChangeRowLienzos,
  onOpenClientModal,
  onConvertSelected,
  onConvertSingle,
}: QuickQuoteVariantsTableProps) {
  const [draftInputs, setDraftInputs] = useState<Record<string, string>>({});
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  const totalCount = result.variants.length;
  const selectedCount = result.variants.filter((v) => selectedKeys.has(quickQuoteVariantKey(v))).length;
  const allSelected = totalCount > 0 && selectedCount === totalCount;
  const someSelected = selectedCount > 0 && selectedCount < totalCount;
  const anyCanRotate = result.variants.some((v) => Boolean(v.can_rotate));

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  function clearDraftInput(vKey: string) {
    setDraftInputs((prev) => {
      if (!(vKey in prev)) return prev;
      const next = { ...prev };
      delete next[vKey];
      return next;
    });
  }

  function commitDraftInput(variant: QuickQuoteVariant, currentLienzos: number) {
    const vKey = quickQuoteVariantKey(variant);
    const raw = draftInputs[vKey];
    clearDraftInput(vKey);
    if (raw === undefined) return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    const parsed = Number(trimmed);
    if (!Number.isInteger(parsed) || parsed < 1) return;
    if (parsed !== currentLienzos) {
      onChangeRowLienzos(variant, parsed);
    }
  }

  return (
    <div className="rounded-2xl border border-stone-900 bg-white p-4 sm:p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-sm font-semibold text-stone-900">
            Estimación aproximada por modelo ({totalCount}{" "}
            {totalCount === 1 ? "variación" : "variaciones"})
          </h2>
          <p className="text-xs text-stone-500">
            Precios estimados de referencia con {result.tax_label} ({Math.round(Number(result.tax_rate) * 100)}%) —
            sujetos a confirmación de medidas exactas y visita técnica.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {anyCanRotate && (
            <label
              title="Permite girar 90° las telas rotables cuando el ancho del rollo cubre el alto efectivo"
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-2 text-xs font-medium text-stone-800 cursor-pointer select-none hover:bg-stone-100"
            >
              <input
                type="checkbox"
                checked={allowRotation}
                disabled={globalRotationBusy}
                onChange={(e) => onToggleGlobalRotation(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-stone-300 accent-sky-700 cursor-pointer"
              />
              <RotateCw className="h-3.5 w-3.5 text-sky-700" />
              <span>Permitir rotación</span>
            </label>
          )}

          <button
            type="button"
            onClick={onOpenClientModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white text-stone-900 py-2 px-3 text-xs font-semibold hover:bg-stone-100 transition"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>
              Vista Cliente{selectedCount > 0 ? ` (${selectedCount})` : ""}
            </span>
          </button>

          <button
            type="button"
            disabled={selectedCount === 0 || globalRotationBusy}
            onClick={onConvertSelected}
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 text-white py-2 px-3.5 text-xs font-semibold hover:bg-stone-800 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            <span>Cotizar seleccionadas ({selectedCount})</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
        <strong>Aviso:</strong> Estos importes son únicamente una <strong>estimación preliminar</strong> y no
        constituyen el precio final definitivo hasta generar la Cotización Formal. Puedes ajustar los{" "}
        <strong>lienzos</strong> o la <strong>rotación</strong> directo en cada fila para recalcular al instante.
      </div>

      <div className={`overflow-x-auto rounded-xl border border-stone-200 ${globalRotationBusy ? "opacity-60" : ""}`}>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50 text-left text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              <th className="py-2.5 pl-2.5 pr-1 w-8 text-center">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={allSelected}
                  onChange={onToggleAll}
                  aria-label="Seleccionar todas las variaciones"
                  title={allSelected ? "Deseleccionar todas" : "Seleccionar todas"}
                  className="h-4 w-4 rounded border-stone-300 accent-stone-900 cursor-pointer align-middle"
                />
              </th>
              <th className="py-2.5 px-3 min-w-[240px]">Modelo / Color / Tela</th>
              <th className="py-2.5 px-2 w-32 text-right">Rollo / Lienzos</th>
              <th className="py-2.5 px-2.5 w-32 text-right">Costo int.</th>
              <th className="py-2.5 px-2.5 w-32 text-right">Estimado c/{result.tax_label}</th>
              <th className="py-2.5 px-2.5 w-24 text-right">Subtotal neto</th>
              <th className="py-2.5 px-2.5 w-20 text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {result.variants.map((v, i) => {
              const vKey = quickQuoteVariantKey(v);
              const rollCm = Number(v.roll_width_cm);
              const rollLabel = Number.isFinite(rollCm) && rollCm > 0 ? `${(rollCm / 100).toFixed(2)} m` : "—";
              const lienzosCount = v.applied_lienzos ?? 1;
              const isManualEdited = manualLienzosByKey[vKey] !== undefined;
              const canToggleRot = Boolean(v.can_rotate) && !isManualEdited;
              const isRotated = Boolean(v.is_rotated) && !isManualEdited;
              const isBusy = globalRotationBusy || recalculatingKeys.has(vKey);
              const isChecked = selectedKeys.has(vKey);
              const inputValue = draftInputs[vKey] ?? String(lienzosCount);

              return (
                <tr
                  key={`${vKey}-${i}`}
                  className={`hover:bg-stone-50/80 transition ${
                    isChecked ? "bg-stone-50" : ""
                  } ${isBusy ? "opacity-60" : ""}`}
                >
                  <td className="py-2.5 pl-2.5 pr-1 align-middle text-center">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => onToggleKey(vKey)}
                      aria-label={`Seleccionar ${v.model} ${v.color_variant ?? ""}`}
                      className="h-4 w-4 rounded border-stone-300 accent-stone-900 cursor-pointer align-middle"
                    />
                  </td>
                  <td className="py-2.5 px-3 align-middle min-w-[240px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {productCode && (
                        <span className="font-mono text-[11px] font-bold bg-stone-100 px-1.5 py-0.5 rounded">
                          {productCode}
                        </span>
                      )}
                      <span className="font-semibold text-stone-900">{v.model}</span>
                      {v.color_variant && (
                        <span className="rounded bg-stone-100 border border-stone-200 px-1.5 py-0.5 text-[10px] font-semibold text-stone-700">
                          {v.color_variant}
                        </span>
                      )}
                      {v.stale_price_warning && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] rounded bg-red-50 border border-red-200 px-1.5 py-0.5 text-red-700 font-semibold whitespace-nowrap">
                          <AlertTriangle className="h-2.5 w-2.5" /> &gt;6m sin compra
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-stone-500 mt-0.5 leading-snug">
                      {[productName, v.fabric_sku].filter(Boolean).join(" · ")}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 align-middle text-right tabular-nums text-stone-700">
                    <div className="flex flex-col items-end gap-1">
                      <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                        <span className="font-medium">{rollLabel}</span>
                        {canToggleRot && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onToggleRowRotation(v, !isRotated)}
                            title={
                              isRotated
                                ? "Rotación activa en este color (clic para desactivar)"
                                : "Esta tela permite rotación vertical (clic para activar)"
                            }
                            className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition disabled:opacity-40 ${
                              isRotated
                                ? "bg-sky-50 border-sky-300 text-sky-800 hover:bg-sky-100"
                                : "bg-stone-50 border-stone-300 text-stone-600 hover:bg-stone-100"
                            }`}
                          >
                            <RotateCw className="h-2.5 w-2.5" />
                            <span>{isRotated ? "Rotada" : "Sin rotar"}</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-0.5 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isBusy || lienzosCount <= 1}
                          onClick={() => {
                            clearDraftInput(vKey);
                            onChangeRowLienzos(v, Math.max(1, lienzosCount - 1));
                          }}
                          aria-label={`Restar lienzo a ${v.model} ${v.color_variant ?? ""}`}
                          className="h-5 w-5 inline-flex items-center justify-center rounded border border-stone-300 bg-white hover:bg-stone-100 disabled:opacity-40"
                        >
                          <Minus className="h-2.5 w-2.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          disabled={isBusy}
                          value={inputValue}
                          onChange={(e) =>
                            setDraftInputs((prev) => ({ ...prev, [vKey]: e.target.value }))
                          }
                          onBlur={() => commitDraftInput(v, lienzosCount)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              commitDraftInput(v, lienzosCount);
                            }
                          }}
                          aria-label={`Lienzos para ${v.model} ${v.color_variant ?? ""}`}
                          className={`w-9 h-5 rounded border text-center text-[11px] font-semibold tabular-nums ${
                            isManualEdited
                              ? "border-amber-400 bg-amber-50 text-amber-950"
                              : "border-stone-300 bg-white text-stone-800"
                          }`}
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            clearDraftInput(vKey);
                            onChangeRowLienzos(v, lienzosCount + 1);
                          }}
                          aria-label={`Sumar lienzo a ${v.model} ${v.color_variant ?? ""}`}
                          className="h-5 w-5 inline-flex items-center justify-center rounded border border-stone-300 bg-white hover:bg-stone-100 disabled:opacity-40"
                        >
                          <Plus className="h-2.5 w-2.5" />
                        </button>
                        <span
                          title={lienzosCount === 1 ? "1 lienzo" : `${lienzosCount} lienzos`}
                          className="text-[10px] text-stone-500 pl-0.5"
                        >
                          {lienzosCount === 1 ? "lzo" : "lzos"}
                        </span>
                      </div>

                      {isManualEdited && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            clearDraftInput(vKey);
                            onChangeRowLienzos(v, null);
                          }}
                          className="inline-flex items-center gap-0.5 text-[10px] font-medium text-amber-800 hover:text-amber-950 underline"
                        >
                          <RotateCcw className="h-2.5 w-2.5" /> Auto
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-2.5 align-middle text-right tabular-nums whitespace-nowrap text-stone-600">
                    <div>Tela: ${fmtMoney(v.fabric_cost)}</div>
                    <div>Ins.: ${fmtMoney(v.hardware_cost)}</div>
                  </td>
                  <td className="py-2.5 px-2.5 align-middle text-right tabular-nums whitespace-nowrap">
                    <div className="text-sm font-bold text-stone-900">
                      ${fmtMoney(v.unit_total_with_tax)}{" "}
                      <span className="text-[10px] font-semibold text-stone-500">
                        {result.currency_suffix}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-2.5 align-middle text-right tabular-nums whitespace-nowrap text-stone-600">
                    ${fmtMoney(v.unit_net_price)}
                  </td>
                  <td className="py-2.5 px-2.5 align-middle text-right whitespace-nowrap">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onConvertSingle(v)}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white hover:bg-stone-900 hover:text-white px-2 py-1 text-[11px] font-semibold transition disabled:opacity-40"
                    >
                      Cotizar <ArrowRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {result.warnings.length > 0 && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3 space-y-1 text-xs text-red-800">
          {result.warnings.map((w, i) => (
            <div key={i} className="flex items-start gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
