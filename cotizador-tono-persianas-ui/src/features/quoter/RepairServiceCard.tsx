import { AlertTriangle, Gift, Trash2, Wrench } from "lucide-react";
import { useMemo } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox } from "@/components/ui/SearchableCombobox";
import { listCatalogFabricColors, listCatalogFabricModelOptions } from "@/domain/clothSkuResolver";
import type { PreviewBlindResult } from "@/domain/quoteMath";
import { BlindRollSelector } from "@/features/quoter/BlindRollSelector";
import type { BomTemplate, DraftBlind, FinalProduct, Material } from "@/types/domain";

interface RepairServiceCardProps {
  blind: DraftBlind;
  repairNumber: number;
  preview?: PreviewBlindResult;
  allProducts: FinalProduct[];
  serviceProducts: FinalProduct[];
  materials: Material[];
  serviceTemplates: BomTemplate[];
  readOnly: boolean;
  onUpdate: (patch: Partial<DraftBlind>) => void;
  onRemove: () => void;
}

export function RepairServiceCard({
  blind: b,
  repairNumber,
  preview: prev,
  allProducts,
  serviceProducts,
  materials,
  serviceTemplates,
  readOnly,
  onUpdate,
  onRemove,
}: RepairServiceCardProps) {
  const includeFabric = b.include_fabric !== false;
  const isCourtesy = Boolean(b.is_courtesy);
  const selectedService = useMemo(
    () => (b.product_id ? serviceProducts.find((p) => p.id === b.product_id) ?? null : null),
    [serviceProducts, b.product_id],
  );

  const activeFabrics = useMemo(
    () =>
      materials.filter(
        (m) => m.is_active && (m.material_type === "FABRIC" || m.material_type === "REPAIR"),
      ),
    [materials],
  );

  const fabricModelOptions = useMemo(
    () => listCatalogFabricModelOptions(activeFabrics, allProducts),
    [activeFabrics, allProducts],
  );

  const fabricColorOptions = useMemo(
    () => listCatalogFabricColors(activeFabrics, b.model).map((c) => ({ value: c, label: c })),
    [activeFabrics, b.model],
  );

  const serviceOptions = useMemo(
    () => [
      { value: "", label: "Sin código (REP — reparación libre)", sublabel: "Descripción y tela libres" },
      ...serviceProducts.map((p) => ({
        value: p.id,
        label: `${p.product_code} — ${p.name}`,
        sublabel: p.product_type,
      })),
    ],
    [serviceProducts],
  );

  const tplOptions = useMemo(
    () => [
      { value: "", label: "Sin plantilla (insumos manuales en Paso 3)" },
      ...serviceTemplates.map((t) => ({
        value: t.id,
        label: `${t.code} — ${t.name}`,
      })),
    ],
    [serviceTemplates],
  );

  function handleSelectService(productId: string) {
    if (!productId) {
      // Volver a reparación sin código (REP): conserva la plantilla seleccionada y la descripción del usuario
      onUpdate({ product_id: "", is_service_item: true });
      return;
    }
    const prod = serviceProducts.find((p) => p.id === productId);
    const linkedFabrics = activeFabrics.filter((m) => m.product_id === productId);
    const defaultFab = linkedFabrics[0] ?? null;

    const patch: Partial<DraftBlind> = {
      product_id: productId,
      is_service_item: true,
      bom_template_id: prod?.default_bom_template_id ?? b.bom_template_id,
      bom_items_override: null,
    };

    if (defaultFab) {
      patch.include_fabric = true;
      patch.model = (defaultFab.model ?? "").trim();
      patch.color_variant = (defaultFab.color_variant ?? "").trim();
      patch.material_id = "";
      patch.manual_material_override = false;
    }
    onUpdate(patch);
  }

  function handleToggleFabric(checked: boolean) {
    if (!checked) {
      onUpdate({
        include_fabric: false,
        model: "",
        color_variant: "",
        material_id: "",
        manual_material_override: false,
      });
      return;
    }
    const linkedFab = b.product_id ? activeFabrics.find((m) => m.product_id === b.product_id) : null;
    onUpdate({
      include_fabric: true,
      model: b.model || (linkedFab?.model ?? ""),
      color_variant: b.color_variant || (linkedFab?.color_variant ?? ""),
      material_id: "",
      manual_material_override: false,
    });
  }

  const displayCode = selectedService?.product_code ?? "REP";

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/25 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-900">
          <Wrench className="h-3.5 w-3.5" />
          <span>Reparación #{repairNumber}</span>
          <span className="rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 text-[10px] font-mono font-bold text-amber-950">
            {displayCode}
          </span>
          {isCourtesy && (
            <span className="rounded-full bg-emerald-100 border border-emerald-300 px-2 py-0.5 text-[10px] font-semibold normal-case text-emerald-900">
              Cortesía ($0)
            </span>
          )}
        </div>
        {!readOnly && (
          <button
            type="button"
            onClick={onRemove}
            className="text-red-600 hover:text-red-800"
            title="Eliminar reparación"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>1. Código de reparación (opcional)</span>
            <FieldHelpButton helpKey="reparaciones_codigo" />
          </label>
          <SearchableCombobox
            disabled={readOnly}
            value={b.product_id}
            options={serviceOptions}
            onChange={(val) => handleSelectService(val)}
            placeholder="Sin código (REP — reparación libre)"
            inputClassName="py-2 text-sm bg-white"
          />
        </div>
        <div>
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>2. Plantilla de insumos (opcional)</span>
            <FieldHelpButton helpKey="plantilla_insumos" />
          </label>
          <SearchableCombobox
            disabled={readOnly}
            value={b.bom_template_id ?? ""}
            options={tplOptions}
            onChange={(val) => onUpdate({ bom_template_id: val || null, bom_items_override: null })}
            placeholder="Sin plantilla (insumos manuales)"
            inputClassName="py-2 text-sm bg-white"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-stone-700 mb-1">
          Descripción de la reparación
        </label>
        <input
          disabled={readOnly}
          value={b.custom_description ?? ""}
          onChange={(e) => onUpdate({ custom_description: e.target.value })}
          placeholder={
            selectedService
              ? `${selectedService.name} (deja vacío para usar este nombre o escribe el tuyo)`
              : "Ej. Cambio de clutch y cadena, recorte de persiana, cambio de tela..."
          }
          className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm disabled:bg-stone-100"
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div>
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>Ancho (cm)</span>
            <FieldHelpButton helpKey="ancho_medida" />
          </label>
          <input
            type="number"
            min="0"
            step="0.5"
            disabled={readOnly}
            value={b.width_cm > 0 ? b.width_cm : ""}
            placeholder={includeFabric ? "Ej. 200" : "Opcional"}
            onChange={(e) => onUpdate({ width_cm: e.target.value === "" ? 0 : Math.max(0, Number(e.target.value)) })}
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm font-medium disabled:bg-stone-100"
          />
        </div>
        <div>
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>Alto (cm)</span>
            <FieldHelpButton helpKey="alto_medida" />
          </label>
          <input
            type="number"
            min="0"
            step="0.5"
            disabled={readOnly}
            value={b.height_cm > 0 ? b.height_cm : ""}
            placeholder={includeFabric ? "Ej. 180" : "Opcional"}
            onChange={(e) => onUpdate({ height_cm: e.target.value === "" ? 0 : Math.max(0, Number(e.target.value)) })}
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm font-medium disabled:bg-stone-100"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">Cantidad</label>
          <input
            type="number"
            min="1"
            disabled={readOnly}
            value={b.quantity}
            onChange={(e) => onUpdate({ quantity: Math.max(1, Number(e.target.value)) })}
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm disabled:bg-stone-100"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">Ubicación</label>
          <input
            list="tono-room-suggestions"
            disabled={readOnly}
            value={b.room_label}
            onChange={(e) => onUpdate({ room_label: e.target.value })}
            placeholder="Ej. SALA"
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm disabled:bg-stone-100"
          />
        </div>
      </div>

      {/* Fabric inclusion + Courtesy toggles */}
      <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-amber-200/70 text-xs">
        <label className="inline-flex items-center gap-1.5 font-medium text-stone-800 cursor-pointer">
          <input
            type="checkbox"
            disabled={readOnly}
            checked={includeFabric}
            onChange={(e) => handleToggleFabric(e.target.checked)}
            className="h-3.5 w-3.5 rounded accent-stone-900"
          />
          <span>Incluir cambio de tela</span>
        </label>

        <label className="inline-flex items-center gap-1.5 font-medium text-emerald-900 cursor-pointer">
          <input
            type="checkbox"
            disabled={readOnly}
            checked={isCourtesy}
            onChange={(e) => onUpdate({ is_courtesy: e.target.checked })}
            className="h-3.5 w-3.5 rounded accent-emerald-700"
          />
          <Gift className="h-3.5 w-3.5 text-emerald-700" />
          <span>Cortesía / Garantía ($0 al cliente)</span>
          <FieldHelpButton helpKey="reparacion_cortesia" />
        </label>
      </div>

      {isCourtesy && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 space-y-1.5 text-xs text-emerald-950">
          <div>
            En la cotización aparecerá <strong>-</strong> en Precio e Importe (<strong>$0</strong> al cliente)
            {b.width_cm > 0 && b.height_cm > 0 && (
              <>
                {" "}y se conservará el costo de referencia por m² (
                <strong>${(prev?.pricePerM2 ?? 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}/m²</strong>)
              </>
            )}
            .
          </div>
          {!readOnly && (
            <input
              value={b.courtesy_reason ?? ""}
              onChange={(e) => onUpdate({ courtesy_reason: e.target.value })}
              placeholder="Motivo opcional (ej. Garantía, cortesía por volumen de compra)"
              className="w-full rounded border border-emerald-300 bg-white px-2.5 py-1 text-xs"
            />
          )}
        </div>
      )}

      {includeFabric ? (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Modelo de tela (todo el catálogo)
              </label>
              <SearchableCombobox
                disabled={readOnly}
                value={b.model}
                options={fabricModelOptions}
                onChange={(val) => {
                  const nextColors = val ? listCatalogFabricColors(activeFabrics, val) : [];
                  onUpdate({
                    model: val,
                    color_variant: nextColors[0] ?? "",
                    material_id: "",
                    manual_material_override: false,
                  });
                }}
                placeholder="Buscar cualquier tela del catálogo..."
                inputClassName="py-1.5 text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Color (fijo)</label>
              <SearchableCombobox
                disabled={readOnly || fabricColorOptions.length === 0}
                value={b.color_variant}
                options={fabricColorOptions}
                onChange={(val) =>
                  onUpdate({ color_variant: val, material_id: "", manual_material_override: false })
                }
                placeholder={b.model ? "Elegir color..." : "Elige primero un modelo"}
                inputClassName="py-1.5 text-xs bg-white"
              />
            </div>
          </div>
          {prev && <BlindRollSelector blind={b} preview={prev} readOnly={readOnly} onUpdate={onUpdate} />}
        </div>
      ) : (
        <div className="rounded-lg bg-white border border-stone-200 px-3 py-2 text-xs text-stone-600 flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Solo insumos</strong> ({prev?.bomLines.filter((l) => !l.is_blank_row).length ?? 0} cargados;
            puedes agregar o editarlos en el <strong>Paso 3</strong>).
          </span>
          <span className="tabular-nums text-stone-800">
            Insumos: <strong>${(prev?.hardwareCost ?? 0).toFixed(2)}</strong> · Ref.:{" "}
            <strong>${(prev?.calculatedUnitNetPrice ?? 0).toFixed(2)}</strong>{" "}
            {isCourtesy && <span className="text-emerald-700 font-semibold">(Cobro: -)</span>}
          </span>
        </div>
      )}

      {!includeFabric &&
        prev?.validationErrors.map((err, i) => (
          <div key={i} className="text-xs text-red-700 font-semibold flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{err}</span>
          </div>
        ))}
    </div>
  );
}
