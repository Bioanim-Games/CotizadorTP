import { resolvePreviewBomLines, resolveTemplateForBlind, type PreviewBomLine } from "@/domain/bomPreviewMath";
import { evaluateLayoutForMaterial, getMaterialRollWidths } from "@/domain/clothSkuResolver";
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

function estimateAutoLienzosForPreview(params: {
  materials: Material[];
  activeProductId: string | null;
  activeCategoryId: string | null;
  selectedModel: string;
  effectiveWidthCm: number;
  effectiveDropCm: number;
}): number {
  const { materials, activeProductId, activeCategoryId, selectedModel, effectiveWidthCm, effectiveDropCm } = params;
  const targetModel = selectedModel.trim().toUpperCase();
  const candidates = materials.filter((m) => {
    if (!m.is_active || (m.material_type !== "FABRIC" && m.material_type !== "REPAIR")) return false;
    if (activeProductId && m.product_id !== activeProductId) return false;
    if (!activeProductId && activeCategoryId && m.fabric_category_id !== activeCategoryId) return false;
    if (targetModel && (m.model || m.name || "").trim().toUpperCase() !== targetModel) return false;
    return true;
  });
  if (candidates.length === 0) return 1;
  let minLienzos = Infinity;
  for (const fab of candidates) {
    const lay = evaluateLayoutForMaterial(fab, effectiveWidthCm, effectiveDropCm);
    if (lay.lienzos < minLienzos) minLienzos = lay.lienzos;
  }
  return Number.isFinite(minLienzos) && minLienzos >= 1 ? minLienzos : 1;
}

export function buildQuickQuotePreviewBom(params: {
  widthCm: number;
  heightCm: number;
  manualLienzos?: number | null;
  templates: BomTemplate[];
  activeProduct: FinalProduct | null;
  activeProductId: string | null;
  activeCategoryId?: string | null;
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
    manualLienzos = null,
    templates,
    activeProduct,
    activeProductId,
    activeCategoryId = null,
    selectedModel,
    bomTemplateId,
    bomOverride,
    materials,
    defClear,
    tubeAllow,
  } = params;
  const effectiveWidthCm = widthCm + defClear * 2;
  const effectiveDropCm = heightCm + defClear * 2 + tubeAllow;
  const appliedLienzos =
    manualLienzos ??
    estimateAutoLienzosForPreview({
      materials,
      activeProductId,
      activeCategoryId,
      selectedModel,
      effectiveWidthCm,
      effectiveDropCm,
    });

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
    effectiveWidthCm,
    effectiveDropCm,
    appliedLienzos,
  }).bomLines;
}

function compareRank(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

export function estimateQuickQuoteOffline(params: {
  widthCm: number;
  heightCm: number;
  productId: string | null;
  categoryId: string | null;
  modelFilter: string | null;
  manualLienzos: number | null;
  allowRotation?: boolean;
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
    allowRotation = true,
    bomTemplateId,
    bomOverride,
    bundle,
  } = params;
  const fabrics = (bundle?.materials ?? []).filter((m) => {
    if ((m.material_type !== "FABRIC" && m.material_type !== "REPAIR") || !m.is_active) return false;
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

  const bestByModel = new Map<string, { rank: number[]; variant: QuickQuoteVariant; staleMsg: string | null }>();
  const modelCanRotate = new Map<string, boolean>();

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
      allowRotation,
    );
    const widths = getMaterialRollWidths(fab);
    const skuCanRotate = Boolean(fab.is_rotatable) && widths.some((w) => w >= res.effectiveDropCm);
    modelCanRotate.set(key, Boolean(modelCanRotate.get(key)) || skuCanRotate);

    const net = Math.round(res.unitNetPrice * 100) / 100;
    const total = taxEnabled ? Math.round(net * (1 + taxRate) * 100) / 100 : net;

    const variantWarnings = [...res.warnings];
    if (res.calculatedLienzos > 1 && !variantWarnings.some((w) => w.includes("excede"))) {
      variantWarnings.push(
        `El ancho efectivo (${res.effectiveWidthCm.toFixed(2)} cm) supera el ancho de rollo (${res.selectedRollWidthCm.toFixed(2)} cm); se cotizan ${res.calculatedLienzos} lienzos completos.`,
      );
    }

    const rollWidth = Number(res.selectedRollWidthCm ?? fab.roll_width_cm ?? 0);
    const staleRank = res.stalePriceWarning ? 1 : 0;
    const rank = [res.appliedLienzos, res.fabricLinearMeters, rollWidth, staleRank, total];

    const variant: QuickQuoteVariant = {
      model: modelName,
      color_variant: fab.color_variant ?? null,
      fabric_sku: fab.internal_code,
      roll_width_cm: String(rollWidth),
      calculated_lienzos: res.calculatedLienzos,
      applied_lienzos: res.appliedLienzos,
      is_rotated: res.isRotated,
      can_rotate: skuCanRotate,
      fabric_linear_meters: String(res.fabricLinearMeters),
      unit_net_price: String(net),
      unit_total_with_tax: String(total),
      fabric_cost: String(Math.round(res.fabricCost * 100) / 100),
      hardware_cost: String(Math.round(res.hardwareCost * 100) / 100),
      stale_price_warning: res.stalePriceWarning || res.bomLines.some((b) => b.stale_price_warning),
      warnings: variantWarnings,
    };

    const existing = bestByModel.get(key);
    if (!existing || compareRank(rank, existing.rank) < 0) {
      bestByModel.set(key, {
        rank,
        variant,
        staleMsg: res.stalePriceWarning ? res.staleWarningMessage : null,
      });
    }
  }

  const winners = Array.from(bestByModel.values()).sort((a, b) =>
    a.variant.model.localeCompare(b.variant.model),
  );
  const variants = winners.map((w) => ({
    ...w.variant,
    can_rotate: Boolean(modelCanRotate.get(w.variant.model.toUpperCase())),
  }));
  const totals = variants.map((v) => Number(v.unit_total_with_tax));
  const hasStale = variants.some((v) => v.stale_price_warning);
  const warnings: string[] = [];
  for (const w of winners) {
    if (w.staleMsg && !warnings.includes(w.staleMsg)) warnings.push(w.staleMsg);
    for (const msg of w.variant.warnings ?? []) {
      if (!warnings.includes(msg)) warnings.push(msg);
    }
  }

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
