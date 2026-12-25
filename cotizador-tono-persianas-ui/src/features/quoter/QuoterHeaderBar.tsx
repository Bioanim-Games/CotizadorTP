import { FilePlus2, Trash2, UserCheck } from "lucide-react";
import { useMemo } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox, type ComboboxOption } from "@/components/ui/SearchableCombobox";
import {
  canDeleteQuoteDraft,
  canReassignQuoteDraft,
  hasUserChanges,
  serverQuoteToDraft,
} from "@/domain/folioUtils";
import type {
  QuoteDraftRecord,
  QuoteStatus,
  ServerQuoteRecord,
  SyncBundle,
  UserProfile,
} from "@/types/domain";

interface QuoterHeaderBarProps {
  draft: QuoteDraftRecord;
  isDirty: boolean;
  bundle: SyncBundle | null;
  user: UserProfile;
  isOnline: boolean;
  savedDrafts: QuoteDraftRecord[];
  serverQuotes: ServerQuoteRecord[];
  onSelectDraft: (next: QuoteDraftRecord) => void;
  onClickNew: () => void;
  onOpenReassign: () => void;
  onOpenDelete: () => void;
}

const BADGE_TONE: Record<QuoteStatus, ComboboxOption["badgeTone"]> = {
  BORRADOR: "amber",
  ENVIADA: "blue",
  VENDIDA: "emerald",
  CANCELADA: "red",
};

export function QuoterHeaderBar({
  draft,
  isDirty,
  bundle,
  user,
  isOnline,
  savedDrafts,
  serverQuotes,
  onSelectDraft,
  onClickNew,
  onOpenReassign,
  onOpenDelete,
}: QuoterHeaderBarProps) {
  const { switcherOptions, draftLookup, activeKey } = useMemo(() => {
    const map = new Map<string, QuoteDraftRecord>();
    const opts: ComboboxOption[] = [];
    const seenServerIds = new Set<string>();

    // Prefer local drafts first (preserve unsynced edits), then server quotes deduplicated by serverId
    for (const ld of savedDrafts) {
      if (!hasUserChanges(ld, bundle)) continue;
      const key = ld.serverId ? `srv-${ld.serverId}` : `loc-${ld.localId}`;
      if (ld.serverId) seenServerIds.add(ld.serverId);
      if (map.has(key)) continue;
      map.set(key, ld);
      const folio = ld.isFolioFinalized ? ld.folioDisplay : "BORRADOR";
      const client = ld.client_name_snapshot.trim() || "Sin cliente";
      opts.push({
        value: key,
        label: `${folio} — ${client}`,
        sublabel: `${ld.ownerName || user.full_name} · ${new Date(ld.updatedAt).toLocaleDateString("es-MX")}`,
        badge: ld.status,
        badgeTone: BADGE_TONE[ld.status],
      });
    }

    for (const sq of serverQuotes) {
      if (seenServerIds.has(sq.id)) continue;
      seenServerIds.add(sq.id);
      const key = `srv-${sq.id}`;
      const converted = serverQuoteToDraft(sq, bundle);
      map.set(key, converted);
      const folio = sq.is_folio_finalized ? sq.folio_display : "BORRADOR";
      const client = sq.client_name_snapshot || "Sin cliente";
      opts.push({
        value: key,
        label: `${folio} — ${client}`,
        sublabel: `${sq.owner_name || "Sin asignar"} · ${new Date(sq.created_at || sq.updated_at).toLocaleDateString("es-MX")}`,
        badge: sq.status,
        badgeTone: BADGE_TONE[sq.status],
      });
    }

    const currentKey = draft.serverId ? `srv-${draft.serverId}` : `loc-${draft.localId}`;
    return {
      switcherOptions: opts,
      draftLookup: map,
      activeKey: map.has(currentKey) ? currentKey : "",
    };
  }, [savedDrafts, serverQuotes, bundle, user.full_name, draft.serverId, draft.localId]);

  const canReassign = canReassignQuoteDraft(draft, user) && isOnline;
  const canDelete = canDeleteQuoteDraft(draft, user) && (!draft.serverId || isOnline) && isDirty;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-xl sm:text-2xl font-semibold text-stone-900 flex flex-wrap items-center gap-1.5">
            <span>Cotización ·</span>
            <span className="text-red-600 font-mono text-base sm:text-lg">
              {draft.isFolioFinalized ? draft.folioDisplay : "BORRADOR — Sin folio"}
            </span>
            <FieldHelpButton helpKey="folio" />
          </h1>
          <div className="text-xs text-stone-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
            <span>
              Estado: <strong className="text-stone-800">{draft.status}</strong>
            </span>
            <span>·</span>
            <span>
              Propietario: <strong className="text-stone-800">{draft.ownerName || user.full_name}</strong>
            </span>
            <span>·</span>
            <span>{isDirty ? "Cambios guardados en borrador local" : "Sin cambios aún"}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {canReassign && (
            <button
              type="button"
              onClick={onOpenReassign}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 px-2.5 py-1.5 text-xs font-medium text-stone-800"
            >
              <UserCheck className="h-3.5 w-3.5" /> Reasignar
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={onOpenDelete}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 px-2.5 py-1.5 text-xs font-semibold text-red-700"
            >
              <Trash2 className="h-3.5 w-3.5" /> Eliminar borrador
            </button>
          )}
          <button
            type="button"
            onClick={onClickNew}
            className="inline-flex items-center gap-1 rounded-lg bg-stone-900 text-white hover:bg-stone-800 px-3 py-1.5 text-xs font-semibold"
          >
            <FilePlus2 className="h-3.5 w-3.5" /> Nueva
          </button>
        </div>
      </div>

      {switcherOptions.length > 0 && (
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-stone-500 shrink-0">Cambiar cotización:</span>
          <div className="flex-1 max-w-md">
            <SearchableCombobox
              value={activeKey}
              options={switcherOptions}
              onChange={(val) => {
                const found = draftLookup.get(val);
                if (found) onSelectDraft(found);
              }}
              placeholder="Buscar por folio, cliente o propietario..."
              inputClassName="text-xs py-1.5"
            />
          </div>
        </div>
      )}
    </div>
  );
}
