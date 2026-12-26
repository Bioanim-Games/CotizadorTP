import { canManageQuoteDraft, createEmptyDraft, hasUserChanges } from "@/domain/folioUtils";
import type {
  BomOverrideInput,
  DraftBlind,
  QuoteDraftRecord,
  SyncBundle,
  UserProfile,
} from "@/types/domain";

export interface QuickQuoteTransferItem {
  model: string;
  colorVariant: string | null;
  fabricSku: string;
  manualLienzos: number | null;
}

export interface QuickQuoteTransferPayload {
  widthCm: number;
  heightCm: number;
  productId: string | null;
  categoryId: string | null;
  bomTemplateId: string | null;
  bomItemsOverride: BomOverrideInput[] | null;
  items: QuickQuoteTransferItem[];
}

export type QuoteDestinationKind =
  | "CLEAN_NEW"
  | "DRAFT_DIRTY"
  | "SENT_WARNING"
  | "BLOCKED_READONLY";

export function classifyQuoteDestination(
  draft: QuoteDraftRecord,
  bundle: SyncBundle | null,
  user: UserProfile | null | undefined,
): QuoteDestinationKind {
  const canEdit = canManageQuoteDraft(draft, user);
  if (!canEdit || draft.status === "VENDIDA" || draft.status === "CANCELADA") {
    return "BLOCKED_READONLY";
  }
  if (draft.status === "ENVIADA") {
    return "SENT_WARNING";
  }
  if (hasUserChanges(draft, bundle)) {
    return "DRAFT_DIRTY";
  }
  return "CLEAN_NEW";
}

function cloneBomOverrides(overrides: BomOverrideInput[] | null): BomOverrideInput[] | null {
  if (!overrides) return null;
  return overrides
    .filter((ov) => !ov.is_blank_row && (ov.material_id || (ov.custom_name ?? "").trim().length > 0))
    .map((ov) => ({
      ...ov,
      localLineId: crypto.randomUUID(),
    }));
}

export function buildDraftBlindsFromQuickQuote(
  payload: QuickQuoteTransferPayload,
  bundle: SyncBundle | null,
): DraftBlind[] {
  const { widthCm, heightCm, productId, categoryId, bomTemplateId, bomItemsOverride, items } = payload;
  const defClear = Number(bundle?.settings.default_clearance_top_cm ?? 10);
  const products = (bundle?.products ?? []).filter((p) => p.is_active);
  const materials = (bundle?.materials ?? []).filter((m) => m.is_active);

  const matchedProd =
    (productId ? products.find((p) => p.id === productId) : null) ??
    (categoryId ? products.find((p) => p.fabric_category_id === categoryId) : null) ??
    products[0] ??
    null;

  const prodMats = matchedProd ? materials.filter((m) => m.product_id === matchedProd.id) : [];

  return items.map((item) => {
    const chosenModel = item.model || prodMats.find((m) => m.model)?.model || "";
    const chosenColor =
      item.colorVariant ||
      prodMats.find(
        (m) =>
          (!chosenModel || (m.model ?? "").toLowerCase() === chosenModel.toLowerCase()) &&
          m.color_variant,
      )?.color_variant ||
      "";

    return {
      localBlindId: crypto.randomUUID(),
      room_label: "",
      product_id: matchedProd?.id ?? "",
      model: chosenModel,
      color_variant: chosenColor,
      material_id: "",
      manual_material_override: false,
      width_cm: widthCm,
      height_cm: heightCm,
      clearance_top_cm: defClear,
      clearance_bottom_cm: defClear,
      clearance_left_cm: defClear,
      clearance_right_cm: defClear,
      clearance_overrides: [],
      manual_lienzos: item.manualLienzos,
      lienzo_override_reason: item.manualLienzos ? "Ajustado en Modo Rápido" : "",
      bom_template_id: bomTemplateId ?? matchedProd?.default_bom_template_id ?? null,
      bom_items_override: cloneBomOverrides(bomItemsOverride),
      manual_unit_net_price: null,
      price_override_reason: "",
      quantity: 1,
    };
  });
}

export function createDraftFromQuickQuote(
  payload: QuickQuoteTransferPayload,
  bundle: SyncBundle | null,
  user: UserProfile | null | undefined,
): QuoteDraftRecord {
  const base = createEmptyDraft(bundle, user);
  base.blinds = buildDraftBlindsFromQuickQuote(payload, bundle);

  const visitCfg = bundle?.settings.default_visit_service;
  if (visitCfg?.auto_add ?? true) {
    base.service_items = [
      {
        localServiceId: crypto.randomUUID(),
        code_snapshot: visitCfg?.code || "VZ",
        description: visitCfg?.description || "VISITA PARA INSTALACIÓN (ZONA METROPOLITANA GDL)",
        quantity: 1,
        unit_price: Number(visitCfg?.unit_price ?? 200),
      },
    ];
  }

  return base;
}

export function appendQuickQuoteToDraft(
  currentDraft: QuoteDraftRecord,
  payload: QuickQuoteTransferPayload,
  bundle: SyncBundle | null,
): QuoteDraftRecord {
  const newBlinds = buildDraftBlindsFromQuickQuote(payload, bundle);
  return {
    ...currentDraft,
    blinds: [...currentDraft.blinds, ...newBlinds],
    syncStatus: currentDraft.serverId ? "PENDING_SYNC" : "LOCAL_ONLY",
  };
}
