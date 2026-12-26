import type { PreviewQuoteResult } from "@/domain/quoteMath";
import type {
  DraftBlind,
  Material,
  QuoteDraftRecord,
  ServerQuoteRecord,
  SyncBundle,
  UserProfile,
} from "@/types/domain";

function asciiUpper(text: string): string {
  return (text || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9\s]/g, "")
    .toUpperCase()
    .trim();
}

export function isAdminOrOwner(user: UserProfile | null | undefined): boolean {
  return user?.role === "owner" || user?.role === "admin";
}

export function canManageQuoteDraft(
  draft: Pick<QuoteDraftRecord, "ownerUserId">,
  user: UserProfile | null | undefined,
): boolean {
  if (!user) return false;
  if (isAdminOrOwner(user)) return true;
  return !draft.ownerUserId || draft.ownerUserId === user.id;
}

export function canReassignQuoteDraft(
  draft: Pick<QuoteDraftRecord, "ownerUserId" | "status" | "serverId">,
  user: UserProfile | null | undefined,
): boolean {
  if (!user || !draft.serverId) return false;
  if (draft.status === "VENDIDA") return isAdminOrOwner(user);
  return canManageQuoteDraft(draft, user);
}

export function canDeleteQuoteDraft(
  draft: Pick<QuoteDraftRecord, "ownerUserId" | "status" | "sentAt">,
  user: UserProfile | null | undefined,
): boolean {
  return canManageQuoteDraft(draft, user) && draft.status === "BORRADOR" && !draft.sentAt;
}

export function buildClientSlug(clientName: string): string {
  const words = asciiUpper(clientName).split(/\s+/).filter(Boolean);
  if (words.length === 0) return "CLIE";
  if (words.length === 1) return words[0].slice(0, 4);
  return `${words[0][0]}${words[words.length - 1].slice(0, 3)}`;
}

/** Obfuscated 2-digit phone tag: [last digit][third-from-last digit] (e.g. 3333773415 -> 54). */
export function buildObfuscatedPhoneTag(phone: string | null | undefined): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.length >= 3) {
    return `${digits[digits.length - 1]}${digits[digits.length - 3]}`;
  }
  if (digits.length === 2) {
    return `${digits[1]}${digits[0]}`;
  }
  return "";
}

export function buildOperatorTag(user: UserProfile): string {
  const code = asciiUpper(user.operator_code || "");
  if (code) return code.slice(0, 2);
  const words = asciiUpper(user.full_name).split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`;
  if (words.length === 1) return words[0].slice(0, 2);
  return "OP";
}

function classifyProductToken(
  materials: Array<Material | null>,
  totalBlinds: number,
  servicesCount: number,
): string {
  if (totalBlinds <= 0) return `${Math.max(1, servicesCount)}SV`;
  const families = new Set<string>();
  for (const mat of materials) {
    if (!mat) continue;
    const ptype = asciiUpper(mat.product_type || mat.name || "");
    if (mat.material_type === "REPAIR" || ptype.includes("REPARACION") || ptype.includes("RECORTE")) {
      families.add("RP");
    } else if (ptype.includes("SHEER")) {
      families.add("SH");
    } else if (ptype.includes("ROLLER") || ptype.includes("ENROLLABLE")) {
      families.add("RL");
    } else if (ptype.includes("CORTINA")) {
      families.add("CT");
    } else {
      families.add("PR");
    }
  }
  const fam = families.size === 0 ? "RP" : families.size === 1 ? Array.from(families)[0] : "MX";
  return `${totalBlinds}${fam}`;
}

export function buildOfflineMeaningfulFolio(
  draft: QuoteDraftRecord,
  preview: PreviewQuoteResult,
  user: UserProfile,
  date = new Date(),
): { folioBase: string; folioDisplay: string } {
  const yy = String(date.getFullYear() % 100).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const folioBlindsCount =
    preview.totalBlindsCount || draft.blinds.reduce((s, b) => s + b.quantity, 0);
  const prodToken = classifyProductToken(
    preview.blinds.filter((b) => !b.isServiceItem).map((b) => b.material),
    folioBlindsCount,
    draft.service_items.length,
  );
  const clientToken = `${buildClientSlug(draft.client_name_snapshot)}${buildObfuscatedPhoneTag(
    draft.client_phone_snapshot,
  )}`;
  const opToken = buildOperatorTag(user);
  const folioBase = `${yy}TP${mm}-${prodToken}-${clientToken}-${opToken}`;
  return { folioBase, folioDisplay: `${folioBase}-TEMP` };
}

export function formatClientHeaderText(
  name: string | null | undefined,
  address: string | null | undefined,
): string {
  const cleanName = (name ?? "").trim() || "SIN NOMBRE";
  const cleanAddress = (address ?? "").trim();
  return cleanAddress ? `${cleanName}, ${cleanAddress}` : cleanName;
}

export function getDefaultObservationsText(bundle: SyncBundle | null): string {
  return (bundle?.settings.default_observations ?? [])
    .map((s) => String(s).trim())
    .filter(Boolean)
    .join("\n");
}

export function parseObservationLines(observations: string | null | undefined): string[] {
  return (observations ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function createEmptyDraft(
  bundle: SyncBundle | null,
  user?: UserProfile | null,
): QuoteDraftRecord {
  const s = bundle?.settings;
  return {
    localId: crypto.randomUUID(),
    serverId: null,
    folioBase: "",
    folioDisplay: "BORRADOR — Sin folio",
    isFolioFinalized: false,
    status: "BORRADOR",
    ownerUserId: user?.id ?? null,
    ownerName: user?.full_name ?? "",
    sentAt: null,
    cancelledFromStatus: null,
    client_id: null,
    client_name_snapshot: "",
    client_address_snapshot: "",
    client_phone_snapshot: "",
    currency_code: s?.default_currency_code ?? "MXN",
    currency_suffix: s?.default_currency_suffix ?? "M.N.",
    tax_enabled: s?.default_tax_enabled ?? true,
    tax_label: s?.default_tax_label ?? "IVA",
    tax_rate: Number(s?.default_tax_rate ?? 0.16),
    markup_multiplier: Number(s?.default_markup_multiplier ?? 2.45),
    markup_override_reason: "",
    discount_code: "",
    discount_label: "",
    discount_type: "NONE",
    discount_value: 0,
    manual_total_amount: null,
    total_override_reason: "",
    observations: getDefaultObservationsText(bundle),
    blinds: [],
    service_items: [],
    visitServiceDismissed: false,
    updatedAt: new Date().toISOString(),
    syncStatus: "LOCAL_ONLY",
  };
}

export function hasUserChanges(draft: QuoteDraftRecord, bundle: SyncBundle | null): boolean {
  if (draft.serverId) return true;
  if ((draft.blinds ?? []).length > 0) return true;
  if ((draft.service_items ?? []).length > 0) return true;
  if ((draft.client_name_snapshot ?? "").trim().length > 0) return true;
  if ((draft.client_address_snapshot ?? "").trim().length > 0) return true;
  if ((draft.client_phone_snapshot ?? "").trim().length > 0) return true;
  const obsNorm = parseObservationLines(draft.observations).join("\n");
  const defaultObsNorm = parseObservationLines(getDefaultObservationsText(bundle)).join("\n");
  if (obsNorm.length > 0 && obsNorm !== defaultObsNorm) return true;
  if (draft.discount_type !== "NONE" && (draft.discount_value ?? 0) > 0) return true;
  const defMarkup = Number(bundle?.settings.default_markup_multiplier ?? 2.45);
  if (Math.abs((draft.markup_multiplier ?? defMarkup) - defMarkup) > 0.001) return true;
  return false;
}

export function getIncompleteStepForDraft(
  draft: QuoteDraftRecord,
  preview: PreviewQuoteResult,
): 1 | 2 | 3 | 4 {
  if (draft.status !== "BORRADOR") return 4;
  if ((draft.blinds ?? []).length === 0 && (draft.service_items ?? []).length === 0) return 1;
  if (preview.blinds.some((b) => b.validationErrors.length > 0 || (b.includeFabric && !b.material))) {
    return 1;
  }
  const cname = (draft.client_name_snapshot ?? "").trim();
  if (!cname || cname.toLowerCase() === "cliente sin nombre") return 2;
  return 4;
}

export function serverQuoteToDraft(
  sq: ServerQuoteRecord,
  bundle: SyncBundle | null,
): QuoteDraftRecord {
  const materials = bundle?.materials ?? [];
  const products = bundle?.products ?? [];
  const blinds: DraftBlind[] = (sq.blinds ?? []).map((b) => {
    const mat = b.material_id ? materials.find((m) => m.id === b.material_id) : undefined;
    const explicitProd = b.product_id ? products.find((p) => p.id === b.product_id) : undefined;
    const includeFabric = b.include_fabric !== false && Boolean(b.material_id);
    const isServiceItem =
      b.is_service_item !== undefined
        ? Boolean(b.is_service_item)
        : explicitProd?.catalog_kind === "SERVICE" || mat?.material_type === "REPAIR" || !includeFabric;
    const prodId = b.product_id ?? (isServiceItem ? "" : mat?.product_id ?? "");
    const blindBoms = (sq.bom_items ?? []).filter((bi) => bi.quote_blind_id === b.id);
    const hasManualBom = blindBoms.some(
      (bi) => bi.is_manual_edit || bi.is_custom_item || bi.manual_unit_price != null,
    );
    return {
      localBlindId: b.id,
      room_label: b.room_label ?? "",
      product_id: prodId,
      custom_description: b.custom_description ?? "",
      model: mat?.model ?? "",
      color_variant: mat?.color_variant ?? "",
      material_id: b.material_id ?? "",
      manual_material_override: Boolean(b.manual_material_override),
      include_fabric: includeFabric,
      is_courtesy: Boolean(b.is_courtesy),
      courtesy_reason: "",
      is_service_item: isServiceItem,
      width_cm: Number(b.width_cm),
      height_cm: Number(b.height_cm),
      clearance_top_cm: Number(b.clearance_top_cm),
      clearance_bottom_cm: Number(b.clearance_bottom_cm),
      clearance_left_cm: Number(b.clearance_left_cm),
      clearance_right_cm: Number(b.clearance_right_cm),
      clearance_overrides: b.clearance_overrides ?? [],
      manual_lienzos:
        b.applied_lienzos !== b.calculated_lienzos ? b.applied_lienzos : null,
      lienzo_override_reason: b.lienzo_override_reason ?? "",
      bom_template_id: b.bom_template_id,
      bom_items_override: hasManualBom
        ? blindBoms.map((bi, idx) => ({
            localLineId: bi.id || `srv-bom-${idx}`,
            material_id: bi.material_id,
            custom_name: bi.is_custom_item ? bi.material_name_snapshot : undefined,
            custom_unit: bi.is_custom_item ? bi.unit_of_measure : undefined,
            quantity: Number(bi.quantity),
            manual_unit_price: bi.manual_unit_price != null ? Number(bi.manual_unit_price) : null,
            override_reason: bi.override_reason ?? undefined,
            is_manual_edit: bi.is_manual_edit,
          }))
        : null,
      manual_unit_net_price: null,
      price_override_reason: "",
      quantity: b.quantity,
    };
  });

  return {
    localId: `srv-${sq.id}`,
    serverId: sq.id,
    folioBase: sq.folio_base,
    folioDisplay: sq.is_folio_finalized ? sq.folio_display : "BORRADOR — Sin folio",
    isFolioFinalized: Boolean(sq.is_folio_finalized),
    status: sq.status,
    ownerUserId: sq.owner_user_id ?? sq.created_by ?? null,
    ownerName: sq.owner_name ?? "",
    sentAt: sq.sent_at ?? null,
    cancelledFromStatus: sq.cancelled_from_status ?? null,
    client_id: sq.client_id,
    client_name_snapshot: sq.client_name_snapshot ?? "",
    client_address_snapshot: sq.client_address_snapshot ?? "",
    client_phone_snapshot: sq.client_phone_snapshot ?? "",
    currency_code: sq.currency_code,
    currency_suffix: sq.currency_suffix,
    tax_enabled: sq.tax_enabled,
    tax_label: sq.tax_label,
    tax_rate: Number(sq.tax_rate),
    markup_multiplier: Number(sq.markup_multiplier),
    markup_override_reason: "",
    discount_code: sq.discount_code ?? "",
    discount_label: sq.discount_label ?? "",
    discount_type: sq.discount_type,
    discount_value: Number(sq.discount_value),
    manual_total_amount: null,
    total_override_reason: "",
    observations:
      sq.observations === null || sq.observations === undefined
        ? getDefaultObservationsText(bundle)
        : sq.observations,
    blinds,
    service_items: (sq.service_items ?? []).map((s) => ({
      localServiceId: s.id,
      code_snapshot: s.code_snapshot,
      description: s.description,
      quantity: Number(s.quantity),
      unit_price: Number(s.unit_price),
      is_courtesy: Boolean(s.is_courtesy),
    })),
    visitServiceDismissed: (sq.service_items ?? []).length === 0 && blinds.length > 0,
    updatedAt: sq.updated_at || sq.created_at,
    syncStatus: "SYNCED",
  };
}
