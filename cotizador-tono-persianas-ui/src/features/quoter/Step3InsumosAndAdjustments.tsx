import { useCallback, useMemo, useState } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { isAdminOrOwner } from "@/domain/folioUtils";
import type { PreviewBlindResult } from "@/domain/quoteMath";
import { FinalAdjustmentsAccordion } from "@/features/quoter/FinalAdjustmentsAccordion";
import { Step3BlindBomCard } from "@/features/quoter/Step3BlindBomCard";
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

  const productTplOptions = useMemo(
    () => [
      { value: "", label: "Predeterminado del producto final" },
      ...templates
        .filter((t) => (t.catalog_kind ?? "PRODUCT") !== "SERVICE")
        .map((t) => ({ value: t.id, label: `${t.code} — ${t.name}` })),
    ],
    [templates],
  );

  const serviceTplOptions = useMemo(
    () => [
      { value: "", label: "Sin plantilla (solo insumos manuales)" },
      ...templates
        .filter((t) => t.catalog_kind === "SERVICE")
        .map((t) => ({ value: t.id, label: `${t.code} — ${t.name}` })),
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
    const isService = Boolean(previews[idx]?.isServiceItem || draft.blinds[idx]?.is_service_item);
    try {
      const created = await apiClient.createBomTemplate({
        code: customCode,
        name: customName,
        catalog_kind: isService ? "SERVICE" : "PRODUCT",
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
        <h3 className="text-sm font-semibold text-stone-900">
          Lista de Insumos por Persiana / Reparación
        </h3>
        <FieldHelpButton helpKey="lista_insumos" />
      </div>

      {msg && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
          {msg}
        </div>
      )}

      {draft.blinds.length === 0 && (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-5 text-center text-xs text-stone-500">
          Agrega al menos una persiana o reparación en <strong>1. Medidas y Tela</strong> para ver su lista de insumos.
        </div>
      )}

      {draft.blinds.map((b, idx) => {
        const isService = Boolean(previews[idx]?.isServiceItem || b.is_service_item);
        return (
          <Step3BlindBomCard
            key={b.localBlindId}
            blind={b}
            index={idx}
            preview={previews[idx]}
            markupMultiplier={draft.markup_multiplier}
            taxRate={taxRate}
            hwOptions={hwOptions}
            tplOptions={isService ? serviceTplOptions : productTplOptions}
            codeHistory={codeHistory}
            isOnline={isOnline}
            readOnly={readOnly}
            focusLineId={focusLineId}
            onClearFocus={clearFocusLine}
            onSetFocusLineId={setFocusLineId}
            onChangeTemplate={(tplId) =>
              onChange({
                blinds: draft.blinds.map((x, i) =>
                  i === idx ? { ...x, bom_template_id: tplId, bom_items_override: null } : x,
                ),
              })
            }
            onUpdateLines={(lines) => updateInsumosLines(idx, lines)}
            onOpenSavePrompt={() => {
              setCustomCode(isService ? "TMP-REP-PERSONALIZADA" : "TMP-SHEER-PERSONALIZADA");
              setPromptBlindIdx(idx);
            }}
            ensureManualLines={() => ensureManualLines(idx)}
          />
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
