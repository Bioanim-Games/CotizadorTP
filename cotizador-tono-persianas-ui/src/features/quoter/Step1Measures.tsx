import { Plus, Trash2 } from "lucide-react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import type { PreviewBlindResult } from "@/domain/quoteMath";
import {
  BlindMeasureCard,
  getModelColors,
  getProductModels,
} from "@/features/quoter/BlindMeasureCard";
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
  const activeProducts = products.filter((p) => p.is_active);
  const visitCfg = settings?.default_visit_service;

  function buildDefaultVisitService(): DraftServiceItem {
    return {
      localServiceId: crypto.randomUUID(),
      code_snapshot: visitCfg?.code || "VZ",
      description: visitCfg?.description || "VISITA PARA INSTALACIÓN (ZONA METROPOLITANA GDL)",
      quantity: 1,
      unit_price: Number(visitCfg?.unit_price ?? 200),
    };
  }

  function addBlind() {
    const firstProd = activeProducts[0];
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

      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-stone-900">Persianas ({draft.blinds.length})</h3>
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

      {draft.blinds.length === 0 && (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-center space-y-2">
          <p className="text-sm text-stone-600">
            Elige primero el código de persiana para agilizar la cotización.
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

      {draft.blinds.map((b, idx) => (
        <BlindMeasureCard
          key={b.localBlindId}
          blind={b}
          index={idx}
          preview={previews[idx]}
          activeProducts={activeProducts}
          materials={materials}
          templates={templates}
          defaultClearance={defaultClearance}
          readOnly={readOnly}
          onUpdate={(patch) => updateBlind(idx, patch)}
          onRemove={() => onChange({ blinds: draft.blinds.filter((_, i) => i !== idx) })}
        />
      ))}

      <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1">
            <span>Servicios adicionales</span>
            <FieldHelpButton helpKey="servicios" />
          </h3>
          {!readOnly && (
            <button
              type="button"
              onClick={() =>
                onChange({ service_items: [...draft.service_items, buildDefaultVisitService()] })
              }
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium hover:bg-stone-100"
            >
              <Plus className="h-3.5 w-3.5" /> Agregar servicio
            </button>
          )}
        </div>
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
              className="col-span-6 rounded border border-stone-300 px-2 py-1.5 text-xs"
            />
            <input
              type="number"
              min="0"
              step="10"
              disabled={readOnly}
              value={srv.unit_price}
              onChange={(e) =>
                onChange({
                  service_items: draft.service_items.map((s, i) =>
                    i === idx ? { ...s, unit_price: Number(e.target.value) } : s,
                  ),
                })
              }
              className="col-span-3 rounded border border-stone-300 px-2 py-1.5 text-xs text-right"
            />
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
