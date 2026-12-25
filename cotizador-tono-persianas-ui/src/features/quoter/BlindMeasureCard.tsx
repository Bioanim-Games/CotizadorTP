import { ChevronDown, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox } from "@/components/ui/SearchableCombobox";
import type { PreviewBlindResult } from "@/domain/quoteMath";
import { BlindRollSelector } from "@/features/quoter/BlindRollSelector";
import type { BomTemplate, DraftBlind, FinalProduct, Material } from "@/types/domain";

interface BlindMeasureCardProps {
  blind: DraftBlind;
  index: number;
  preview?: PreviewBlindResult;
  activeProducts: FinalProduct[];
  materials: Material[];
  templates: BomTemplate[];
  defaultClearance: number;
  readOnly: boolean;
  onUpdate: (patch: Partial<DraftBlind>) => void;
  onRemove: () => void;
}

export function getProductModels(materials: Material[], productId: string): string[] {
  const set = new Set<string>();
  for (const m of materials) {
    if (m.product_id === productId && m.is_active && m.model?.trim()) set.add(m.model.trim());
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
}

export function getModelColors(materials: Material[], productId: string, model: string): string[] {
  const target = model.trim().toUpperCase();
  const set = new Set<string>();
  for (const m of materials) {
    if (m.product_id !== productId || !m.is_active) continue;
    if (target && (m.model ?? "").trim().toUpperCase() !== target) continue;
    if (m.color_variant?.trim()) set.add(m.color_variant.trim());
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
}

export function BlindMeasureCard({
  blind: b,
  index: idx,
  preview: prev,
  activeProducts,
  materials,
  templates,
  defaultClearance,
  readOnly,
  onUpdate,
  onRemove,
}: BlindMeasureCardProps) {
  const models = useMemo(() => (b.product_id ? getProductModels(materials, b.product_id) : []), [materials, b.product_id]);
  const colors = useMemo(
    () => (b.product_id ? getModelColors(materials, b.product_id, b.model) : []),
    [materials, b.product_id, b.model],
  );

  const productOptions = useMemo(
    () =>
      activeProducts.map((p) => ({
        value: p.id,
        label: `${p.product_code} — ${p.name}`,
        sublabel: p.product_type,
      })),
    [activeProducts],
  );

  const templateOptions = useMemo(
    () => [
      { value: "", label: "Predeterminado del producto final" },
      ...templates.map((t) => ({
        value: t.id,
        label: `${t.code} — ${t.name}`,
        badge: t.is_master ? "Maestra" : "Variante",
        badgeTone: (t.is_master ? "stone" : "amber") as "stone" | "amber",
      })),
    ],
    [templates],
  );

  function handleSelectProduct(productId: string) {
    const prod = activeProducts.find((p) => p.id === productId);
    const nextModels = getProductModels(materials, productId);
    const nextModel = nextModels[0] ?? "";
    const nextColors = getModelColors(materials, productId, nextModel);
    onUpdate({
      product_id: productId,
      model: nextModel,
      color_variant: nextColors[0] ?? "",
      material_id: "",
      manual_material_override: false,
      bom_template_id: prod?.default_bom_template_id ?? null,
      bom_items_override: null,
    });
  }

  function handleSelectModel(model: string) {
    const nextColors = getModelColors(materials, b.product_id, model);
    onUpdate({
      model,
      color_variant: nextColors[0] ?? "",
      material_id: "",
      manual_material_override: false,
    });
  }

  function setSideClearance(side: "top" | "bottom" | "left" | "right", val: number) {
    const field = `clearance_${side}_cm` as const;
    const filtered = b.clearance_overrides.filter((o) => o.side !== side);
    if (val !== defaultClearance) {
      const existing = b.clearance_overrides.find((o) => o.side === side);
      filtered.push({ side, applied_cm: val, reason: existing?.reason ?? "" });
    }
    onUpdate({ [field]: val, clearance_overrides: filtered });
  }

  function setSideReason(side: "top" | "bottom" | "left" | "right", reason: string) {
    const val = b[`clearance_${side}_cm` as const];
    const others = b.clearance_overrides.filter((o) => o.side !== side);
    onUpdate({ clearance_overrides: [...others, { side, applied_cm: val, reason }] });
  }

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
          Persiana #{idx + 1}
        </span>
        {!readOnly && (
          <button
            type="button"
            onClick={onRemove}
            className="text-red-600 hover:text-red-800"
            title="Eliminar persiana"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* 2-Layer Selection: 1) Producto Final -> 2) Modelo -> 3) Color (All Searchable Autocomplete) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div>
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>1. Código de persiana</span>
            <FieldHelpButton helpKey="producto_final" />
          </label>
          <SearchableCombobox
            disabled={readOnly}
            value={b.product_id}
            options={productOptions}
            onChange={(val) => val && handleSelectProduct(val)}
            placeholder="Escribir código o nombre..."
            inputClassName="py-2 text-sm"
          />
        </div>

        <div>
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>2. Modelo de tela</span>
            <FieldHelpButton helpKey="modelo_color" />
          </label>
          <SearchableCombobox
            disabled={readOnly || models.length === 0}
            value={b.model}
            options={models.map((m) => ({ value: m, label: m }))}
            onChange={(val) => val && handleSelectModel(val)}
            placeholder={models.length === 0 ? "Estándar / Sin modelos" : "Buscar modelo..."}
            inputClassName="py-2 text-sm"
          />
        </div>

        <div>
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>3. Color</span>
            <FieldHelpButton helpKey="color_tela" />
          </label>
          <SearchableCombobox
            disabled={readOnly || colors.length === 0}
            value={b.color_variant}
            options={colors.map((c) => ({ value: c, label: c }))}
            onChange={(val) =>
              val && onUpdate({ color_variant: val, material_id: "", manual_material_override: false })
            }
            placeholder={colors.length === 0 ? "Único / Sin variante" : "Buscar color..."}
            inputClassName="py-2 text-sm"
          />
        </div>
      </div>

      {/* Optional Insumo Package (never changes cloth) + Room */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>Paquete de insumos (opcional)</span>
            <FieldHelpButton helpKey="plantilla_insumos" />
          </label>
          <SearchableCombobox
            disabled={readOnly}
            value={b.bom_template_id ?? ""}
            options={templateOptions}
            onChange={(val) =>
              onUpdate({ bom_template_id: val || null, bom_items_override: null })
            }
            placeholder="Predeterminado del producto final"
            inputClassName="py-2 text-sm"
          />
        </div>
        <div>
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>Ubicación / Habitación</span>
            <FieldHelpButton helpKey="ubicacion" />
          </label>
          <input
            list="tono-room-suggestions"
            disabled={readOnly}
            value={b.room_label}
            onChange={(e) => onUpdate({ room_label: e.target.value })}
            placeholder="Ej. SALA, PA-RECÁMARA"
            className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm disabled:bg-stone-100"
          />
        </div>
      </div>

      {/* Dimensions (with ? on every field) */}
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>Ancho (cm)</span>
            <FieldHelpButton helpKey="ancho_medida" />
          </label>
          <input
            type="number"
            min="1"
            step="0.5"
            disabled={readOnly}
            value={b.width_cm}
            onChange={(e) => onUpdate({ width_cm: Number(e.target.value) })}
            className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm font-medium disabled:bg-stone-100"
          />
        </div>
        <div>
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>Alto (cm)</span>
            <FieldHelpButton helpKey="alto_medida" />
          </label>
          <input
            type="number"
            min="1"
            step="0.5"
            disabled={readOnly}
            value={b.height_cm}
            onChange={(e) => onUpdate({ height_cm: Number(e.target.value) })}
            className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm font-medium disabled:bg-stone-100"
          />
        </div>
        <div>
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>Cantidad</span>
            <FieldHelpButton helpKey="cantidad_persianas" />
          </label>
          <input
            type="number"
            min="1"
            disabled={readOnly}
            value={b.quantity}
            onChange={(e) => onUpdate({ quantity: Math.max(1, Number(e.target.value)) })}
            className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm disabled:bg-stone-100"
          />
        </div>
      </div>

      {/* Clearances with explicit visible expand chevron */}
      <details className="rounded-lg bg-stone-50 border border-stone-200 p-2.5 group">
        <summary className="text-xs font-semibold text-stone-700 cursor-pointer flex items-center justify-between gap-2 list-none">
          <div className="flex items-center gap-1.5">
            <ChevronDown className="h-4 w-4 text-stone-500 shrink-0 transition-transform group-open:rotate-180" />
            <span>Holguras (estándar +{defaultClearance} cm por lado) + 30 cm tubo superior</span>
            <FieldHelpButton helpKey="holguras" />
          </div>
          <span className="text-[10px] font-medium text-stone-500 shrink-0">Desplegar</span>
        </summary>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2.5">
          {(
            [
              ["top", "Arriba"],
              ["bottom", "Abajo"],
              ["left", "Izquierda"],
              ["right", "Derecha"],
            ] as const
          ).map(([side, label]) => {
            const val = b[`clearance_${side}_cm` as const];
            const needsReason = val < defaultClearance;
            const ov = b.clearance_overrides.find((o) => o.side === side);
            return (
              <div key={side} className="space-y-1">
                <label className="block text-[11px] font-medium text-stone-600">{label} (cm)</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  disabled={readOnly}
                  value={val}
                  onChange={(e) => setSideClearance(side, Number(e.target.value))}
                  className={`w-full rounded border px-2 py-1 text-xs ${
                    needsReason ? "border-amber-500 bg-amber-50" : "border-stone-300 bg-white"
                  }`}
                />
                {needsReason && (
                  <input
                    disabled={readOnly}
                    value={ov?.reason ?? ""}
                    onChange={(e) => setSideReason(side, e.target.value)}
                    placeholder="Motivo obligatorio..."
                    className="w-full rounded border border-amber-400 bg-white px-2 py-1 text-[11px]"
                  />
                )}
              </div>
            );
          })}
        </div>
      </details>

      {prev && <BlindRollSelector blind={b} preview={prev} readOnly={readOnly} onUpdate={onUpdate} />}
    </div>
  );
}
