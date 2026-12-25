import { db, getCachedBundle, saveCachedBundle } from "@/db/database";
import { apiClient } from "@/services/apiClient";
import type { SyncBundle } from "@/types/domain";

export async function refreshCatalogBundle(): Promise<SyncBundle | null> {
  try {
    const bundle = await apiClient.getSyncBundle();
    await saveCachedBundle(bundle);
    return bundle;
  } catch {
    return getCachedBundle();
  }
}

/**
 * Flush queued offline fallback PDFs to FastAPI's private local storage whenever connectivity returns.
 * If the associated quote draft was created offline (serverId == null), syncs the draft first.
 */
export async function flushPendingPdfUploads(): Promise<{ uploaded: number; remaining: number }> {
  if (!navigator.onLine) {
    return { uploaded: 0, remaining: await db.pending_pdf_uploads.count() };
  }

  const pending = await db.pending_pdf_uploads.toArray();
  let uploaded = 0;

  for (const item of pending) {
    try {
      let serverQuoteId = item.serverQuoteId;
      if (!serverQuoteId) {
        const draft = await db.quote_drafts.get(item.localQuoteId);
        if (!draft) {
          if (item.id !== undefined) await db.pending_pdf_uploads.delete(item.id);
          continue;
        }
        const created = await apiClient.createQuote(draft);
        serverQuoteId = String(created.id);
        await db.quote_drafts.update(draft.localId, {
          serverId: serverQuoteId,
          folioDisplay: created.is_folio_finalized
            ? String(created.folio_display)
            : draft.folioDisplay,
          isFolioFinalized: Boolean(created.is_folio_finalized),
          syncStatus: "SYNCED",
        });
      }

      const uploadedRecord = await apiClient.uploadFallbackPdf(
        serverQuoteId,
        item.blob,
        item.confirmManualOverrides,
      );
      if (uploadedRecord?.folio_display_snapshot) {
        const draft = await db.quote_drafts.get(item.localQuoteId);
        if (draft) {
          await db.quote_drafts.update(draft.localId, {
            folioDisplay: String(uploadedRecord.folio_display_snapshot),
            isFolioFinalized: true,
            syncStatus: "SYNCED",
          });
        }
      }
      if (item.id !== undefined) {
        await db.pending_pdf_uploads.delete(item.id);
      }
      uploaded += 1;
    } catch (err) {
      if (item.id !== undefined) {
        await db.pending_pdf_uploads.update(item.id, {
          status: "FAILED",
          errorMessage: err instanceof Error ? err.message : "Error de conexión",
        });
      }
    }
  }

  return { uploaded, remaining: await db.pending_pdf_uploads.count() };
}
