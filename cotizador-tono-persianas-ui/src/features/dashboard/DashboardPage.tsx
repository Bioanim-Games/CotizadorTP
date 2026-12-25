import {
  Boxes,
  Calculator,
  ChevronRight,
  FilePlus2,
  FileText,
  ListChecks,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { NavTab } from "@/components/layout/AppShell";
import {
  canDeleteQuoteDraft,
  getIncompleteStepForDraft,
  hasUserChanges,
  serverQuoteToDraft,
} from "@/domain/folioUtils";
import { computeQuotePreview } from "@/domain/quoteMath";
import { DeleteDraftConfirmModal } from "@/features/quoter/DeleteDraftConfirmModal";
import type {
  QuoteDraftRecord,
  QuoteStatus,
  ServerQuoteRecord,
  SyncBundle,
  UserProfile,
  YearlyStats,
} from "@/types/domain";

interface DashboardPageProps {
  bundle: SyncBundle | null;
  user: UserProfile;
  yearlyStats: YearlyStats | null;
  serverQuotes: ServerQuoteRecord[];
  localDrafts: QuoteDraftRecord[];
  pendingPdfsCount: number;
  isOnline: boolean;
  onNavigate: (tab: NavTab) => void;
  onNewFormalQuote: () => void;
  onOpenQuote: (draft: QuoteDraftRecord, targetStep: 1 | 2 | 3 | 4) => void;
  onDeleteDraft: (draft: QuoteDraftRecord) => Promise<void>;
  onSyncNow: () => void;
}

interface RecentQuoteItem {
  key: string;
  draft: QuoteDraftRecord;
  folioLabel: string;
  clientName: string;
  ownerName: string;
  status: QuoteStatus;
  totalAmount: number;
  currencySuffix: string;
  blindsCount: number;
  updatedAt: string;
  isLocalOnly: boolean;
}

const STATUS_STYLE: Record<QuoteStatus, string> = {
  BORRADOR: "bg-amber-100 text-amber-900 border-amber-200",
  ENVIADA: "bg-blue-100 text-blue-900 border-blue-200",
  VENDIDA: "bg-emerald-100 text-emerald-900 border-emerald-300",
  CANCELADA: "bg-red-100 text-red-900 border-red-300",
};

const ROW_TINT: Record<QuoteStatus, string> = {
  BORRADOR: "bg-white hover:bg-stone-50",
  ENVIADA: "bg-white hover:bg-blue-50/40",
  VENDIDA: "bg-emerald-50/80 hover:bg-emerald-100/70",
  CANCELADA: "bg-red-50/80 hover:bg-red-100/70",
};

export function DashboardPage({
  bundle,
  user,
  yearlyStats,
  serverQuotes,
  localDrafts,
  pendingPdfsCount,
  isOnline,
  onNavigate,
  onNewFormalQuote,
  onOpenQuote,
  onDeleteDraft,
  onSyncNow,
}: DashboardPageProps) {
  const currentYear = yearlyStats?.year ?? new Date().getFullYear();
  const [deleteTarget, setDeleteTarget] = useState<RecentQuoteItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const recentQuotes = useMemo<RecentQuoteItem[]>(() => {
    const items: RecentQuoteItem[] = [];
    const seenServerIds = new Set<string>();

    for (const sq of serverQuotes) {
      seenServerIds.add(sq.id);
      const draft = serverQuoteToDraft(sq, bundle);
      items.push({
        key: `srv-${sq.id}`,
        draft,
        folioLabel: sq.is_folio_finalized ? sq.folio_display : "BORRADOR — Sin folio",
        clientName: sq.client_name_snapshot || "Cliente sin nombre",
        ownerName: sq.owner_name || "Sin asignar",
        status: sq.status,
        totalAmount: Number(sq.total_amount || 0),
        currencySuffix: sq.currency_suffix || "M.N.",
        blindsCount: sq.total_blinds_count ?? sq.blinds.length,
        updatedAt: sq.created_at || sq.updated_at,
        isLocalOnly: false,
      });
    }

    for (const ld of localDrafts) {
      if (ld.serverId && seenServerIds.has(ld.serverId)) continue;
      if (!hasUserChanges(ld, bundle)) continue;
      const preview = computeQuotePreview(ld, bundle);
      items.push({
        key: `loc-${ld.localId}`,
        draft: ld,
        folioLabel: ld.isFolioFinalized ? ld.folioDisplay : "BORRADOR — Sin folio",
        clientName: ld.client_name_snapshot.trim() || "Sin nombre de cliente",
        ownerName: ld.ownerName || user.full_name,
        status: ld.status,
        totalAmount: preview.finalTotal,
        currencySuffix: ld.currency_suffix || "M.N.",
        blindsCount: preview.totalBlindsCount,
        updatedAt: ld.updatedAt,
        isLocalOnly: !ld.serverId,
      });
    }

    return items
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 10);
  }, [serverQuotes, localDrafts, bundle, user]);

  const nonEmptyLocalCount = localDrafts.filter((d) => hasUserChanges(d, bundle)).length;

  function handleClickRecent(item: RecentQuoteItem) {
    const preview = computeQuotePreview(item.draft, bundle);
    const targetStep = getIncompleteStepForDraft(item.draft, preview);
    onOpenQuote(item.draft, targetStep);
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-2xl font-semibold text-stone-900">Panel Toño Persianas</h1>
        <p className="text-sm text-stone-500">
          Cotizador móvil e inventario con precios máximos de los últimos 6 meses.
        </p>
      </div>

      {pendingPdfsCount > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-amber-900 font-medium">
            <UploadCloud className="h-5 w-5 shrink-0" />
            <span>
              Tienes {pendingPdfsCount} PDF(s) generado(s) sin conexión pendiente(s) de subir.
            </span>
          </div>
          <button
            type="button"
            disabled={!isOnline}
            onClick={onSyncNow}
            className="shrink-0 rounded-lg bg-amber-900 text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
          >
            Sincronizar ahora
          </button>
        </div>
      )}

      <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-stone-700">Cotizaciones del año {currentYear}</h2>
          <span className="text-xs text-stone-500">Borradores locales: {nonEmptyLocalCount}</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <StatTile label="Total Año" value={yearlyStats?.total ?? 0} highlight />
          <StatTile label="Borrador" value={yearlyStats?.borrador ?? 0} />
          <StatTile label="Enviadas" value={yearlyStats?.enviada ?? 0} />
          <StatTile label="Vendidas" value={yearlyStats?.vendida ?? 0} accent="emerald" />
          <StatTile label="Canceladas" value={yearlyStats?.cancelada ?? 0} accent="red" />
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onNavigate("rapido")}
          className="rounded-xl border border-stone-200 bg-white p-4 text-left hover:border-stone-400 transition space-y-1.5"
        >
          <Calculator className="h-6 w-6 text-stone-900" />
          <div className="font-semibold text-stone-900">Modo Rápido</div>
          <p className="text-xs text-stone-500">
            Estimación aproximada de referencia por modelo de tela con plantilla de insumos editable.
          </p>
        </button>

        <button
          type="button"
          onClick={onNewFormalQuote}
          className="rounded-xl border border-stone-900 bg-stone-900 text-white p-4 text-left hover:bg-stone-800 transition space-y-1.5"
        >
          <FilePlus2 className="h-6 w-6" />
          <div className="font-semibold">Nueva Cotización Formal</div>
          <p className="text-xs text-stone-300">
            Cotizador ágil en 4 pasos, holguras, lienzos, lista de insumos dinámica y PDF oficial.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("inventario")}
          className="rounded-xl border border-stone-200 bg-white p-4 text-left hover:border-stone-400 transition space-y-1.5"
        >
          <Boxes className="h-6 w-6 text-stone-900" />
          <div className="font-semibold text-stone-900">Inventario y Catálogo</div>
          <p className="text-xs text-stone-500">
            Existencias, productos finales, proveedores, herramientas, compras e importación.
          </p>
        </button>
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-stone-800 flex items-center gap-1.5">
            <FileText className="h-4 w-4 text-stone-600" /> Últimas 10 cotizaciones
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("cotizaciones")}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-800"
          >
            <ListChecks className="h-3.5 w-3.5" /> Ver todas las cotizaciones
          </button>
        </div>

        {recentQuotes.length === 0 ? (
          <div className="rounded-lg border border-dashed border-stone-200 bg-stone-50 p-5 text-center text-xs text-stone-500">
            Aún no hay cotizaciones registradas. Usa <strong>Nueva Cotización Formal</strong> o{" "}
            <strong>Modo Rápido</strong> para comenzar.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-stone-200">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-left text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  <th className="py-2 px-3 w-48">Folio</th>
                  <th className="py-2 px-3">Cliente</th>
                  <th className="py-2 px-3 w-28">Estado</th>
                  <th className="py-2 px-3 w-36">Propietario</th>
                  <th className="py-2 px-3 w-24 text-right">Fecha</th>
                  <th className="py-2 px-3 w-32 text-right">Total</th>
                  <th className="py-2 px-3 w-20 text-right">Abrir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {recentQuotes.map((item) => {
                  const deletable =
                    canDeleteQuoteDraft(item.draft, user) && (!item.draft.serverId || isOnline);
                  return (
                    <tr key={item.key} className={`transition ${ROW_TINT[item.status]}`}>
                      <td className="py-2 px-3 align-middle whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleClickRecent(item)}
                          className="font-mono font-bold text-stone-900 hover:underline text-left"
                        >
                          {item.folioLabel}
                        </button>
                        {item.isLocalOnly && (
                          <span className="ml-1.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-stone-100 text-stone-600">
                            Local
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 align-middle">
                        <button
                          type="button"
                          onClick={() => handleClickRecent(item)}
                          className="text-left"
                        >
                          <div className="font-semibold text-stone-900">{item.clientName}</div>
                          <div className="text-[11px] text-stone-500">
                            {item.blindsCount} {item.blindsCount === 1 ? "persiana" : "persianas"}
                          </div>
                        </button>
                      </td>
                      <td className="py-2 px-3 align-middle whitespace-nowrap">
                        <span
                          className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full border ${STATUS_STYLE[item.status]}`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-2 px-3 align-middle text-stone-600 whitespace-nowrap">
                        {item.ownerName}
                      </td>
                      <td className="py-2 px-3 align-middle text-right tabular-nums text-stone-500 whitespace-nowrap">
                        {new Date(item.updatedAt).toLocaleDateString("es-MX")}
                      </td>
                      <td className="py-2 px-3 align-middle text-right tabular-nums font-bold text-stone-900 whitespace-nowrap">
                        ${Math.round(item.totalAmount).toLocaleString("es-MX")}{" "}
                        <span className="text-[10px] font-medium text-stone-500">
                          {item.currencySuffix}
                        </span>
                      </td>
                      <td className="py-2 px-3 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {deletable && (
                            <button
                              type="button"
                              title="Eliminar borrador"
                              onClick={() => setDeleteTarget(item)}
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleClickRecent(item)}
                            className="p-1 text-stone-500 hover:text-stone-900"
                            aria-label="Abrir"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <DeleteDraftConfirmModal
        open={Boolean(deleteTarget)}
        folioLabel={deleteTarget?.folioLabel ?? ""}
        clientName={deleteTarget?.clientName ?? ""}
        isOnServer={Boolean(deleteTarget?.draft.serverId)}
        busy={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          try {
            await onDeleteDraft(deleteTarget.draft);
            setDeleteTarget(null);
          } finally {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
}

function StatTile({
  label,
  value,
  highlight,
  accent,
}: {
  label: string;
  value: number;
  highlight?: boolean;
  accent?: "emerald" | "red" | "stone";
}) {
  const cls = highlight
    ? "bg-stone-900 text-white border-stone-900"
    : accent === "emerald"
      ? "bg-emerald-50 text-emerald-900 border-emerald-200"
      : accent === "red"
        ? "bg-red-50 text-red-900 border-red-200"
        : "bg-stone-50 text-stone-800 border-stone-200";
  return (
    <div className={`rounded-lg border p-3 ${cls}`}>
      <div className="text-[11px] opacity-80">{label}</div>
      <div className="text-2xl font-bold mt-0.5 tabular-nums">{value}</div>
    </div>
  );
}
