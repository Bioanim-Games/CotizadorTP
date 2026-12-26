import { estimateQuickQuoteOffline } from "@/domain/quickQuoteOffline";
import type { QuickQuoteTransferPayload } from "@/domain/quickQuoteTransfer";
import { apiClient } from "@/services/apiClient";
import type {
  BomOverrideInput,
  Material,
  QuickQuoteResult,
  QuickQuoteVariant,
  SyncBundle,
} from "@/types/domain";

export function listAvailableQuickQuoteModels(
  materials: Material[],
  activeProductId: string | null,
  activeCategoryId: string | null,
): string[] {
  const modelSet = new Set<string>();
  for (const m of materials) {
    if (m.material_type !== "FABRIC" && m.material_type !== "REPAIR") continue;
    if (activeProductId && m.product_id !== activeProductId) continue;
    if (!activeProductId && activeCategoryId && m.fabric_category_id !== activeCategoryId) continue;
    modelSet.add((m.model || m.name || "ESTÁNDAR").trim());
  }
  return Array.from(modelSet).sort((a, b) => a.localeCompare(b));
}

export function parseQuickQuoteSelection(sel: string): {
  productId: string | null;
  categoryId: string | null;
} {
  if (sel.startsWith("prod:")) return { productId: sel.slice(5), categoryId: null };
  if (sel.startsWith("cat:")) return { productId: null, categoryId: sel.slice(4) };
  return { productId: null, categoryId: null };
}

export function buildTransferPayloadFromVariants(params: {
  variants: QuickQuoteVariant[];
  meta: EstimateSnapshotMeta | null;
  fallbackWidthCm: number;
  fallbackHeightCm: number;
  fallbackProductId: string | null;
  fallbackCategoryId: string | null;
  fallbackBomTemplateId: string | null;
  fallbackBomOverride: BomOverrideInput[] | null;
  manualLienzosByModel: Record<string, number>;
  rowRotationByModel: Record<string, boolean>;
  allowRotation: boolean;
}): QuickQuoteTransferPayload {
  const {
    variants,
    meta,
    fallbackWidthCm,
    fallbackHeightCm,
    fallbackProductId,
    fallbackCategoryId,
    fallbackBomTemplateId,
    fallbackBomOverride,
    manualLienzosByModel,
    rowRotationByModel,
    allowRotation,
  } = params;
  return {
    widthCm: meta?.widthCm ?? fallbackWidthCm,
    heightCm: meta?.heightCm ?? fallbackHeightCm,
    productId: meta ? meta.productId : fallbackProductId,
    categoryId: meta ? meta.categoryId : fallbackCategoryId,
    bomTemplateId: meta ? meta.bomTemplateId : fallbackBomTemplateId,
    bomItemsOverride: meta ? meta.bomOverride : fallbackBomOverride,
    items: variants.map((v) => {
      const explicitManual = manualLienzosByModel[v.model];
      const rowRotDisabled = !(rowRotationByModel[v.model] ?? allowRotation);
      const applied = v.applied_lienzos ?? 1;
      const resolvedManual =
        explicitManual !== undefined
          ? explicitManual
          : rowRotDisabled && v.can_rotate && applied > 1
            ? applied
            : null;
      return {
        model: v.model,
        colorVariant: v.color_variant,
        fabricSku: v.fabric_sku,
        manualLienzos: resolvedManual,
      };
    }),
  };
}

export interface EstimateSnapshotMeta {
  widthCm: number;
  heightCm: number;
  productId: string | null;
  categoryId: string | null;
  productCode: string | null;
  productName: string;
  bomTemplateId: string | null;
  bomOverride: BomOverrideInput[] | null;
}

export function cleanOverrideForApi(bomOverride: BomOverrideInput[] | null) {
  if (!bomOverride) return null;
  return bomOverride
    .filter((ov) => !ov.is_blank_row && (ov.material_id || (ov.custom_name ?? "").trim().length > 0))
    .map((ov) => ({
      material_id: ov.material_id,
      custom_name: ov.custom_name ?? null,
      custom_unit: ov.custom_unit ?? "pza",
      quantity: ov.quantity,
      manual_unit_price: ov.manual_unit_price ?? null,
      override_reason: ov.override_reason ?? null,
      is_manual_edit: ov.is_manual_edit,
    }));
}

export function mergeUpdatedVariantIntoResult(
  prev: QuickQuoteResult,
  updatedVariant: QuickQuoteVariant,
  incomingWarnings: string[],
): QuickQuoteResult {
  const nextVariants = prev.variants.map((v) =>
    v.model === updatedVariant.model ? updatedVariant : v,
  );
  const totals = nextVariants.map((v) => Number(v.unit_total_with_tax));
  const hasStale = nextVariants.some((v) => v.stale_price_warning);

  const staleCandidates = [
    ...prev.warnings.filter((w) => w.includes("sin compra")),
    ...incomingWarnings.filter((w) => w.includes("sin compra")),
  ];
  const nextWarnings: string[] = [];
  if (hasStale) {
    for (const sw of staleCandidates) {
      if (!nextWarnings.includes(sw)) nextWarnings.push(sw);
    }
  }
  for (const v of nextVariants) {
    for (const w of v.warnings ?? []) {
      if (!nextWarnings.includes(w)) nextWarnings.push(w);
    }
  }

  return {
    ...prev,
    min_estimated_total: String(Math.min(...totals)),
    max_estimated_total: String(Math.max(...totals)),
    has_stale_prices: hasStale,
    warnings: nextWarnings,
    variants: nextVariants,
  };
}

export async function executeQuickQuoteEstimate(params: {
  isOnline: boolean;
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
}): Promise<QuickQuoteResult> {
  const {
    isOnline,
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

  const runOffline = () =>
    estimateQuickQuoteOffline({
      widthCm,
      heightCm,
      productId,
      categoryId,
      modelFilter,
      manualLienzos,
      allowRotation,
      bomTemplateId,
      bomOverride,
      bundle,
    });

  if (!isOnline) {
    return runOffline();
  }

  try {
    return await apiClient.estimateQuickQuote({
      approx_width_cm: widthCm,
      approx_height_cm: heightCm,
      product_id: productId ?? undefined,
      fabric_category_id: categoryId ?? undefined,
      model: modelFilter || undefined,
      manual_lienzos: manualLienzos,
      allow_rotation: allowRotation,
      bom_template_id: bomTemplateId,
      bom_items_override: cleanOverrideForApi(bomOverride),
    });
  } catch (err) {
    try {
      return runOffline();
    } catch {
      throw err;
    }
  }
}
