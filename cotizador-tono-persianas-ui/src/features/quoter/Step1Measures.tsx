import { Gift, Plus, Trash2, Wrench } from "lucide-react";
import { useMemo } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import type { PreviewBlindResult } from "@/domain/quoteMath";
import {
  BlindMeasureCard,
  getModelColors,
  getProductModels,
} from "@/features/quoter/BlindMeasureCard";
import { RepairServiceCard } from "@/features/quoter/RepairServiceCard";
import type {
  BomTemplate,
  BusinessSettings,
  DraftBlind,
  DraftServiceItem,
  FinalProduct,
  Material,
  QuoteDraftRecord,
} from "@/types/domain";

interface Step1MeasuresProps {
  draft: QuoteDraftRecord;
  products: FinalProduct[];
  materials: Material[];
  templates: BomTemplate[];
  settings: BusinessSettings | null;
  previews: PreviewBlindResult[];
  defaultClearance: number;
  readOnly: boolean;
  onChange: (patch: Partial<QuoteDraftRecord>) => void;
}

const ROOM_SUGGESTIONS = [
  "SALA",
  "COMEDOR",
  "RECÁMARA PRINCIPAL",
  "RECÁMARA 2",
  "RECÁMARA 3",
  "ESTUDIO",
  "COCINA",
  "PA-SALA",
  "PB-COMEDOR",
  "CUARTO DE TV",
];

export function Step1Measures({
  draft,
  products,
  materials,
  templates,
  settings,
  previews,
  defaultClearance,
  readOnly,
  onChange,
}: Step1MeasuresProps) {
  const activeProducts = useMemo(() => products.filter((p) => p.is_active), [products]);
  const realProducts = useMemo(
    () => activeProducts.filter((p) => (p.catalog_kind ?? "PRODUCT") !== "SERVICE"),
    [activeProducts],
  );
  const serviceProducts = useMemo(
    () => activeProducts.filter((p) => p.catalog_kind === "SERVICE"),
    [activeProducts],
  );
  const productTemplates = useMemo(
    () => templates.filter((t) => (t.catalog_kind ?? "PRODUCT") !== "SERVICE"),
    [templates],
  );
  const serviceTemplates = useMemo(
    () => templates.filter((t) => t.catalog_kind === "SERVICE"),
    [templates],
  );

  const visitCfg = settings?.default_visit_service;

  const productBlindIndices: number[] = [];
  const repairBlindIndices: number[] = [];
  draft.blinds.forEach((b, idx) => {
    const isRepair = Boolean(b.is_service_item) || Boolean(previews[idx]?.isServiceItem);
    if (isRepair) repairBlindIndices.push(idx);
    else productBlindIndices.push(idx);
  });

  function buildDefaultVisitService(): DraftServiceItem {
    return {
      localServiceId: crypto.randomUUID(),
      code_snapshot: visitCfg?.code || "VZ",
      description: visitCfg?.description || "VISITA PARA INSTALACIÓN (ZONA METROPOLITANA GDL)",
      quantity: 1,
      unit_price: Number(visitCfg?.unit_price ?? 200),
      is_courtesy: false,
    };
  }

  function addBlind() {
    const firstProd = realProducts[0] ?? activeProducts[0];
    const prodId = firstProd?.id ?? "";
    const models = prodId ? getProductModels(materials, prodId) : [];
    const firstModel = models[0] ?? "";
    const colors = prodId ? getModelColors(materials, prodId, firstModel) : [];

    const nextBlind: DraftBlind = {
      localBlindId: crypto.randomUUID(),
      room_label: "",
      product_id: prodId,
      model: firstModel,
      color_variant: colors[0] ?? "",
      material_id: "",
      include_fabric: true,
      is_courtesy: false,
      courtesy_reason: "",
      is_service_item: false,
      width_cm: 200,
      height_cm: 180,
      clearance_top_cm: defaultClearance,
      clearance_bottom_cm: defaultClearance,
      clearance_left_cm: defaultClearance,
      clearance_right_cm: defaultClearance,
      clearance_overrides: [],
      manual_lienzos: null,
      lienzo_override_reason: "",
      bom_template_id: firstProd?.default_bom_template_id ?? null,
      bom_items_override: null,
      manual_unit_net_price: null,
      price_override_reason: "",
      quantity: 1,
    };

    const shouldAutoAddVisit =
      draft.blinds.length === 0 &&
      draft.service_items.length === 0 &&
      !draft.visitServiceDismissed &&
      (visitCfg?.auto_add ?? true);

    onChange({
      blinds: [...draft.blinds, nextBlind],
      ...(shouldAutoAddVisit ? { service_items: [buildDefaultVisitService()] } : {}),
    });
  }

  function addRepair() {
    const firstSrv = serviceProducts[0];
    const defaultTplId = firstSrv?.default_bom_template_id ?? serviceTemplates[0]?.id ?? null;
    const nextRepair: DraftBlind = {
      localBlindId: crypto.randomUUID(),
      room_label: "",
      product_id: firstSrv?.id ?? "",
      model: "",
      color_variant: "",
      material_id: "",
      include_fabric: false,
      is_courtesy: false,
      courtesy_reason: "",
      is_service_item: true,
      width_cm: 200,
      height_cm: 180,
      clearance_top_cm: defaultClearance,
      clearance_bottom_cm: defaultClearance,
      clearance_left_cm: defaultClearance,
      clearance_right_cm: defaultClearance,
      clearance_overrides: [],
      manual_lienzos: null,
      lienzo_override_reason: "",
      bom_template_id: defaultTplId,
      bom_items_override: null,
      manual_unit_net_price: null,
      price_override_reason: "",
      quantity: 1,
    };
    onChange({ blinds: [...draft.blinds, nextRepair] });
  }

  function updateBlind(idx: number, patch: Partial<DraftBlind>) {
    onChange({ blinds: draft.blinds.map((b, i) => (i === idx ? { ...b, ...patch } : b)) });
  }

  function removeService(idx: number) {
    const removed = draft.service_items[idx];
    const isVisit = removed?.code_snapshot.toUpperCase() === (visitCfg?.code || "VZ").toUpperCase();
    onChange({
      service_items: draft.service_items.filter((_, i) => i !== idx),
      ...(isVisit ? { visitServiceDismissed: true } : {}),
    });
  }

  return (
    <div className="space-y-4">
      <datalist id="tono-room-suggestions">
        {ROOM_SUGGESTIONS.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>

      {/* Section 1: Real Final Product Blinds */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-stone-900">
          Persianas ({productBlindIndices.length})
        </h3>
        {!readOnly && (
          <button
            type="button"
            onClick={addBlind}
            className="inline-flex items-center gap-1 rounded-lg bg-stone-900 text-white px-3 py-1.5 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" /> Agregar persiana
          </button>
        )}
      </div>

      {productBlindIndices.length === 0 && repairBlindIndices.length === 0 && (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-center space-y-2">
          <p className="text-sm text-stone-600">
            Elige primero el código de persiana para agilizar la cotización, o agrega una reparación/servicio abajo.
          </p>
          {!readOnly && (
            <button
              type="button"
              onClick={addBlind}
              className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 text-white px-4 py-2 text-xs font-semibold"
            >
              <Plus className="h-4 w-4" /> Agregar primera persiana
            </button>
          )}
        </div>
      )}

      {productBlindIndices.map((idx, displayIdx) => (
        <BlindMeasureCard
          key={draft.blinds[idx].localBlindId}
          blind={draft.blinds[idx]}
          index={displayIdx}
          preview={previews[idx]}
          activeProducts={realProducts.length > 0 ? realProducts : activeProducts}
          materials={materials}
          templates={productTemplates}
          defaultClearance={defaultClearance}
          readOnly={readOnly}
          onUpdate={(patch) => updateBlind(idx, patch)}
          onRemove={() => onChange({ blinds: draft.blinds.filter((_, i) => i !== idx) })}
        />
      ))}

      {/* Section 2: Repairs & Additional Services */}
      <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
            <Wrench className="h-4 w-4 text-amber-700" />
            <span>Servicios y Reparaciones ({repairBlindIndices.length + draft.service_items.length})</span>
            <FieldHelpButton helpKey="servicios" />
          </h3>
          {!readOnly && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={addRepair}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 text-amber-950 px-2.5 py-1 text-xs font-semibold hover:bg-amber-100"
              >
                <Wrench className="h-3.5 w-3.5" /> + Agregar reparación
              </button>
              <button
                type="button"
                onClick={() =>
                  onChange({ service_items: [...draft.service_items, buildDefaultVisitService()] })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium hover:bg-stone-100"
              >
                <Plus className="h-3.5 w-3.5" /> Servicio fijo
              </button>
            </div>
          )}
        </div>

        {repairBlindIndices.map((idx, repIdx) => (
          <RepairServiceCard
            key={draft.blinds[idx].localBlindId}
            blind={draft.blinds[idx]}
            repairNumber={repIdx + 1}
            preview={previews[idx]}
            serviceProducts={serviceProducts}
            materials={materials}
            serviceTemplates={serviceTemplates}
            readOnly={readOnly}
            onUpdate={(patch) => updateBlind(idx, patch)}
            onRemove={() => onChange({ blinds: draft.blinds.filter((_, i) => i !== idx) })}
          />
        ))}

        {draft.service_items.map((srv, idx) => (
          <div key={srv.localServiceId} className="grid grid-cols-12 gap-2 items-center">
            <input
              disabled={readOnly}
              value={srv.code_snapshot}
              onChange={(e) =>
                onChange({
                  service_items: draft.service_items.map((s, i) =>
                    i === idx ? { ...s, code_snapshot: e.target.value.toUpperCase() } : s,
                  ),
                })
              }
              className="col-span-2 rounded border border-stone-300 px-2 py-1.5 text-xs font-mono"
            />
            <input
              disabled={readOnly}
              value={srv.description}
              onChange={(e) =>
                onChange({
                  service_items: draft.service_items.map((s, i) =>
                    i === idx ? { ...s, description: e.target.value } : s,
                  ),
                })
              }
              className="col-span-5 rounded border border-stone-300 px-2 py-1.5 text-xs"
            />
            <input
              type="number"
              min="0"
              step="10"
              disabled={readOnly || Boolean(srv.is_courtesy)}
              value={srv.unit_price}
              onChange={(e) =>
                onChange({
                  service_items: draft.service_items.map((s, i) =>
                    i === idx ? { ...s, unit_price: Number(e.target.value) } : s,
                  ),
                })
              }
              className="col-span-2 rounded border border-stone-300 px-2 py-1.5 text-xs text-right disabled:bg-stone-100 disabled:text-stone-400"
            />
            <label
              title="Marcar como cortesía ($0 al cliente; aparece como '-')"
              className="col-span-2 inline-flex items-center justify-end gap-1 text-[11px] font-medium text-emerald-900 cursor-pointer whitespace-nowrap"
            >
              <input
                type="checkbox"
                disabled={readOnly}
                checked={Boolean(srv.is_courtesy)}
                onChange={(e) =>
                  onChange({
                    service_items: draft.service_items.map((s, i) =>
                      i === idx ? { ...s, is_courtesy: e.target.checked } : s,
                    ),
                  })
                }
                className="h-3.5 w-3.5 rounded accent-emerald-700"
              />
              <Gift className="h-3 w-3 text-emerald-700 shrink-0" />
              <span>Cortesía</span>
            </label>
            {!readOnly && (
              <button
                type="button"
                onClick={() => removeService(idx)}
                className="col-span-1 text-red-600 flex justify-center"
                title="Quitar servicio"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
