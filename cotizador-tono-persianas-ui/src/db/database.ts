import Dexie, { type Table } from "dexie";
import type { PendingPdfUpload, QuoteDraftRecord, SyncBundle } from "@/types/domain";

export interface CatalogCacheEntry {
  key: string;
  bundle: SyncBundle;
  updatedAt: string;
}

export interface PendingSyncOp {
  id?: number;
  entityType: "QUOTE";
  localId: string;
  createdAt: string;
}

class TonoPersianasDB extends Dexie {
  catalog_cache!: Table<CatalogCacheEntry, string>;
  quote_drafts!: Table<QuoteDraftRecord, string>;
  pending_sync_ops!: Table<PendingSyncOp, number>;
  pending_pdf_uploads!: Table<PendingPdfUpload, number>;

  constructor() {
    super("tono_persianas_cotizador_v1");
    this.version(1).stores({
      catalog_cache: "key",
      quote_drafts: "localId, folioBase, updatedAt, syncStatus",
      pending_sync_ops: "++id, entityType, localId, createdAt",
      pending_pdf_uploads: "++id, localQuoteId, folioBase, status, createdAt",
    });
  }
}

export const db = new TonoPersianasDB();

export async function getCachedBundle(): Promise<SyncBundle | null> {
  const row = await db.catalog_cache.get("sync_bundle");
  if (!row) return null;
  return {
    ...row.bundle,
    products: row.bundle.products ?? [],
    categories: row.bundle.categories ?? [],
    materials: row.bundle.materials ?? [],
    bom_templates: row.bundle.bom_templates ?? [],
  };
}

function normalizeDraft(raw: QuoteDraftRecord): QuoteDraftRecord {
  return {
    ...raw,
    folioBase: raw.folioBase ?? "",
    folioDisplay: raw.folioDisplay ?? "BORRADOR — Sin folio",
    isFolioFinalized: Boolean(raw.isFolioFinalized),
    ownerUserId: raw.ownerUserId ?? null,
    ownerName: raw.ownerName ?? "",
    sentAt: raw.sentAt ?? null,
    cancelledFromStatus: raw.cancelledFromStatus ?? null,
    client_name_snapshot: raw.client_name_snapshot ?? "",
    client_address_snapshot: raw.client_address_snapshot ?? "",
    client_phone_snapshot: raw.client_phone_snapshot ?? "",
    observations: raw.observations ?? "",
    discount_code: raw.discount_code ?? "",
    discount_label: raw.discount_label ?? "",
    markup_override_reason: raw.markup_override_reason ?? "",
    total_override_reason: raw.total_override_reason ?? "",
    blinds: (raw.blinds ?? []).map((b) => ({
      ...b,
      room_label: b.room_label ?? "",
      product_id: b.product_id ?? "",
      model: b.model ?? "",
      color_variant: b.color_variant ?? "",
      material_id: b.material_id ?? "",
      manual_material_override: Boolean(b.manual_material_override),
      clearance_overrides: b.clearance_overrides ?? [],
      lienzo_override_reason: b.lienzo_override_reason ?? "",
      price_override_reason: b.price_override_reason ?? "",
    })),
    service_items: raw.service_items ?? [],
  };
}

export async function saveCachedBundle(bundle: SyncBundle): Promise<void> {
  await db.catalog_cache.put({
    key: "sync_bundle",
    bundle,
    updatedAt: new Date().toISOString(),
  });
}

export async function saveLocalDraft(draft: QuoteDraftRecord): Promise<void> {
  await db.quote_drafts.put({
    ...draft,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteLocalDraft(localId: string): Promise<void> {
  await db.quote_drafts.delete(localId);
}

export async function deleteLocalDraftByServerId(serverId: string): Promise<void> {
  const all = await db.quote_drafts.toArray();
  const ids = all.filter((d) => d.serverId === serverId).map((d) => d.localId);
  if (ids.length > 0) {
    await db.quote_drafts.bulkDelete(ids);
  }
}

export async function listLocalDrafts(): Promise<QuoteDraftRecord[]> {
  const rows = await db.quote_drafts.orderBy("updatedAt").reverse().toArray();
  return rows.map(normalizeDraft);
}

export async function queueOfflinePdfUpload(entry: Omit<PendingPdfUpload, "id">): Promise<number> {
  return db.pending_pdf_uploads.add(entry);
}

export async function countPendingPdfs(): Promise<number> {
  return db.pending_pdf_uploads.count();
}
