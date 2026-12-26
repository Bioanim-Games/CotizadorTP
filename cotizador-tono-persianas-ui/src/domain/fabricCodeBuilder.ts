import type { MaterialType, PurchaseItemKind } from "@/types/domain";

function cleanAsciiTokens(raw: string): string[] {
  return (raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function make3CharToken(raw: string, fallback: string): string {
  const words = cleanAsciiTokens(raw).filter((w) => !["DE", "DEL", "LA", "EL", "CON", "PARA"].includes(w));
  if (words.length === 0) return fallback;
  if (words.length === 1) return words[0].slice(0, 3);
  if (words.length === 2) return `${words[0].slice(0, 2)}${words[1].slice(0, 1)}`.slice(0, 3);
  return `${words[0][0]}${words[1][0]}${words[2][0]}`.slice(0, 3);
}

function resolveFabricFamilyCode(familyOrProductType?: string | null): string {
  const upper = cleanAsciiTokens(familyOrProductType || "").join(" ");
  if (upper.includes("SHEER")) return "SH";
  if (upper.includes("ROLLER") || upper.includes("ENROLLABLE")) return "RL";
  if (upper.includes("CORTINA")) return "CT";
  if (upper.includes("ROMANA")) return "RM";
  if (upper.includes("VERTICAL")) return "VT";
  return "PR";
}

/**
 * Standard fabric code format including color & roll width:
 * TL-[FAM]-[MOD3]-[COL3]-[ANCHO] (e.g. TL-RL-BLL-IVO-200, TL-SH-WOO-OXF-300).
 */
export function suggestFabricCode(params: {
  familyOrProductType?: string | null;
  model?: string | null;
  color?: string | null;
  rollWidthCm?: string | number | null;
  fallbackName?: string | null;
}): string {
  const fam = resolveFabricFamilyCode(params.familyOrProductType || params.fallbackName);
  const mod = make3CharToken(params.model || params.fallbackName || "", "STD");
  const col = make3CharToken(params.color || "", "COL");
  const wNum = Number(params.rollWidthCm);
  const widthPart = Number.isFinite(wNum) && wNum > 0 ? String(Math.round(wNum)) : "NA";
  return `TL-${fam}-${mod}-${col}-${widthPart}`;
}

export function suggestCatalogItemCode(params: {
  kind: PurchaseItemKind;
  matType: MaterialType;
  name: string;
  supplierCode: string;
  productType?: string | null;
  model?: string | null;
  color?: string | null;
  rollWidthCm?: string | number | null;
}): string {
  const { kind, matType, name, supplierCode, productType, model, color, rollWidthCm } = params;
  if (kind === "MATERIAL" && (matType === "FABRIC" || matType === "REPAIR")) {
    return suggestFabricCode({
      familyOrProductType: productType,
      model,
      color,
      rollWidthCm,
      fallbackName: name,
    });
  }

  const words = cleanAsciiTokens(name).filter(
    (w) => w.length >= 2 && !["DE", "PARA", "CON", "EL", "LA"].includes(w),
  );
  const desc = (words.slice(0, 2).join("") || "ITEM").slice(0, 6);
  const prov = (supplierCode || "GEN").toUpperCase().slice(0, 4);
  if (kind === "TOOL") return `HER-${desc}-${prov}`;

  const cleanUpper = words.join(" ");
  let prefix = "ACC";
  if (matType === "CONSUMABLE") prefix = "CSM";
  else if (cleanUpper.includes("TUBO")) prefix = "TUB";
  else if (cleanUpper.includes("COFRE") || cleanUpper.includes("FACIA")) prefix = "COF";
  else if (cleanUpper.includes("CADENA")) prefix = "CAD";
  else if (cleanUpper.includes("CLUTCH")) prefix = "CLU";
  else if (cleanUpper.includes("CONTRAPESO")) prefix = "CON";
  else if (cleanUpper.includes("SOPORTE")) prefix = "SOP";
  return `${prefix}-${desc}-${prov}`;
}

export function quickQuoteVariantKey(v: { model: string; color_variant?: string | null }): string {
  return `${v.model.trim().toUpperCase()}::${(v.color_variant ?? "").trim().toUpperCase()}`;
}
