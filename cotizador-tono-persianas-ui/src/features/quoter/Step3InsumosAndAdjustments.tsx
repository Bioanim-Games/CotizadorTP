import { Layers, Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox } from "@/components/ui/SearchableCombobox";
import { isAdminOrOwner } from "@/domain/folioUtils";
import type { PreviewBlindResult } from "@/domain/quoteMath";
import { FinalAdjustmentsAccordion } from "@/features/quoter/FinalAdjustmentsAccordion";
import { InsumoLineRow } from "@/features/quoter/InsumoLineRow";
import { apiClient } from "@/services/apiClient";
import type {
  BomOverrideInput,
  BomTemplate,
  CodeChangeLog,
  Material,
  QuoteDraftRecord,
  UserProfile,
} from "@/types/domain";

interface Step3InsumosAndAdjustmentsProps {
  draft: QuoteDraftRecord;
  previews: PreviewBlindResult[];
  hardwareMaterials: Material[];
  templates: BomTemplate[];
  codeHistory?: CodeChangeLog[];
  user: UserProfile;
  isOnline: boolean;
  readOnly: boolean;
  onChange: (patch: Partial<QuoteDraftRecord>) => void;
  onRefreshBundle: () => Promise<void>;
}

export function Step3InsumosAndAdjustments({
  draft,
  previews,
  hardwareMaterials,
  templates,
  codeHistory,
  user,
  isOnline,
  readOnly,
  onChange,
  onRefreshBundle,
}: Step3InsumosAndAdjustmentsProps) {
  const [promptBlindIdx, setPromptBlindIdx] = useState<number | null>(null);
  const [customCode, setCustomCode] = useState("TMP-SHEER-PERSONALIZADA");
  const [customName, setCustomName] = useState("Variante personalizada");
  const [focusLineId, setFocusLineId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const taxRate = draft.tax_rate > 0 ? draft.tax_rate : 0.16;
  const taxFactor = 1 + taxRate;
  const taxPct = Math.round(taxRate * 100);

  const clearFocusLine = useCallback(() => setFocusLineId(null), []);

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

  function ensureManualLines(idx: number): BomOverrideInput[] {
    const blind = draft.blinds[idx];
    if (blind.bom_items_override) return [...blind.bom_items_override];
    const prev = previews[idx];
    return (prev?.bomLines ?? []).map((l) => ({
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

  function updateInsumosLines(idx: number, lines: BomOverrideInput[]) {
    const next = draft.blinds.map((b, i) => (i === idx ? { ...b, bom_items_override: lines } : b));
    onChange({ blinds: next });
  }

  async function handleSaveVariant(idx: number) {
    const lines = ensureManualLines(idx).filter((l) => Boolean(l.material_id));
    try {
      const created = await apiClient.createBomTemplate({
        code: customCode,
        name: customName,
        is_master: false,
        parent_template_id: draft.blinds[idx].bom_template_id,
        items: lines.map((l, i) => ({
          material_id: l.material_id,
          calc_rule: "FIXED",
          quantity_factor: l.quantity,
          sort_order: i,
        })),
      });
      setMsg(`Variante ${created.code} guardada en el catálogo maestro.`);
      setPromptBlindIdx(null);
      await onRefreshBundle();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "No se pudo guardar la variante.");
    }
  }

  async function handleUpdateMaster(idx: number) {
    const tplId = draft.blinds[idx].bom_template_id;
    if (!tplId) return;
    const lines = ensureManualLines(idx).filter((l) => Boolean(l.material_id));
    try {
      await apiClient.updateBomTemplate(tplId, {
        items: lines.map((l, i) => ({
          material_id: l.material_id,
          calc_rule: "FIXED",
          quantity_factor: l.quantity,
          sort_order: i,
        })),
      });
      setMsg("Plantilla maestra actualizada.");
      setPromptBlindIdx(null);
      await onRefreshBundle();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "No se pudo actualizar la plantilla.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5">
        <h3 className="text-sm font-semibold text-stone-900">Lista de Insumos por Persiana</h3>
        <FieldHelpButton helpKey="lista_insumos" />
      </div>

      {msg && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
          {msg}
        </div>
      )}

      {draft.blinds.length === 0 && (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-5 text-center text-xs text-stone-500">
          Agrega al menos una persiana en <strong>1. Medidas y Tela</strong> para ver su lista de insumos.
        </div>
      )}

      {draft.blinds.map((b, idx) => {
        const prev = previews[idx];
        const fabricNet = prev?.fabricCost ?? 0;
        const hwNet = prev?.hardwareCost ?? 0;
        const clientNet = prev?.unitNetPrice ?? 0;

        return (
          <div key={b.localBlindId} className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold flex items-center gap-1.5">
                <Layers className="h-4 w-4" />
                <span>
                  Persiana #{idx + 1} · {prev?.productCodeSnapshot ?? "---"} ({b.room_label || "Sin ubicación"})
                </span>
              </div>
              {!readOnly && (
                <div className="w-full sm:w-72">
                  <SearchableCombobox
                    value={b.bom_template_id ?? ""}
                    options={tplOptions}
                    onChange={(val) =>
                      onChange({
                        blinds: draft.blinds.map((x, i) =>
                          i === idx ? { ...x, bom_template_id: val || null, bom_items_override: null } : x,
                        ),
                      })
                    }
                    placeholder="Paquete de insumos (opcional)"
                    inputClassName="text-xs py-1.5"
                  />
                </div>
              )}
            </div>

            {/* Summary Strip showing BOTH Net (sin IVA) and Con IVA */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs bg-stone-50 rounded-lg p-2.5 border border-stone-200/80">
              <div className="tabular-nums">
                <div className="text-[11px] text-stone-500">Costo tela</div>
                <div>
                  <strong className="text-stone-900">${fabricNet.toFixed(2)}</strong>{" "}
                  <span className="text-stone-500">neto</span> ·{" "}
                  <strong className="text-emerald-800">${(fabricNet * taxFactor).toFixed(2)}</strong>{" "}
                  <span className="text-emerald-700">c/IVA</span>
                </div>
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
                  Precio cliente ({draft.markup_multiplier}×)
                </div>
                <div>
                  <strong className="text-stone-900">${clientNet.toFixed(2)}</strong>{" "}
                  <span className="text-stone-500">neto</span> ·{" "}
                  <strong className="text-emerald-800">${(clientNet * taxFactor).toFixed(2)}</strong>{" "}
                  <span className="text-emerald-700">c/IVA ({taxPct}%)</span>
                </div>
              </div>
            </div>

            {/* Table Header for instant column traceability (with Net & Con IVA) */}
            <div className="rounded-lg border border-stone-200 overflow-visible">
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
                  Sin insumos en esta persiana. Haz clic en <strong>+ Agregar insumo</strong> para añadir uno.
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
                    onFocused={clearFocusLine}
                    onSelectMaterial={(matId, customName) => {
                      const lines = ensureManualLines(idx);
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
                      updateInsumosLines(idx, lines);
                    }}
                    onChangeQuantity={(qty) => {
                      const lines = ensureManualLines(idx);
                      lines[lIdx] = { ...lines[lIdx], quantity: qty, is_manual_edit: true };
                      updateInsumosLines(idx, lines);
                    }}
                    onChangeCustomUnit={(unit) => {
                      const lines = ensureManualLines(idx);
                      lines[lIdx] = { ...lines[lIdx], custom_unit: unit, is_manual_edit: true };
                      updateInsumosLines(idx, lines);
                    }}
                    onChangeManualUnitPrice={(price) => {
                      const lines = ensureManualLines(idx);
                      lines[lIdx] = { ...lines[lIdx], manual_unit_price: price, is_manual_edit: true };
                      updateInsumosLines(idx, lines);
                    }}
                    onRemove={() => {
                      const lines = ensureManualLines(idx).filter((_, i) => i !== lIdx);
                      updateInsumosLines(idx, lines);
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
                    const lines = ensureManualLines(idx);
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
                    updateInsumosLines(idx, lines);
                    setFocusLineId(newId);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100"
                >
                  <Plus className="h-3.5 w-3.5" /> Agregar insumo
                </button>

                {prev?.bomDiverged && isOnline && (
                  <button
                    type="button"
                    onClick={() => setPromptBlindIdx(idx)}
                    className="rounded-lg bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1.5 text-xs font-semibold"
                  >
                    Guardar cambios en plantilla...
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}

      <FinalAdjustmentsAccordion draft={draft} readOnly={readOnly} onChange={onChange} />

      {promptBlindIdx !== null && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 space-y-3 shadow-xl">
            <h3 className="font-semibold text-sm">Cambios detectados en la lista de insumos</h3>
            <p className="text-xs text-stone-600">
              Puedes aplicar estos cambios solo en esta cotización, actualizar la plantilla maestra o guardar una variante personalizada (solo insumos de catálogo).
            </p>
            <div className="space-y-2">
              <input
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                placeholder="TMP-SHEER-PERSONALIZADA"
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-mono"
              />
              <input
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Nombre de la variante"
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => void handleSaveVariant(promptBlindIdx)}
                className="w-full rounded-lg bg-stone-900 text-white py-2 text-xs font-semibold"
              >
                Guardar variante personalizada ({customCode})
              </button>
              {isAdminOrOwner(user) && draft.blinds[promptBlindIdx]?.bom_template_id && (
                <button
                  type="button"
                  onClick={() => void handleUpdateMaster(promptBlindIdx)}
                  className="w-full rounded-lg border border-amber-400 bg-amber-50 text-amber-900 py-2 text-xs font-semibold"
                >
                  Actualizar plantilla maestra
                </button>
              )}
              <button
                type="button"
                onClick={() => setPromptBlindIdx(null)}
                className="w-full rounded-lg border border-stone-300 py-2 text-xs font-medium"
              >
                Solo en esta cotización
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
