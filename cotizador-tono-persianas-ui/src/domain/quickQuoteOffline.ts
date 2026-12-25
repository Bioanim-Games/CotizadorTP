import { computeSingleBlindPreview } from "@/domain/quoteMath";
import type {
  BomOverrideInput,
  QuickQuoteResult,
  QuickQuoteVariant,
  SyncBundle,
} from "@/types/domain";

export function estimateQuickQuoteOffline(params: {
  widthCm: number;
  heightCm: number;
  productId: string | null;
  categoryId: string | null;
  modelFilter: string | null;
  bomTemplateId: string | null;
  bomOverride: BomOverrideInput[] | null;
  bundle: SyncBundle | null;
}): QuickQuoteResult {
  const { widthCm, heightCm, productId, categoryId, modelFilter, bomTemplateId, bomOverride, bundle } =
    params;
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
  const products = bundle?.products ?? [];
  const markup = Number(settings?.default_markup_multiplier ?? 2.45);
  const taxEnabled = settings?.default_tax_enabled ?? true;
  const taxRate = Number(settings?.default_tax_rate ?? 0.16);
  const defClear = Number(settings?.default_clearance_top_cm ?? 10);

  const grouped = new Map<string, QuickQuoteVariant>();
  const warnings: string[] = [];
  let hasStale = false;

  for (const fab of fabrics) {
    const prod = products.find((p) => p.id === fab.product_id) ?? null;
    const modelName = (fab.model || fab.name || "ESTÁNDAR").trim();
    const key = `${fab.product_id ?? ""}::${modelName.toUpperCase()}`;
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
        manual_lienzos: null,
        lienzo_override_reason: "",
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
    const tax = taxEnabled ? Math.round(net * taxRate * 100) / 100 : 0;
    const total = Math.round((net + tax) * 100) / 100;
    const vWarns = [...res.warnings];
    if (res.stalePriceWarning) {
      hasStale = true;
      if (res.staleWarningMessage && !vWarns.includes(res.staleWarningMessage)) {
        vWarns.push(res.staleWarningMessage);
      }
    }
    for (const w of vWarns) {
      if (!warnings.includes(w)) warnings.push(w);
    }

    const existing = grouped.get(key);
    if (!existing || total < Number(existing.estimated_total_with_tax)) {
      grouped.set(key, {
        product_id: prod?.id ?? fab.product_id ?? null,
        product_code: prod?.product_code ?? null,
        product_name: prod?.name ?? null,
        model: modelName,
        representative_color: fab.color_variant ?? null,
        sample_material_id: fab.id,
        selected_roll_width_cm: res.selectedRollWidthCm ? String(res.selectedRollWidthCm) : null,
        lienzos: res.appliedLienzos,
        is_rotated: res.isRotated,
        estimated_net_total: String(net),
        estimated_tax_amount: String(tax),
        estimated_total_with_tax: String(total),
        has_stale_prices: res.stalePriceWarning,
        warnings: vWarns,
      });
    }
  }

  const variants = Array.from(grouped.values()).sort(
    (a, b) => Number(a.estimated_total_with_tax) - Number(b.estimated_total_with_tax),
  );
  const totals = variants.map((v) => Number(v.estimated_total_with_tax));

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
