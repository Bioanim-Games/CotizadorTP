/**
 * Pure TypeScript calculation preview mirroring FastAPI's authoritative 2-Layer engine
 * (Final Product -> Model -> Color -> Auto/Manual Cloth Roll SKU + Dynamic/Custom BOM).
 */
import {
  resolvePreviewBomLines,
  resolveTemplateForBlind,
  round2,
  type PreviewBomLine,
} from "@/domain/bomPreviewMath";
import { resolveBlindClothSkuOffline } from "@/domain/clothSkuResolver";
import type {
  BusinessSettings,
  DraftBlind,
  FinalProduct,
  Material,
  QuoteDraftRecord,
  SiblingSizePriceRef,
  SyncBundle,
} from "@/types/domain";

export type { PreviewBomLine };
export { formatClientProductName, paginateClientRows, round2 } from "@/domain/bomPreviewMath";

const ES_DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const ES_MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

export function formatSpanishDate(date = new Date()): string {
  return `${ES_DAYS[date.getDay()]}, ${date.getDate()} de ${ES_MONTHS[date.getMonth()]} de ${date.getFullYear()}`;
}

export interface PreviewBlindResult {
  localBlindId: string;
  product: FinalProduct | null;
  productCodeSnapshot: string;
  material: Material | null;
  recommendedMaterial: Material | null;
  recommendedRollWidthCm: number | null;
  availableRolls: Material[];
  rollOverrideWarning: string | null;
  effectiveWidthCm: number;
  effectiveDropCm: number;
  selectedRollWidthCm: number;
  isRotated: boolean;
  calculatedLienzos: number;
  appliedLienzos: number;
  fabricLinearMeters: number;
  fabricUnitPrice: number;
  stalePriceWarning: boolean;
  staleWarningMessage: string | null;
  siblingSizeSuggestion: SiblingSizePriceRef | null;
  fabricCost: number;
  hardwareCost: number;
  calculatedUnitNetPrice: number;
  unitNetPrice: number;
  lineTotalNet: number;
  pricePerM2: number;
  bomLines: PreviewBomLine[];
  bomDiverged: boolean;
  warnings: string[];
  validationErrors: string[];
}

export interface PreviewQuoteResult {
  blinds: PreviewBlindResult[];
  subtotal: number;
  discountAmount: number;
  taxableBase: number;
  taxAmount: number;
  calculatedTotal: number;
  finalTotal: number;
  totalBlindsCount: number;
  hasManualOverrides: boolean;
  hasStalePrices: boolean;
  overrideSummary: string[];
  multiBlindSavingsMeters: number;
  installments: Array<{ months: number; label: string; installmentAmount: number; financedTotal: number }>;
}

function stripLeadingEmoji(text: string | null | undefined): string | null {
  if (!text) return null;
  return text.replace(/^(?:\s|⚠️|💡)+/u, "").trim();
}

export function computeSingleBlindPreview(
  blind: DraftBlind,
  bundle: SyncBundle | null,
  markup: number,
  allowRotation = true,
): PreviewBlindResult {
  const settings: BusinessSettings | undefined = bundle?.settings;
  const defTop = Number(settings?.default_clearance_top_cm ?? 10);
  const defBot = Number(settings?.default_clearance_bottom_cm ?? 10);
  const defLeft = Number(settings?.default_clearance_left_cm ?? 10);
  const defRight = Number(settings?.default_clearance_right_cm ?? 10);
  const tube = Number(settings?.tube_allowance_cm ?? 30);

  const materials = bundle?.materials ?? [];
  const warnings: string[] = [];
  const validationErrors: string[] = [];

  const sideChecks: Array<["top" | "bottom" | "left" | "right", number, number, string]> = [
    ["top", blind.clearance_top_cm, defTop, "superior"],
    ["bottom", blind.clearance_bottom_cm, defBot, "inferior"],
    ["left", blind.clearance_left_cm, defLeft, "izquierdo"],
    ["right", blind.clearance_right_cm, defRight, "derecho"],
  ];
  for (const [side, val, defVal, label] of sideChecks) {
    if (val < defVal) {
      const ov = blind.clearance_overrides.find((o) => o.side === side);
      if (!ov || ov.reason.trim().length < 3) {
        validationErrors.push(`Falta motivo para holgura ${label} (${val} cm < ${defVal} cm).`);
      }
    }
  }

  const effectiveWidthCm = blind.width_cm + blind.clearance_left_cm + blind.clearance_right_cm;
  const effectiveDropCm = blind.height_cm + blind.clearance_top_cm + blind.clearance_bottom_cm + tube;

  const {
    product,
    material: mat,
    layout: best,
    recommendedMaterial,
    recommendedLayout,
    availableRolls,
    rollOverrideWarning,
  } = resolveBlindClothSkuOffline(blind, bundle, effectiveWidthCm, effectiveDropCm, allowRotation);

  if (mat?.max_width_cm && effectiveWidthCm > Number(mat.max_width_cm)) {
    warnings.push(`El ancho efectivo (${effectiveWidthCm} cm) excede el límite físico (${mat.max_width_cm} cm).`);
  }
  if (mat?.max_height_cm && effectiveDropCm > Number(mat.max_height_cm)) {
    warnings.push(`El alto efectivo (${effectiveDropCm} cm) excede el límite físico (${mat.max_height_cm} cm).`);
  }

  let appliedLienzos = best.lienzos;
  let isRotated = best.rotated;
  let fabricLinearMeters = best.meters;
  if (blind.manual_lienzos !== null && blind.manual_lienzos !== best.lienzos) {
    appliedLienzos = blind.manual_lienzos;
    isRotated = false;
    fabricLinearMeters = Number(((appliedLienzos * effectiveDropCm) / 100).toFixed(4));
  }

  const fabricUnitPrice = Number(mat?.effective_price?.effective_base_unit_price ?? 0);
  const stalePriceWarning = Boolean(mat?.effective_price?.stale_price_warning);
  const staleWarningMessage = stripLeadingEmoji(mat?.effective_price?.warning_message);
  const rawSibling = mat?.effective_price?.sibling_size_suggestion ?? null;
  const siblingSizeSuggestion = rawSibling
    ? { ...rawSibling, suggestion_message: stripLeadingEmoji(rawSibling.suggestion_message) || rawSibling.suggestion_message }
    : null;

  const tpl = resolveTemplateForBlind(bundle?.bom_templates ?? [], product, mat, blind.bom_template_id);
  const { bomLines, bomDiverged } = resolvePreviewBomLines({
    blind,
    materials,
    template: tpl,
    effectiveWidthCm,
    effectiveDropCm,
    appliedLienzos,
  });

  const fabricCost = round2(fabricLinearMeters * fabricUnitPrice);
  const hardwareCost = round2(bomLines.reduce((acc, l) => acc + l.line_cost, 0));
  const calculatedUnitNetPrice = round2((fabricCost + hardwareCost) * markup);
  const unitNetPrice =
    blind.manual_unit_net_price !== null ? round2(blind.manual_unit_net_price) : calculatedUnitNetPrice;
  const lineTotalNet = round2(unitNetPrice * blind.quantity);
  const areaM2 = (blind.width_cm / 100) * (blind.height_cm / 100);
  const pricePerM2 = areaM2 > 0 ? round2(unitNetPrice / areaM2) : 0;

  return {
    localBlindId: blind.localBlindId,
    product,
    productCodeSnapshot: product?.product_code ?? mat?.internal_code ?? "---",
    material: mat,
    recommendedMaterial,
    recommendedRollWidthCm: recommendedLayout?.rollWidth ?? null,
    availableRolls,
    rollOverrideWarning,
    effectiveWidthCm,
    effectiveDropCm,
    selectedRollWidthCm: best.rollWidth,
    isRotated,
    calculatedLienzos: best.lienzos,
    appliedLienzos,
    fabricLinearMeters,
    fabricUnitPrice,
    stalePriceWarning,
    staleWarningMessage,
    siblingSizeSuggestion,
    fabricCost,
    hardwareCost,
    calculatedUnitNetPrice,
    unitNetPrice,
    lineTotalNet,
    pricePerM2,
    bomLines,
    bomDiverged,
    warnings,
    validationErrors,
  };
}

export function computeQuotePreview(draft: QuoteDraftRecord, bundle: SyncBundle | null): PreviewQuoteResult {
  const defaultMarkup = Number(bundle?.settings.default_markup_multiplier ?? 2.45);
  const blinds = draft.blinds.map((b) => computeSingleBlindPreview(b, bundle, draft.markup_multiplier));

  const overrideSummary: string[] = [];
  if (Math.abs(draft.markup_multiplier - defaultMarkup) > 0.001) {
    overrideSummary.push(`Multiplicador: ${defaultMarkup} → ${draft.markup_multiplier}`);
  }
  for (const [i, b] of blinds.entries()) {
    const src = draft.blinds[i];
    if (src.manual_material_override && b.recommendedMaterial && b.material && b.material.id !== b.recommendedMaterial.id) {
      overrideSummary.push(`Persiana ${i + 1}: Rollo manual ${b.material.internal_code}`);
    }
    if (b.appliedLienzos !== b.calculatedLienzos) {
      overrideSummary.push(`Persiana ${i + 1}: Lienzos ${b.calculatedLienzos} → ${b.appliedLienzos}`);
    }
    if (src.manual_unit_net_price !== null && src.manual_unit_net_price !== b.calculatedUnitNetPrice) {
      overrideSummary.push(`Persiana ${i + 1}: Precio neto $${b.calculatedUnitNetPrice} → $${b.unitNetPrice}`);
    }
    if (b.bomDiverged) {
      overrideSummary.push(`Persiana ${i + 1}: Lista de insumos modificada manualmente`);
    }
    if (src.clearance_overrides.length > 0) {
      overrideSummary.push(`Persiana ${i + 1}: Holguras ajustadas manualmente`);
    }
  }

  const blindsSub = blinds.reduce((s, b) => s + b.lineTotalNet, 0);
  const srvSub = draft.service_items.reduce((s, x) => s + round2(x.quantity * x.unit_price), 0);
  const subtotal = round2(blindsSub + srvSub);

  let discountAmount = 0;
  if (draft.discount_type === "PERCENT") discountAmount = round2(subtotal * (draft.discount_value / 100));
  else if (draft.discount_type === "FIXED") discountAmount = round2(Math.min(subtotal, draft.discount_value));

  const taxableBase = round2(Math.max(0, subtotal - discountAmount));
  const taxAmount = draft.tax_enabled ? round2(taxableBase * draft.tax_rate) : 0;
  const finalTotal = round2(taxableBase + taxAmount);

  const plans = (bundle?.settings.installment_plans ?? []).filter((p) => p.is_active);
  const installments = plans.map((p) => {
    const financedTotal = round2(finalTotal * (1 + Number(p.commission_rate)));
    return {
      months: p.months,
      label: p.label,
      financedTotal,
      installmentAmount: round2(financedTotal / p.months),
    };
  });

  return {
    blinds,
    subtotal,
    discountAmount,
    taxableBase,
    taxAmount,
    calculatedTotal: finalTotal,
    finalTotal,
    totalBlindsCount: draft.blinds.reduce((sum, b) => sum + b.quantity, 0),
    hasManualOverrides: overrideSummary.length > 0,
    hasStalePrices: blinds.some((b) => b.stalePriceWarning || b.bomLines.some((l) => l.stale_price_warning)),
    overrideSummary,
    multiBlindSavingsMeters: 0,
    installments,
  };
}
