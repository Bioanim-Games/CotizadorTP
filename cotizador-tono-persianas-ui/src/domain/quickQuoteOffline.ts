import { resolvePreviewBomLines, resolveTemplateForBlind, type PreviewBomLine } from "@/domain/bomPreviewMath";
import { computeSingleBlindPreview } from "@/domain/quoteMath";
import type {
  BomOverrideInput,
  BomTemplate,
  FinalProduct,
  Material,
  QuickQuoteResult,
  QuickQuoteVariant,
  SyncBundle,
} from "@/types/domain";

export function buildQuickQuotePreviewBom(params: {
  widthCm: number;
  heightCm: number;
  manualLienzos: number | null;
  templates: BomTemplate[];
  activeProduct: FinalProduct | null;
  activeProductId: string | null;
  selectedModel: string;
  bomTemplateId: string | null;
  bomOverride: BomOverrideInput[] | null;
  materials: Material[];
  defClear: number;
  tubeAllow: number;
}): PreviewBomLine[] {
  const {
    widthCm,
    heightCm,
    manualLienzos,
    templates,
    activeProduct,
    activeProductId,
    selectedModel,
    bomTemplateId,
    bomOverride,
    materials,
    defClear,
    tubeAllow,
  } = params;
  const tpl = resolveTemplateForBlind(templates, activeProduct, null, bomTemplateId);
  return resolvePreviewBomLines({
    blind: {
      localBlindId: "qq",
      room_label: "",
      product_id: activeProductId ?? "",
      model: selectedModel,
      color_variant: "",
      material_id: "",
      width_cm: widthCm,
      height_cm: heightCm,
      clearance_top_cm: defClear,
      clearance_bottom_cm: defClear,
      clearance_left_cm: defClear,
      clearance_right_cm: defClear,
      clearance_overrides: [],
      manual_lienzos: manualLienzos,
      lienzo_override_reason: "",
      bom_template_id: bomTemplateId,
      bom_items_override: bomOverride,
      manual_unit_net_price: null,
      price_override_reason: "",
      quantity: 1,
    },
    materials,
    template: tpl,
    effectiveWidthCm: widthCm + defClear * 2,
    effectiveDropCm: heightCm + defClear * 2 + tubeAllow,
    appliedLienzos: manualLienzos ?? 1,
  }).bomLines;
}

export function estimateQuickQuoteOffline(params: {
  widthCm: number;
  heightCm: number;
  productId: string | null;
  categoryId: string | null;
  modelFilter: string | null;
  manualLienzos: number | null;
  bomTemplateId: string | null;
  bomOverride: BomOverrideInput[] | null;
  bundle: SyncBundle | null;
}): QuickQuoteResult {
  const {
    widthCm,
    heightCm,
    productId,
    categoryId,
    modelFilter,
    manualLienzos,
    bomTemplateId,
    bomOverride,
    bundle,
  } = params;
  const fabrics = (bundle?.materials ?? []).filter((m) => {
    if (m.material_type !== "FABRIC" || !m.is_active) return false;
    if (productId && m.product_id !== productId) return false;
    if (!productId && categoryId && m.fabric_category_id !== categoryId) return false;
    if (modelFilter) {
      const mLabel = (m.model || m.name || "").trim().toLowerCase();
      if (mLabel !== modelFilter.trim().toLowerCase()) return false;
    }
    return true;
  });
  if (fabrics.length === 0) {
    throw new Error("No hay telas activas en caché local para esta selección.");
  }

  const settings = bundle?.settings;
  const markup = Number(settings?.default_markup_multiplier ?? 2.45);
  const taxEnabled = settings?.default_tax_enabled ?? true;
  const taxRate = Number(settings?.default_tax_rate ?? 0.16);
  const defClear = Number(settings?.default_clearance_top_cm ?? 10);

  const grouped = new Map<string, QuickQuoteVariant>();
  const warnings: string[] = [];
  let hasStale = false;

  for (const fab of fabrics) {
    const modelName = (fab.model || fab.name || fab.internal_code).trim();
    const key = modelName.toUpperCase();
    const res = computeSingleBlindPreview(
      {
        localBlindId: fab.id,
        room_label: "",
        product_id: fab.product_id ?? "",
        model: fab.model ?? "",
        color_variant: fab.color_variant ?? "",
        material_id: fab.id,
        manual_material_override: true,
        width_cm: widthCm,
        height_cm: heightCm,
        clearance_top_cm: defClear,
        clearance_bottom_cm: defClear,
        clearance_left_cm: defClear,
        clearance_right_cm: defClear,
        clearance_overrides: [],
        manual_lienzos: manualLienzos,
        lienzo_override_reason: manualLienzos ? "Estimación rápida con lienzos manuales" : "",
        bom_template_id: bomTemplateId,
        bom_items_override: bomOverride,
        manual_unit_net_price: null,
        price_override_reason: "",
        quantity: 1,
      },
      bundle,
      markup,
    );
    const net = Math.round(res.unitNetPrice * 100) / 100;
    const total = taxEnabled ? Math.round(net * (1 + taxRate) * 100) / 100 : net;
    if (res.stalePriceWarning) {
      hasStale = true;
      if (res.staleWarningMessage && !warnings.includes(res.staleWarningMessage)) {
        warnings.push(res.staleWarningMessage);
      }
    }
    for (const w of res.warnings) {
      if (!warnings.includes(w)) warnings.push(w);
    }

    const existing = grouped.get(key);
    if (!existing || total < Number(existing.unit_total_with_tax)) {
      grouped.set(key, {
        model: modelName,
        color_variant: fab.color_variant ?? null,
        fabric_sku: fab.internal_code,
        roll_width_cm: String(res.selectedRollWidthCm ?? fab.roll_width_cm ?? 0),
        applied_lienzos: res.appliedLienzos,
        unit_net_price: String(net),
        unit_total_with_tax: String(total),
        fabric_cost: String(Math.round(res.fabricCost * 100) / 100),
        hardware_cost: String(Math.round(res.hardwareCost * 100) / 100),
        stale_price_warning: res.stalePriceWarning || res.bomLines.some((b) => b.stale_price_warning),
      });
    }
  }

  const variants = Array.from(grouped.values()).sort((a, b) => a.model.localeCompare(b.model));
  const totals = variants.map((v) => Number(v.unit_total_with_tax));

  return {
    currency_code: settings?.default_currency_code ?? "MXN",
    currency_suffix: settings?.default_currency_suffix ?? "M.N.",
    min_estimated_total: String(Math.min(...totals)),
    max_estimated_total: String(Math.max(...totals)),
    tax_included_in_range: taxEnabled,
    tax_label: settings?.default_tax_label ?? "IVA",
    tax_rate: String(taxRate),
    evaluated_fabrics_count: fabrics.length,
    has_stale_prices: hasStale,
    warnings,
    variants,
  };
}
