import type {
  BomTemplate,
  DraftBlind,
  DraftServiceItem,
  FinalProduct,
  Material,
} from "@/types/domain";

export interface PreviewBomLine {
  localLineId: string;
  material_id: string | null;
  is_custom_item: boolean;
  is_blank_row?: boolean;
  internal_code: string;
  name: string;
  quantity: number;
  unit: string;
  auto_unit_price: number;
  unit_price: number;
  manual_unit_price: number | null;
  line_cost: number;
  stale_price_warning: boolean;
  is_manual_edit: boolean;
}

export interface ClientQuoteRow {
  key: string;
  code: string;
  description: string;
  quantityDisplay: string;
  unitPrice: number;
  lineTotal: number;
  pricePerM2: number | null;
  isCourtesy?: boolean;
}

export interface PaginatedClientPage {
  pageNumber: number;
  totalPages: number;
  isFinalPage: boolean;
  rows: ClientQuoteRow[];
  broughtForward: number;
  pageSubtotal: number;
  cumulativeSubtotal: number;
}

const MAX_UNITS_SINGLE_PAGE = 9;
const MAX_UNITS_INTERMEDIATE_PAGE = 14;
const MAX_UNITS_FINAL_PAGE = 9;

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Mirror of backend `format_client_product_name`: appends model/color without repeating words. */
export function formatClientProductName(
  baseName: string,
  model?: string | null,
  colorVariant?: string | null,
): string {
  let result = (baseName || "").trim().replace(/\s+/g, " ");
  let upper = result.toUpperCase();

  const mod = (model || "").trim().replace(/\s+/g, " ");
  if (mod && !upper.includes(mod.toUpperCase()) && !["ESTANDAR", "ESTÁNDAR"].includes(mod.toUpperCase())) {
    result = result ? `${result} ${mod}` : mod;
    upper = result.toUpperCase();
  }

  const col = (colorVariant || "").trim().replace(/\s+/g, " ");
  if (
    col &&
    !upper.includes(col.toUpperCase()) &&
    !["ESTANDAR", "ESTÁNDAR", "UNICO", "ÚNICO"].includes(col.toUpperCase())
  ) {
    result = result ? `${result} ${col}` : col;
  }

  return result || "PERSIANA";
}

function rowWeight(desc: string): number {
  return desc.length > 68 ? 1.3 : 1.0;
}

export function paginateClientRows(rows: ClientQuoteRow[]): PaginatedClientPage[] {
  if (rows.length === 0) {
    return [
      {
        pageNumber: 1,
        totalPages: 1,
        isFinalPage: true,
        rows: [],
        broughtForward: 0,
        pageSubtotal: 0,
        cumulativeSubtotal: 0,
      },
    ];
  }

  const totalWeight = rows.reduce((sum, r) => sum + rowWeight(r.description), 0);
  if (totalWeight <= MAX_UNITS_SINGLE_PAGE) {
    const sum = rows.reduce((acc, r) => acc + r.lineTotal, 0);
    return [
      {
        pageNumber: 1,
        totalPages: 1,
        isFinalPage: true,
        rows,
        broughtForward: 0,
        pageSubtotal: sum,
        cumulativeSubtotal: sum,
      },
    ];
  }

  const chunks: ClientQuoteRow[][] = [];
  const remaining = [...rows];
  while (remaining.length > 0) {
    const remWeight = remaining.reduce((sum, r) => sum + rowWeight(r.description), 0);
    if (remWeight <= MAX_UNITS_FINAL_PAGE) {
      chunks.push(remaining.splice(0, remaining.length));
      break;
    }
    const pageRows: ClientQuoteRow[] = [];
    let used = 0;
    while (remaining.length > 0) {
      const w = rowWeight(remaining[0].description);
      if (pageRows.length > 0 && used + w > MAX_UNITS_INTERMEDIATE_PAGE) break;
      pageRows.push(remaining.shift()!);
      used += w;
    }
    chunks.push(pageRows);
    if (remaining.length === 0 && used > MAX_UNITS_FINAL_PAGE) {
      chunks.push([]);
    }
  }

  const totalPages = chunks.length;
  let running = 0;
  return chunks.map((chunk, i) => {
    const broughtForward = running;
    const pageSubtotal = chunk.reduce((acc, r) => acc + r.lineTotal, 0);
    running = broughtForward + pageSubtotal;
    return {
      pageNumber: i + 1,
      totalPages,
      isFinalPage: i + 1 === totalPages,
      rows: chunk,
      broughtForward,
      pageSubtotal,
      cumulativeSubtotal: running,
    };
  });
}

export interface ClientRowBlindSource {
  localBlindId: string;
  product: FinalProduct | null;
  productCodeSnapshot: string;
  isServiceItem: boolean;
  includeFabric: boolean;
  isCourtesy: boolean;
  material: Material | null;
  appliedLienzos: number;
  unitNetPrice: number;
  lineTotalNet: number;
  pricePerM2: number;
}

export function buildClientQuoteRows(
  draftBlinds: DraftBlind[],
  previewBlinds: ClientRowBlindSource[],
  serviceItems: DraftServiceItem[],
): ClientQuoteRow[] {
  return [
    ...previewBlinds.map((b, i) => {
      const src = draftBlinds[i];
      const customDesc = (src.custom_description ?? "").trim();
      const baseTitle =
        customDesc ||
        b.product?.name ||
        (b.isServiceItem ? "SERVICIO DE REPARACIÓN" : b.material?.name ?? "PERSIANA");
      const title = b.includeFabric
        ? formatClientProductName(
            baseTitle,
            src.model || b.material?.model,
            src.color_variant || b.material?.color_variant,
          )
        : customDesc || formatClientProductName(baseTitle, null, null);
      const hasDims = src.width_cm > 0 && src.height_cm > 0;
      const roomPart = src.room_label ? ` (${src.room_label})` : "";
      const lienzoWord = b.appliedLienzos === 1 ? "LIENZO" : "LIENZOS";
      const description = hasDims
        ? `${title}   ${b.appliedLienzos} ${lienzoWord}   ${(src.width_cm / 100).toFixed(2)}m X ${(src.height_cm / 100).toFixed(2)}m${roomPart}`
        : `${title}${roomPart}`;
      return {
        key: b.localBlindId,
        code: b.productCodeSnapshot,
        description,
        quantityDisplay: String(src.quantity),
        unitPrice: b.unitNetPrice,
        lineTotal: b.lineTotalNet,
        pricePerM2: hasDims ? b.pricePerM2 : null,
        isCourtesy: b.isCourtesy,
      };
    }),
    ...serviceItems.map((s) => ({
      key: s.localServiceId,
      code: s.code_snapshot,
      description: s.description,
      quantityDisplay: String(s.quantity),
      unitPrice: s.unit_price,
      lineTotal: s.is_courtesy ? 0 : s.quantity * s.unit_price,
      pricePerM2: null,
      isCourtesy: Boolean(s.is_courtesy),
    })),
  ];
}

export function resolveTemplateForBlind(
  templates: BomTemplate[],
  product: FinalProduct | null,
  mat: Material | null,
  explicitId: string | null,
  isServiceItem = false,
): BomTemplate | null {
  if (explicitId) return templates.find((t) => t.id === explicitId) ?? null;
  if (isServiceItem) return null;
  if (product?.default_bom_template_id) {
    const found = templates.find((t) => t.id === product.default_bom_template_id);
    if (found) return found;
  }
  const catId = product?.fabric_category_id ?? mat?.fabric_category_id;
  if (!catId) return null;
  return templates.find((t) => t.fabric_category_id === catId && t.is_master) ?? null;
}

export function resolvePreviewBomLines(params: {
  blind: DraftBlind;
  materials: Material[];
  template: BomTemplate | null;
  effectiveWidthCm: number;
  effectiveDropCm: number;
  appliedLienzos: number;
}): { bomLines: PreviewBomLine[]; bomDiverged: boolean } {
  const { blind, materials, template, effectiveWidthCm, effectiveDropCm, appliedLienzos } = params;
  const bomLines: PreviewBomLine[] = [];

  if (blind.bom_items_override) {
    for (const [idx, ov] of blind.bom_items_override.entries()) {
      const lineId = ov.localLineId || `ov-${idx}-${ov.material_id ?? "custom"}`;
      if (ov.is_blank_row && !ov.material_id && !(ov.custom_name ?? "").trim()) {
        bomLines.push({
          localLineId: lineId,
          material_id: null,
          is_custom_item: false,
          is_blank_row: true,
          internal_code: "",
          name: "",
          quantity: ov.quantity,
          unit: (ov.custom_unit ?? "pza").trim() || "pza",
          auto_unit_price: 0,
          unit_price: 0,
          manual_unit_price: ov.manual_unit_price ?? null,
          line_cost: 0,
          stale_price_warning: false,
          is_manual_edit: false,
        });
        continue;
      }
      if (!ov.material_id) {
        const up = Number(ov.manual_unit_price ?? 0);
        bomLines.push({
          localLineId: lineId,
          material_id: null,
          is_custom_item: true,
          is_blank_row: false,
          internal_code: "MANUAL",
          name: (ov.custom_name ?? "").trim() || "Insumo personalizado",
          quantity: ov.quantity,
          unit: (ov.custom_unit ?? "pza").trim() || "pza",
          auto_unit_price: 0,
          unit_price: up,
          manual_unit_price: ov.manual_unit_price ?? null,
          line_cost: round2(ov.quantity * up),
          stale_price_warning: false,
          is_manual_edit: true,
        });
        continue;
      }

      const m = materials.find((x) => x.id === ov.material_id);
      if (!m) continue;
      const autoUp = Number(m.effective_price?.effective_base_unit_price ?? 0);
      const hasManualPrice = ov.manual_unit_price !== undefined && ov.manual_unit_price !== null;
      const effectiveUp = hasManualPrice ? Number(ov.manual_unit_price) : autoUp;
      bomLines.push({
        localLineId: lineId,
        material_id: m.id,
        is_custom_item: false,
        internal_code: m.internal_code,
        name: m.name,
        quantity: ov.quantity,
        unit: m.base_unit_of_measure,
        auto_unit_price: autoUp,
        unit_price: effectiveUp,
        manual_unit_price: hasManualPrice ? effectiveUp : null,
        line_cost: round2(ov.quantity * effectiveUp),
        stale_price_warning: hasManualPrice ? false : Boolean(m.effective_price?.stale_price_warning),
        is_manual_edit: ov.is_manual_edit || hasManualPrice,
      });
    }
    return { bomLines, bomDiverged: true };
  }

  if (template) {
    for (const [idx, item] of template.items.entries()) {
      const m = materials.find((x) => x.id === item.material_id);
      if (!m) continue;
      const factor = Number(item.quantity_factor);
      let qty = factor;
      if (item.calc_rule === "PER_LINEAR_METER_WIDTH") qty = (effectiveWidthCm / 100) * factor;
      else if (item.calc_rule === "PER_LINEAR_METER_HEIGHT") qty = (effectiveDropCm / 100) * factor;
      else if (item.calc_rule === "PER_LIENZO") qty = appliedLienzos * factor;
      qty = Number(qty.toFixed(4));
      const up = Number(m.effective_price?.effective_base_unit_price ?? 0);
      bomLines.push({
        localLineId: `tpl-${idx}-${m.id}`,
        material_id: m.id,
        is_custom_item: false,
        internal_code: m.internal_code,
        name: m.name,
        quantity: qty,
        unit: m.base_unit_of_measure,
        auto_unit_price: up,
        unit_price: up,
        manual_unit_price: null,
        line_cost: round2(qty * up),
        stale_price_warning: Boolean(m.effective_price?.stale_price_warning),
        is_manual_edit: false,
      });
    }
  }

  return { bomLines, bomDiverged: false };
}
