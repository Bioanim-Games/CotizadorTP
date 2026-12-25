import { queueOfflinePdfUpload, saveLocalDraft } from "@/db/database";
import { buildOfflineMeaningfulFolio } from "@/domain/folioUtils";
import type { PreviewQuoteResult } from "@/domain/quoteMath";
import { buildOfflineFallbackPdf } from "@/pdf/fallbackPdfBuilder";
import { apiClient } from "@/services/apiClient";
import type { QuoteDraftRecord, QuoteStatus, SyncBundle, UserProfile } from "@/types/domain";

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function syncDraftAction(
  draft: QuoteDraftRecord,
  isOnline: boolean,
  isDirty: boolean,
): Promise<{ updated: QuoteDraftRecord; notice: string }> {
  if (!isOnline) {
    if (isDirty) await saveLocalDraft(draft);
    return {
      updated: draft,
      notice: "Borrador guardado localmente en tu dispositivo (modo sin conexión).",
    };
  }
  const res = draft.serverId
    ? await apiClient.updateQuote(draft.serverId, draft)
    : await apiClient.createQuote(draft);
  const updated: QuoteDraftRecord = {
    ...draft,
    serverId: String(res.id),
    folioBase: String(res.folio_base || draft.folioBase),
    folioDisplay: res.is_folio_finalized ? String(res.folio_display) : "BORRADOR — Sin folio",
    isFolioFinalized: Boolean(res.is_folio_finalized),
    status: (res.status as QuoteStatus) || draft.status,
    ownerUserId: res.owner_user_id ?? draft.ownerUserId,
    ownerName: res.owner_name ?? draft.ownerName,
    sentAt: res.sent_at ?? draft.sentAt,
    cancelledFromStatus: res.cancelled_from_status ?? draft.cancelledFromStatus,
    syncStatus: "SYNCED",
  };
  await saveLocalDraft(updated);
  return {
    updated,
    notice: updated.isFolioFinalized
      ? `Cotización ${updated.folioDisplay} guardada en el servidor.`
      : "Borrador guardado en el servidor (el folio se asignará al emitir o generar PDF).",
  };
}

export async function transitionQuoteAction(
  draft: QuoteDraftRecord,
  target: QuoteStatus,
  isOnline: boolean,
  isDirty: boolean,
): Promise<{ updated: QuoteDraftRecord; notice: string }> {
  let synced = draft;
  if (draft.status !== "CANCELADA" && draft.status !== "VENDIDA") {
    const syncRes = await syncDraftAction(draft, isOnline, isDirty);
    synced = syncRes.updated;
  }
  const serverId = synced.serverId;
  if (!serverId) throw new Error("Requiere conexión para cambiar el estado.");
  if (target === "ENVIADA" && !synced.isFolioFinalized) {
    const fin = await apiClient.finalizeQuote(serverId);
    synced = {
      ...synced,
      folioBase: String(fin.folio_base),
      folioDisplay: String(fin.folio_display),
      isFolioFinalized: true,
    };
  }
  const res = await apiClient.transitionQuote(serverId, target);
  const updated: QuoteDraftRecord = {
    ...synced,
    status: res.status as QuoteStatus,
    folioBase: String(res.folio_base || synced.folioBase),
    folioDisplay: res.is_folio_finalized ? String(res.folio_display) : synced.folioDisplay,
    isFolioFinalized: Boolean(res.is_folio_finalized),
    sentAt: res.sent_at ?? synced.sentAt,
    cancelledFromStatus: res.cancelled_from_status ?? null,
    syncStatus: "SYNCED",
  };
  await saveLocalDraft(updated);
  return {
    updated,
    notice:
      updated.status === "CANCELADA"
        ? `Cotización ${updated.folioDisplay} marcada como CANCELADA (puedes revertirla en cualquier momento).`
        : `Estado actualizado a ${updated.status} · Folio ${updated.folioDisplay}.`,
  };
}

export async function restoreCancelledQuoteAction(
  draft: QuoteDraftRecord,
): Promise<{ updated: QuoteDraftRecord; notice: string }> {
  if (!draft.serverId) throw new Error("La cotización debe existir en el servidor para reactivarla.");
  const res = await apiClient.restoreCancelledQuote(draft.serverId);
  const updated: QuoteDraftRecord = {
    ...draft,
    status: res.status as QuoteStatus,
    sentAt: res.sent_at ?? draft.sentAt,
    cancelledFromStatus: null,
    syncStatus: "SYNCED",
  };
  await saveLocalDraft(updated);
  return {
    updated,
    notice: `Cancelación revertida. La cotización regresó a estado ${updated.status}.`,
  };
}

export async function cloneQuoteAction(
  draft: QuoteDraftRecord,
  user: UserProfile,
): Promise<{ cloned: QuoteDraftRecord; notice: string }> {
  if (!draft.serverId) throw new Error("Guarda la cotización antes de clonarla.");
  const res = await apiClient.cloneQuote(draft.serverId);
  const cloned: QuoteDraftRecord = {
    ...draft,
    localId: crypto.randomUUID(),
    serverId: String(res.id),
    folioBase: String(res.folio_base),
    folioDisplay: res.is_folio_finalized ? String(res.folio_display) : "BORRADOR — Sin folio",
    isFolioFinalized: Boolean(res.is_folio_finalized),
    status: "BORRADOR",
    ownerUserId: res.owner_user_id ?? user.id,
    ownerName: res.owner_name || user.full_name,
    sentAt: null,
    cancelledFromStatus: null,
    syncStatus: "SYNCED",
  };
  await saveLocalDraft(cloned);
  return {
    cloned,
    notice: "Cotización clonada como nuevo BORRADOR a tu nombre con precios vigentes de los últimos 6 meses.",
  };
}

export async function exportQuotePdfAction(params: {
  draft: QuoteDraftRecord;
  preview: PreviewQuoteResult;
  bundle: SyncBundle | null;
  user: UserProfile;
  isOnline: boolean;
  isDirty: boolean;
  confirmManualAdjustments: boolean;
}): Promise<{ updated: QuoteDraftRecord; notice: string }> {
  const { draft, preview, bundle, user, isOnline, isDirty, confirmManualAdjustments } = params;

  if (isOnline) {
    try {
      const { updated: synced } = await syncDraftAction(draft, isOnline, isDirty);
      if (synced.serverId) {
        const { blob, folioDisplay } = await apiClient.generateServerPdf(
          synced.serverId,
          confirmManualAdjustments,
        );
        downloadBlob(blob, `${folioDisplay}.pdf`);
        const finalized: QuoteDraftRecord = { ...synced, folioDisplay, isFolioFinalized: true };
        await saveLocalDraft(finalized);
        return {
          updated: finalized,
          notice: `PDF oficial generado y archivado en carpeta privada (${folioDisplay}.pdf).`,
        };
      }
    } catch {
      // Servidor no disponible -> generar respaldo PDF sin conexión en la PWA
    }
  }

  const offlineFolio = draft.isFolioFinalized
    ? { folioBase: draft.folioBase, folioDisplay: draft.folioDisplay }
    : buildOfflineMeaningfulFolio(draft, preview, user);

  const finalizedLocal: QuoteDraftRecord = {
    ...draft,
    folioBase: offlineFolio.folioBase,
    folioDisplay: offlineFolio.folioDisplay,
    isFolioFinalized: true,
  };
  await saveLocalDraft(finalizedLocal);

  const { blob, filename } = await buildOfflineFallbackPdf(
    finalizedLocal,
    preview,
    bundle?.settings ?? null,
    offlineFolio.folioDisplay,
  );
  downloadBlob(blob, filename);
  await queueOfflinePdfUpload({
    localQuoteId: finalizedLocal.localId,
    serverQuoteId: finalizedLocal.serverId,
    folioBase: finalizedLocal.folioBase,
    confirmManualOverrides: confirmManualAdjustments,
    blob,
    status: "PENDING",
    createdAt: new Date().toISOString(),
  });
  return {
    updated: finalizedLocal,
    notice: `PDF generado sin conexión con folio temporal ${offlineFolio.folioDisplay}. Al recuperar internet se subirá automáticamente y se asignará el consecutivo anual.`,
  };
}
