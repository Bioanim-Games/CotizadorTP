import type { DraftBlind, FinalProduct, Material, SyncBundle } from "@/types/domain";

export interface LayoutChoice {
  meters: number;
  lienzos: number;
  rollWidth: number;
  rotated: boolean;
}

export interface ClothResolutionResult {
  product: FinalProduct | null;
  material: Material | null;
  layout: LayoutChoice;
  recommendedMaterial: Material | null;
  recommendedLayout: LayoutChoice | null;
  availableRolls: Material[];
  rollOverrideWarning: string | null;
}

export function getMaterialRollWidths(mat: Material): number[] {
  const set = new Set<number>();
  for (const rw of mat.roll_widths ?? []) {
    if (rw.is_active && Number(rw.roll_width_cm) > 0) set.add(Number(rw.roll_width_cm));
  }
  if (mat.roll_width_cm && Number(mat.roll_width_cm) > 0) {
    set.add(Number(mat.roll_width_cm));
  }
  return Array.from(set).sort((a, b) => a - b);
}

export function evaluateLayoutForMaterial(
  mat: Material | null,
  effectiveWidthCm: number,
  effectiveDropCm: number,
  allowRotation = true,
): LayoutChoice {
  const widths = mat ? getMaterialRollWidths(mat) : [];
  const candidateWidths = widths.length > 0 ? widths : [effectiveWidthCm];
  let best: LayoutChoice = {
    meters: Infinity,
    lienzos: 1,
    rollWidth: candidateWidths[0],
    rotated: false,
  };
  for (const w of candidateWidths) {
    if (allowRotation && mat?.is_rotatable && w >= effectiveDropCm) {
      const m = Number((effectiveWidthCm / 100).toFixed(4));
      if (m < best.meters) best = { meters: m, lienzos: 1, rollWidth: w, rotated: true };
    }
    const lienzos = Math.max(1, Math.ceil(effectiveWidthCm / w));
    const m = Number(((lienzos * effectiveDropCm) / 100).toFixed(4));
    if (m < best.meters) best = { meters: m, lienzos, rollWidth: w, rotated: false };
  }
  return best;
}

function scoreCandidate(
  mat: Material,
  lay: LayoutChoice,
  manualLienzos: number | null,
  effectiveDropCm: number,
): number[] {
  const appliedLienzos = manualLienzos !== null ? manualLienzos : lay.lienzos;
  const meters =
    manualLienzos !== null && manualLienzos !== lay.lienzos
      ? Number(((appliedLienzos * effectiveDropCm) / 100).toFixed(4))
      : lay.meters;
  const staleRank = mat.effective_price?.stale_price_warning ? 1 : 0;
  const unitPrice = Number(mat.effective_price?.effective_base_unit_price ?? 0);
  return [appliedLienzos, meters, lay.rollWidth, staleRank, meters * unitPrice];
}

function compareTuple(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function pickOptimalCandidate(
  candidates: Material[],
  effectiveWidthCm: number,
  effectiveDropCm: number,
  manualLienzos: number | null,
  allowRotation = true,
): { mat: Material; lay: LayoutChoice } | null {
  if (candidates.length === 0) return null;
  let bestMat = candidates[0];
  let bestLay = evaluateLayoutForMaterial(bestMat, effectiveWidthCm, effectiveDropCm, allowRotation);
  let bestScore = scoreCandidate(bestMat, bestLay, manualLienzos, effectiveDropCm);

  for (let i = 1; i < candidates.length; i += 1) {
    const m = candidates[i];
    const lay = evaluateLayoutForMaterial(m, effectiveWidthCm, effectiveDropCm, allowRotation);
    const sc = scoreCandidate(m, lay, manualLienzos, effectiveDropCm);
    if (compareTuple(sc, bestScore) < 0) {
      bestMat = m;
      bestLay = lay;
      bestScore = sc;
    }
  }
  return { mat: bestMat, lay: bestLay };
}

/**
 * 2-Layer SKU Resolver mirroring backend `cloth_sku_resolver.py`:
 * Picks the recommended Cloth Material SKU and supports manual roll override with impact warning.
 */
export function resolveBlindClothSkuOffline(
  blind: DraftBlind,
  bundle: SyncBundle | null,
  effectiveWidthCm: number,
  effectiveDropCm: number,
  allowRotation = true,
): ClothResolutionResult {
  const products = bundle?.products ?? [];
  const materials = bundle?.materials ?? [];

  const product = blind.product_id
    ? products.find((p) => p.id === blind.product_id) ?? null
    : null;
  const isRepair = Boolean(blind.is_service_item) || product?.catalog_kind === "SERVICE";

  const allActiveFabrics = materials.filter(
    (m) => m.is_active && (m.material_type === "FABRIC" || m.material_type === "REPAIR"),
  );
  const productCandidates = blind.product_id
    ? materials.filter((m) => m.product_id === blind.product_id && m.is_active)
    : [];

  const hasModelFilter = (blind.model ?? "").trim().length > 0;
  const hasColorFilter = (blind.color_variant ?? "").trim().length > 0;

  const filterByModelColor = (pool: Material[]) => {
    let list = [...pool];
    if (hasModelFilter) {
      const targetModel = (blind.model ?? "").trim().toUpperCase();
      list = list.filter((m) => (m.model ?? "").trim().toUpperCase() === targetModel);
    }
    if (hasColorFilter) {
      const targetColor = (blind.color_variant ?? "").trim().toUpperCase();
      list = list.filter((m) => (m.color_variant ?? "").trim().toUpperCase() === targetColor);
    }
    return list;
  };

  let exactCandidates = blind.product_id
    ? filterByModelColor(productCandidates)
    : isRepair && (hasModelFilter || hasColorFilter)
      ? filterByModelColor(allActiveFabrics)
      : [];
  if (isRepair && exactCandidates.length === 0 && (hasModelFilter || hasColorFilter)) {
    exactCandidates = filterByModelColor(allActiveFabrics);
  }

  // Strict color lock: only roll widths of the EXACT same (model, color) may be compared or selected.
  const availableRolls =
    blind.product_id || isRepair ? exactCandidates : allActiveFabrics;

  const optimal = pickOptimalCandidate(
    exactCandidates,
    effectiveWidthCm,
    effectiveDropCm,
    blind.manual_lienzos,
    allowRotation,
  );

  // Manual roll override explicitly chosen by user (strictly within the same color)
  if (blind.manual_material_override && blind.material_id) {
    const manualMat = materials.find((m) => m.id === blind.material_id) ?? null;
    const sameColor =
      !hasColorFilter ||
      (manualMat?.color_variant ?? "").trim().toUpperCase() ===
        (blind.color_variant ?? "").trim().toUpperCase();
    if (manualMat && sameColor) {
      const manualLay = evaluateLayoutForMaterial(manualMat, effectiveWidthCm, effectiveDropCm, allowRotation);
      const recMat = optimal?.mat ?? null;
      const recLay = optimal?.lay ?? null;
      let rollOverrideWarning: string | null = null;
      if (recMat && recLay && recMat.id !== manualMat.id) {
        if (manualLay.rollWidth < recLay.rollWidth) {
          rollOverrideWarning =
            `Seleccionaste un rollo más angosto (${manualLay.rollWidth} cm vs ${recLay.rollWidth} cm recomendado). ` +
            `Esto afecta el cálculo: ${manualLay.lienzos} lienzo(s), ${manualLay.meters} m de tela.`;
        } else if (manualLay.rollWidth > recLay.rollWidth) {
          rollOverrideWarning =
            `Seleccionaste un rollo más ancho (${manualLay.rollWidth} cm vs ${recLay.rollWidth} cm recomendado). ` +
            `Verifica el precio por metro y la merma en el cálculo.`;
        } else {
          rollOverrideWarning = `Estás usando un rollo distinto al recomendado (${recMat.internal_code}).`;
        }
      }
      const resolvedProd = isRepair
        ? product
        : product ?? (manualMat.product_id ? products.find((p) => p.id === manualMat.product_id) ?? null : null);
      return {
        product: resolvedProd,
        material: manualMat,
        layout: manualLay,
        recommendedMaterial: recMat,
        recommendedLayout: recLay,
        availableRolls,
        rollOverrideWarning,
      };
    }
  }

  if (blind.product_id || isRepair) {
    if (optimal) {
      return {
        product,
        material: optimal.mat,
        layout: optimal.lay,
        recommendedMaterial: optimal.mat,
        recommendedLayout: optimal.lay,
        availableRolls,
        rollOverrideWarning: null,
      };
    }
    return {
      product,
      material: null,
      layout: evaluateLayoutForMaterial(null, effectiveWidthCm, effectiveDropCm, allowRotation),
      recommendedMaterial: null,
      recommendedLayout: null,
      availableRolls: [],
      rollOverrideWarning: null,
    };
  }

  const mat = materials.find((m) => m.id === blind.material_id) ?? null;
  const fallbackProd = mat?.product_id ? products.find((p) => p.id === mat.product_id) ?? null : product;
  const lay = evaluateLayoutForMaterial(mat, effectiveWidthCm, effectiveDropCm, allowRotation);
  return {
    product: fallbackProd,
    material: mat,
    layout: lay,
    recommendedMaterial: mat,
    recommendedLayout: lay,
    availableRolls: mat ? [mat] : availableRolls,
    rollOverrideWarning: null,
  };
}

export function listCatalogFabricModelOptions(
  activeFabrics: Material[],
  products: FinalProduct[],
): Array<{ value: string; label: string; sublabel: string }> {
  const prodById = new Map<string, FinalProduct>();
  for (const p of products) prodById.set(p.id, p);
  const seen = new Map<string, { value: string; label: string; sublabel: string }>();
  for (const m of activeFabrics) {
    const mod = (m.model ?? "").trim();
    if (!mod) continue;
    const key = mod.toUpperCase();
    if (!seen.has(key)) {
      const p = m.product_id ? prodById.get(m.product_id) : undefined;
      seen.set(key, {
        value: mod,
        label: mod,
        sublabel: p ? `${p.product_code} · ${p.product_type}` : m.product_type ?? "Tela",
      });
    }
  }
  return Array.from(seen.values()).sort((a, b) => a.label.localeCompare(b.label, "es"));
}

export function listCatalogFabricColors(activeFabrics: Material[], modelName: string): string[] {
  const target = modelName.trim().toUpperCase();
  if (!target) return [];
  const set = new Set<string>();
  for (const m of activeFabrics) {
    if ((m.model ?? "").trim().toUpperCase() === target && m.color_variant?.trim()) {
      set.add(m.color_variant.trim());
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
}
