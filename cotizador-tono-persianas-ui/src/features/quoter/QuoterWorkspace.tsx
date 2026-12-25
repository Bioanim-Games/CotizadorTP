import { useEffect, useMemo, useState } from "react";
import { deleteLocalDraft, listLocalDrafts, saveLocalDraft } from "@/db/database";
import { canDeleteQuoteDraft, canManageQuoteDraft, createEmptyDraft, hasUserChanges } from "@/domain/folioUtils";
import { computeQuotePreview } from "@/domain/quoteMath";
import { DeleteDraftConfirmModal } from "@/features/quoter/DeleteDraftConfirmModal";
import { NewQuoteGuardModal, type NewQuoteModalMode } from "@/features/quoter/NewQuoteGuardModal";
import {
  cloneQuoteAction,
  downloadBlob,
  exportQuotePdfAction,
  restoreCancelledQuoteAction,
  syncDraftAction,
  transitionQuoteAction,
} from "@/features/quoter/quoterActions";
import { QuoteReassignModal } from "@/features/quoter/QuoteReassignModal";
import { QuoterHeaderBar } from "@/features/quoter/QuoterHeaderBar";
import { QuoterStatusBanners } from "@/features/quoter/QuoterStatusBanners";
import { Step1Measures } from "@/features/quoter/Step1Measures";
import { Step2Client } from "@/features/quoter/Step2Client";
import { Step3InsumosAndAdjustments } from "@/features/quoter/Step3InsumosAndAdjustments";
import { Step4ClientPreview } from "@/features/quoter/Step4ClientPreview";
import { apiClient } from "@/services/apiClient";
import type {
  QuoteDraftRecord,
  QuoteStatus,
  ServerQuoteRecord,
  SyncBundle,
  UserProfile,
} from "@/types/domain";

interface QuoterWorkspaceProps {
  bundle: SyncBundle | null;
  user: UserProfile;
  users: UserProfile[];
  serverQuotes: ServerQuoteRecord[];
  isOnline: boolean;
  draft: QuoteDraftRecord;
  step: 1 | 2 | 3 | 4;
  onDraftChange: (next: QuoteDraftRecord) => void;
  onStepChange: (next: 1 | 2 | 3 | 4) => void;
  onDeleteDraftGlobal: (target: QuoteDraftRecord) => Promise<void>;
  onReassignOwnerGlobal: (quoteId: string, newOwnerId: string) => Promise<void>;
  onRefreshBundle: () => Promise<void>;
  onQuotesChanged: () => Promise<void>;
}

const STEPS = [
  { id: 1, label: "1. Medidas y Tela" },
  { id: 2, label: "2. Cliente" },
  { id: 3, label: "3. Insumos y Ajustes" },
  { id: 4, label: "4. Vista Cliente" },
] as const;

export function QuoterWorkspace({
  bundle,
  user,
  users,
  serverQuotes,
  isOnline,
  draft,
  step,
  onDraftChange,
  onStepChange,
  onDeleteDraftGlobal,
  onReassignOwnerGlobal,
  onRefreshBundle,
  onQuotesChanged,
}: QuoterWorkspaceProps) {
  const [savedDrafts, setSavedDrafts] = useState<QuoteDraftRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newQuoteModal, setNewQuoteModal] = useState<NewQuoteModalMode>("NONE");
  const [reassignOpen, setReassignOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const isDirty = useMemo(() => hasUserChanges(draft, bundle), [draft, bundle]);
  const preview = useMemo(() => computeQuotePreview(draft, bundle), [draft, bundle]);

  const isSold = draft.status === "VENDIDA";
  const isCancelled = draft.status === "CANCELADA";
  const isForeignLocked = !canManageQuoteDraft(draft, user);
  const readOnly = isSold || isCancelled || isForeignLocked;

  const hardware = useMemo(
    () =>
      (bundle?.materials ?? []).filter(
        (m) => m.material_type === "HARDWARE" || m.material_type === "CONSUMABLE",
      ),
    [bundle],
  );

  useEffect(() => {
    void listLocalDrafts().then((list) =>
      setSavedDrafts(list.filter((d) => hasUserChanges(d, bundle))),
    );
  }, [bundle, serverQuotes]);

  useEffect(() => {
    if (!isDirty || isForeignLocked) return;
    void saveLocalDraft(draft).then(() =>
      listLocalDrafts().then((list) =>
        setSavedDrafts(list.filter((d) => hasUserChanges(d, bundle))),
      ),
    );
  }, [draft, isDirty, isForeignLocked, bundle]);

  function patchDraft(patch: Partial<QuoteDraftRecord>) {
    if (readOnly) return;
    onDraftChange({
      ...draft,
      ...patch,
      syncStatus: draft.serverId ? "PENDING_SYNC" : "LOCAL_ONLY",
    });
  }

  async function runBusy(fn: () => Promise<void>, fallbackErr: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : fallbackErr);
    } finally {
      setBusy(false);
    }
  }

  const handleSaveDraft = () =>
    runBusy(async () => {
      const { updated, notice: msg } = await syncDraftAction(draft, isOnline, isDirty);
      onDraftChange(updated);
      await onQuotesChanged();
      setNotice(msg);
    }, "No se pudo guardar en el servidor; respaldo local mantenido.");

  const handleTransition = (target: QuoteStatus) =>
    runBusy(async () => {
      const { updated, notice: msg } = await transitionQuoteAction(draft, target, isOnline, isDirty);
      onDraftChange(updated);
      await onQuotesChanged();
      setNotice(msg);
    }, "No se pudo cambiar el estado.");

  const handleRestoreCancelled = () =>
    runBusy(async () => {
      const { updated, notice: msg } = await restoreCancelledQuoteAction(draft);
      onDraftChange(updated);
      await onQuotesChanged();
      setNotice(msg);
    }, "No se pudo revertir la cancelación.");

  const handleClone = () =>
    runBusy(async () => {
      const { cloned, notice: msg } = await cloneQuoteAction(draft, user);
      onDraftChange(cloned);
      await onQuotesChanged();
      setNotice(msg);
    }, "No se pudo clonar la cotización.");

  const handleExportPdf = (confirmManualAdjustments: boolean) =>
    runBusy(async () => {
      const { updated, notice: msg } = await exportQuotePdfAction({
        draft,
        preview,
        bundle,
        user,
        isOnline,
        isDirty,
        confirmManualAdjustments,
      });
      onDraftChange(updated);
      await onQuotesChanged();
      setNotice(msg);
    }, "No se pudo generar el PDF.");

  const handleDownloadArchivedPdf = () =>
    runBusy(async () => {
      if (!draft.serverId) return;
      const { blob, filename } = await apiClient.downloadArchivedPdf(draft.serverId);
      downloadBlob(blob, filename);
      setNotice(`PDF descargado (${filename}).`);
    }, "No se pudo descargar el PDF archivado.");

  async function handleClickNewButton() {
    setNotice(null);
    setError(null);
    if (!isDirty || isForeignLocked || isSold) {
      if (!isDirty) await deleteLocalDraft(draft.localId);
      onDraftChange(createEmptyDraft(bundle, user));
      onStepChange(1);
      return;
    }
    setNewQuoteModal("ASK_SAVE");
  }

  async function handleConfirmSaveAsDraftAndNew() {
    setNewQuoteModal("NONE");
    await runBusy(async () => {
      await saveLocalDraft(draft);
      if (isOnline && !readOnly && (draft.blinds.length > 0 || draft.service_items.length > 0)) {
        try {
          await syncDraftAction(draft, isOnline, isDirty);
        } catch {
          // Mantener guardado local
        }
      }
      await onQuotesChanged();
      onDraftChange(createEmptyDraft(bundle, user));
      onStepChange(1);
      setNotice("Cotización anterior guardada como borrador. Lista para iniciar una nueva.");
    }, "No se pudo guardar el borrador anterior.");
  }

  async function handlePermanentDiscardAndNew() {
    setNewQuoteModal("NONE");
    await runBusy(async () => {
      if (canDeleteQuoteDraft(draft, user)) {
        await onDeleteDraftGlobal(draft);
      } else {
        await deleteLocalDraft(draft.localId);
        await onQuotesChanged();
      }
      onDraftChange(createEmptyDraft(bundle, user));
      onStepChange(1);
      setNotice("Borrador descartado permanentemente. Iniciada una nueva cotización en blanco.");
    }, "No se pudo descartar el borrador.");
  }

  return (
    <div className="space-y-4">
      <QuoterHeaderBar
        draft={draft}
        isDirty={isDirty}
        bundle={bundle}
        user={user}
        isOnline={isOnline}
        savedDrafts={savedDrafts}
        serverQuotes={serverQuotes}
        onSelectDraft={(next) => {
          setNotice(null);
          setError(null);
          onDraftChange(next);
        }}
        onClickNew={() => void handleClickNewButton()}
        onOpenReassign={() => setReassignOpen(true)}
        onOpenDelete={() => setDeleteOpen(true)}
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onStepChange(s.id)}
            className={`rounded-lg px-3 py-2 text-xs font-semibold border transition text-center ${
              step === s.id
                ? "bg-stone-900 text-white border-stone-900"
                : "bg-white text-stone-700 border-stone-200 hover:bg-stone-100"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <QuoterStatusBanners
        isSold={isSold}
        isCancelled={isCancelled}
        isForeignLocked={isForeignLocked}
        ownerName={draft.ownerName}
        hasManualOverrides={preview.hasManualOverrides}
        canRestoreCancelled={!isForeignLocked && isOnline && Boolean(draft.serverId)}
        busy={busy}
        notice={notice}
        error={error}
        onRestoreCancelled={() => void handleRestoreCancelled()}
      />

      {step === 1 && (
        <Step1Measures
          draft={draft}
          products={bundle?.products ?? []}
          materials={bundle?.materials ?? []}
          templates={bundle?.bom_templates ?? []}
          settings={bundle?.settings ?? null}
          previews={preview.blinds}
          defaultClearance={Number(bundle?.settings.default_clearance_top_cm ?? 10)}
          readOnly={readOnly}
          onChange={patchDraft}
        />
      )}
      {step === 2 && <Step2Client draft={draft} readOnly={readOnly} onChange={patchDraft} />}
      {step === 3 && (
        <Step3InsumosAndAdjustments
          draft={draft}
          previews={preview.blinds}
          hardwareMaterials={hardware}
          templates={bundle?.bom_templates ?? []}
          codeHistory={bundle?.code_history}
          user={user}
          isOnline={isOnline}
          readOnly={readOnly}
          onChange={patchDraft}
          onRefreshBundle={onRefreshBundle}
        />
      )}
      {step === 4 && (
        <Step4ClientPreview
          draft={draft}
          preview={preview}
          settings={bundle?.settings ?? null}
          codeHistory={bundle?.code_history}
          user={user}
          isOnline={isOnline}
          readOnly={readOnly}
          isForeignLocked={isForeignLocked}
          busy={busy}
          onChange={patchDraft}
          onSaveDraft={handleSaveDraft}
          onTransition={handleTransition}
          onRestoreCancelled={handleRestoreCancelled}
          onDeleteDraft={() => setDeleteOpen(true)}
          onClone={handleClone}
          onExportPdf={handleExportPdf}
          onDownloadArchivedPdf={handleDownloadArchivedPdf}
        />
      )}

      <NewQuoteGuardModal
        mode={newQuoteModal}
        onSaveDraftAndNew={() => void handleConfirmSaveAsDraftAndNew()}
        onRequestDiscard={() => setNewQuoteModal("CONFIRM_DELETE")}
        onBackToAskSave={() => setNewQuoteModal("ASK_SAVE")}
        onPermanentDiscardAndNew={() => void handlePermanentDiscardAndNew()}
        onClose={() => setNewQuoteModal("NONE")}
      />

      <QuoteReassignModal
        open={reassignOpen}
        folioLabel={draft.isFolioFinalized ? draft.folioDisplay : "BORRADOR — Sin folio"}
        currentOwnerId={draft.ownerUserId}
        users={users}
        busy={busy}
        onClose={() => setReassignOpen(false)}
        onConfirm={async (newOwnerId) => {
          if (!draft.serverId) return;
          await runBusy(async () => {
            await onReassignOwnerGlobal(draft.serverId!, newOwnerId);
            const targetUser = users.find((u) => u.id === newOwnerId);
            onDraftChange({
              ...draft,
              ownerUserId: newOwnerId,
              ownerName: targetUser?.full_name ?? draft.ownerName,
            });
            setReassignOpen(false);
            setNotice("Propietario actualizado correctamente.");
          }, "No se pudo reasignar el propietario.");
        }}
      />

      <DeleteDraftConfirmModal
        open={deleteOpen}
        folioLabel={draft.isFolioFinalized ? draft.folioDisplay : "BORRADOR — Sin folio"}
        clientName={draft.client_name_snapshot}
        isOnServer={Boolean(draft.serverId)}
        busy={busy}
        onClose={() => setDeleteOpen(false)}
        onConfirm={async () => {
          await runBusy(async () => {
            await onDeleteDraftGlobal(draft);
            setDeleteOpen(false);
            onDraftChange(createEmptyDraft(bundle, user));
            onStepChange(1);
            setNotice("Borrador eliminado permanentemente.");
          }, "No se pudo eliminar el borrador.");
        }}
      />
    </div>
  );
}
