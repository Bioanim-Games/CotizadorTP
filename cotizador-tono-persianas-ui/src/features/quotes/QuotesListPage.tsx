import { FilePlus2, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { SearchableCombobox } from "@/components/ui/SearchableCombobox";
import {
  getIncompleteStepForDraft,
  hasUserChanges,
  serverQuoteToDraft,
} from "@/domain/folioUtils";
import { computeQuotePreview } from "@/domain/quoteMath";
import { DeleteDraftConfirmModal } from "@/features/quoter/DeleteDraftConfirmModal";
import { QuoteReassignModal } from "@/features/quoter/QuoteReassignModal";
import { QuotesListTable, type UnifiedQuoteRow } from "@/features/quotes/QuotesListTable";
import type {
  QuoteDraftRecord,
  QuoteStatus,
  ServerQuoteRecord,
  SyncBundle,
  UserProfile,
} from "@/types/domain";

interface QuotesListPageProps {
  bundle: SyncBundle | null;
  user: UserProfile;
  users: UserProfile[];
  serverQuotes: ServerQuoteRecord[];
  localDrafts: QuoteDraftRecord[];
  isOnline: boolean;
  onNewQuote: () => void;
  onOpenQuote: (draft: QuoteDraftRecord, targetStep: 1 | 2 | 3 | 4) => void;
  onDeleteDraft: (draft: QuoteDraftRecord) => Promise<void>;
  onReassignOwner: (quoteId: string, newOwnerId: string) => Promise<void>;
  onCancelQuote: (quoteId: string) => Promise<void>;
  onRestoreQuote: (quoteId: string) => Promise<void>;
}

export function QuotesListPage({
  bundle,
  user,
  users,
  serverQuotes,
  localDrafts,
  isOnline,
  onNewQuote,
  onOpenQuote,
  onDeleteDraft,
  onReassignOwner,
  onCancelQuote,
  onRestoreQuote,
}: QuotesListPageProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | QuoteStatus>("ALL");
  const [yearFilter, setYearFilter] = useState<string>("ALL");
  const [ownerFilter, setOwnerFilter] = useState<string>("ALL");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reassignTarget, setReassignTarget] = useState<UnifiedQuoteRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnifiedQuoteRow | null>(null);

  const allRows = useMemo<UnifiedQuoteRow[]>(() => {
    const items: UnifiedQuoteRow[] = [];
    const seenServerIds = new Set<string>();

    for (const sq of serverQuotes) {
      seenServerIds.add(sq.id);
      const draft = serverQuoteToDraft(sq, bundle);
      const refDate = sq.created_at || sq.updated_at;
      const dt = new Date(refDate);
      items.push({
        key: `srv-${sq.id}`,
        draft,
        folioLabel: sq.is_folio_finalized ? sq.folio_display : "BORRADOR — Sin folio",
        clientName: sq.client_name_snapshot || "Cliente sin nombre",
        clientPhone: sq.client_phone_snapshot || "",
        ownerUserId: sq.owner_user_id || sq.created_by || null,
        ownerName: sq.owner_name || "Sin asignar",
        status: sq.status,
        totalAmount: Number(sq.total_amount || 0),
        currencySuffix: sq.currency_suffix || "M.N.",
        blindsCount: sq.total_blinds_count ?? sq.blinds.length,
        year: sq.folio_year ?? dt.getFullYear(),
        sortTime: dt.getTime(),
        dateLabel: dt.toLocaleDateString("es-MX"),
        isLocalOnly: false,
      });
    }

    for (const ld of localDrafts) {
      if (ld.serverId && seenServerIds.has(ld.serverId)) continue;
      if (!hasUserChanges(ld, bundle)) continue;
      const preview = computeQuotePreview(ld, bundle);
      const dt = new Date(ld.updatedAt);
      items.push({
        key: `loc-${ld.localId}`,
        draft: ld,
        folioLabel: ld.isFolioFinalized ? ld.folioDisplay : "BORRADOR — Sin folio",
        clientName: ld.client_name_snapshot.trim() || "Sin nombre de cliente",
        clientPhone: ld.client_phone_snapshot || "",
        ownerUserId: ld.ownerUserId ?? user.id,
        ownerName: ld.ownerName || user.full_name,
        status: ld.status,
        totalAmount: preview.finalTotal,
        currencySuffix: ld.currency_suffix || "M.N.",
        blindsCount: preview.totalBlindsCount,
        year: dt.getFullYear(),
        sortTime: dt.getTime(),
        dateLabel: dt.toLocaleDateString("es-MX"),
        isLocalOnly: !ld.serverId,
      });
    }

    return items.sort((a, b) => b.sortTime - a.sortTime);
  }, [serverQuotes, localDrafts, bundle, user]);

  const years = useMemo(() => {
    const set = new Set<number>(allRows.map((r) => r.year));
    return Array.from(set).sort((a, b) => b - a);
  }, [allRows]);

  const ownerOptions = useMemo(() => {
    const opts = [
      { value: "ALL", label: "Todos los usuarios" },
      { value: "MINE", label: `Solo mías (${user.full_name})` },
    ];
    for (const u of users) opts.push({ value: u.id, label: u.full_name });
    return opts;
  }, [users, user]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRows.filter((r) => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (yearFilter !== "ALL" && String(r.year) !== yearFilter) return false;
      if (ownerFilter === "MINE" && r.ownerUserId !== user.id) return false;
      if (ownerFilter !== "ALL" && ownerFilter !== "MINE" && r.ownerUserId !== ownerFilter) return false;
      if (!q) return true;
      return (
        r.folioLabel.toLowerCase().includes(q) ||
        r.clientName.toLowerCase().includes(q) ||
        r.clientPhone.toLowerCase().includes(q) ||
        r.ownerName.toLowerCase().includes(q)
      );
    });
  }, [allRows, query, statusFilter, yearFilter, ownerFilter, user.id]);

  const counts = useMemo(() => {
    const map = { ALL: allRows.length, BORRADOR: 0, ENVIADA: 0, VENDIDA: 0, CANCELADA: 0 };
    for (const r of allRows) map[r.status] += 1;
    return map;
  }, [allRows]);

  async function runAction(fn: () => Promise<void>, okMsg: string) {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await fn();
      setFeedback(okMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo completar la acción.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-heading text-2xl font-semibold text-stone-900">Todas las Cotizaciones</h1>
          <p className="text-sm text-stone-500">
            Ordenadas de la más reciente a la más antigua. Verde = Vendida · Rojo = Cancelada.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewQuote}
          className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 text-white px-3.5 py-2 text-xs font-semibold hover:bg-stone-800"
        >
          <FilePlus2 className="h-4 w-4" /> Nueva Cotización
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ["ALL", "Todas", counts.ALL, "bg-stone-900 text-white border-stone-900"],
            ["BORRADOR", "Borrador", counts.BORRADOR, "bg-amber-100 text-amber-900 border-amber-300"],
            ["ENVIADA", "Enviadas", counts.ENVIADA, "bg-blue-100 text-blue-900 border-blue-300"],
            ["VENDIDA", "Vendidas", counts.VENDIDA, "bg-emerald-100 text-emerald-900 border-emerald-300"],
            ["CANCELADA", "Canceladas", counts.CANCELADA, "bg-red-100 text-red-900 border-red-300"],
          ] as const
        ).map(([key, label, count, activeCls]) => (
          <button
            key={key}
            type="button"
            onClick={() => setStatusFilter(key)}
            className={`rounded-full px-3 py-1 text-xs font-semibold border transition ${
              statusFilter === key ? activeCls : "bg-white text-stone-700 border-stone-200 hover:bg-stone-100"
            }`}
          >
            {label} ({count})
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
        <div className="relative sm:col-span-6">
          <Search className="h-4 w-4 text-stone-400 absolute left-3 top-2.5" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por folio, cliente, teléfono o propietario..."
            className="w-full rounded-lg border border-stone-300 bg-white pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <div className="sm:col-span-2">
          <SearchableCombobox
            value={yearFilter}
            options={[
              { value: "ALL", label: "Todos los años" },
              ...years.map((y) => ({ value: String(y), label: String(y) })),
            ]}
            onChange={(val) => setYearFilter(val || "ALL")}
            placeholder="Año"
            inputClassName="text-xs py-2"
          />
        </div>
        <div className="sm:col-span-4">
          <SearchableCombobox
            value={ownerFilter}
            options={ownerOptions}
            onChange={(val) => setOwnerFilter(val || "ALL")}
            placeholder="Filtrar por propietario..."
            inputClassName="text-xs py-2"
          />
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
          {error}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">
          No se encontraron cotizaciones con los filtros actuales.
        </div>
      ) : (
        <QuotesListTable
          rows={filtered}
          user={user}
          isOnline={isOnline}
          busy={busy}
          onOpen={(row) => {
            const prev = computeQuotePreview(row.draft, bundle);
            onOpenQuote(row.draft, getIncompleteStepForDraft(row.draft, prev));
          }}
          onReassign={(row) => setReassignTarget(row)}
          onCancel={(row) => {
            if (!row.draft.serverId) return;
            void runAction(
              () => onCancelQuote(row.draft.serverId!),
              `Cotización ${row.folioLabel} marcada como CANCELADA (reversible).`,
            );
          }}
          onRestore={(row) => {
            if (!row.draft.serverId) return;
            void runAction(
              () => onRestoreQuote(row.draft.serverId!),
              `Cancelación revertida para ${row.folioLabel}.`,
            );
          }}
          onDelete={(row) => setDeleteTarget(row)}
        />
      )}

      <QuoteReassignModal
        open={Boolean(reassignTarget)}
        folioLabel={reassignTarget?.folioLabel ?? ""}
        currentOwnerId={reassignTarget?.ownerUserId ?? null}
        users={users}
        busy={busy}
        onClose={() => setReassignTarget(null)}
        onConfirm={async (newOwnerId) => {
          if (!reassignTarget?.draft.serverId) return;
          await runAction(async () => {
            await onReassignOwner(reassignTarget.draft.serverId!, newOwnerId);
            setReassignTarget(null);
          }, "Propietario actualizado correctamente.");
        }}
      />

      <DeleteDraftConfirmModal
        open={Boolean(deleteTarget)}
        folioLabel={deleteTarget?.folioLabel ?? ""}
        clientName={deleteTarget?.clientName ?? ""}
        isOnServer={Boolean(deleteTarget?.draft.serverId)}
        busy={busy}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await runAction(async () => {
            await onDeleteDraft(deleteTarget.draft);
            setDeleteTarget(null);
          }, "Borrador eliminado permanentemente.");
        }}
      />
    </div>
  );
}
