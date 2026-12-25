import { Lock } from "lucide-react";
import { canManageQuoteDraft } from "@/domain/folioUtils";
import { QuoteRowActions } from "@/features/quotes/QuoteRowActions";
import type { QuoteDraftRecord, QuoteStatus, UserProfile } from "@/types/domain";

export interface UnifiedQuoteRow {
  key: string;
  draft: QuoteDraftRecord;
  folioLabel: string;
  clientName: string;
  clientPhone: string;
  ownerUserId: string | null;
  ownerName: string;
  status: QuoteStatus;
  totalAmount: number;
  currencySuffix: string;
  blindsCount: number;
  year: number;
  sortTime: number;
  dateLabel: string;
  isLocalOnly: boolean;
}

const BADGE_STYLE: Record<QuoteStatus, string> = {
  BORRADOR: "bg-amber-100 text-amber-900 border-amber-200",
  ENVIADA: "bg-blue-100 text-blue-900 border-blue-200",
  VENDIDA: "bg-emerald-100 text-emerald-900 border-emerald-300",
  CANCELADA: "bg-red-100 text-red-900 border-red-300",
};

const ROW_BG: Record<QuoteStatus, string> = {
  BORRADOR: "bg-white hover:bg-stone-50",
  ENVIADA: "bg-white hover:bg-blue-50/40",
  VENDIDA: "bg-emerald-50/90 hover:bg-emerald-100/70",
  CANCELADA: "bg-red-50/90 hover:bg-red-100/70",
};

interface QuotesListTableProps {
  rows: UnifiedQuoteRow[];
  user: UserProfile;
  isOnline: boolean;
  busy: boolean;
  onOpen: (row: UnifiedQuoteRow) => void;
  onReassign: (row: UnifiedQuoteRow) => void;
  onCancel: (row: UnifiedQuoteRow) => void;
  onRestore: (row: UnifiedQuoteRow) => void;
  onDelete: (row: UnifiedQuoteRow) => void;
}

export function QuotesListTable({
  rows,
  user,
  isOnline,
  busy,
  onOpen,
  onReassign,
  onCancel,
  onRestore,
  onDelete,
}: QuotesListTableProps) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50 text-left text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              <th className="py-2.5 px-3 w-48">Folio</th>
              <th className="py-2.5 px-3">Cliente</th>
              <th className="py-2.5 px-3 w-28">Estado</th>
              <th className="py-2.5 px-3 w-36">Propietario</th>
              <th className="py-2.5 px-3 w-24 text-right">Fecha</th>
              <th className="py-2.5 px-3 w-32 text-right">Total</th>
              <th className="py-2.5 px-3 w-44 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200/70">
            {rows.map((row) => {
              const foreign = !canManageQuoteDraft(row.draft, user);
              return (
                <tr key={row.key} className={`transition ${ROW_BG[row.status]}`}>
                  <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                    <div className="font-mono font-bold text-stone-900">{row.folioLabel}</div>
                    <div className="flex flex-wrap gap-1 mt-0.5">
                      {row.isLocalOnly && (
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-stone-200 text-stone-700">
                          Solo local
                        </span>
                      )}
                      {foreign && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-stone-200/80 text-stone-700">
                          <Lock className="h-2.5 w-2.5" /> Solo lectura
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 align-middle">
                    <div className="font-semibold text-stone-900">{row.clientName}</div>
                    <div className="text-[11px] text-stone-500">
                      {row.blindsCount} {row.blindsCount === 1 ? "persiana" : "persianas"}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                    <span
                      className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${BADGE_STYLE[row.status]}`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 align-middle text-stone-700 whitespace-nowrap">
                    {row.ownerName}
                  </td>
                  <td className="py-2.5 px-3 align-middle text-right tabular-nums text-stone-600 whitespace-nowrap">
                    {row.dateLabel}
                  </td>
                  <td className="py-2.5 px-3 align-middle text-right tabular-nums font-bold text-stone-900 whitespace-nowrap">
                    ${Math.round(row.totalAmount).toLocaleString("es-MX")}{" "}
                    <span className="text-[10px] font-medium text-stone-500">{row.currencySuffix}</span>
                  </td>
                  <td className="py-2.5 px-3 align-middle text-right whitespace-nowrap">
                    <div className="inline-flex justify-end">
                      <QuoteRowActions
                        draft={row.draft}
                        user={user}
                        isOnline={isOnline}
                        busy={busy}
                        onOpen={() => onOpen(row)}
                        onReassign={() => onReassign(row)}
                        onCancel={() => onCancel(row)}
                        onRestore={() => onRestore(row)}
                        onDelete={() => onDelete(row)}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
