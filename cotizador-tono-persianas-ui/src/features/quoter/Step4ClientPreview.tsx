import {
  AlertTriangle,
  Ban,
  CheckCircle,
  Copy,
  Download,
  Lock,
  RotateCcw,
  Save,
  Send,
  Tag,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { canDeleteQuoteDraft, canManageQuoteDraft } from "@/domain/folioUtils";
import type { PreviewQuoteResult } from "@/domain/quoteMath";
import { ReferenceQuoteSheet } from "@/features/quoter/ReferenceQuoteSheet";
import type {
  BusinessSettings,
  CodeChangeLog,
  DiscountType,
  QuoteDraftRecord,
  QuoteStatus,
  UserProfile,
} from "@/types/domain";

interface Step4ClientPreviewProps {
  draft: QuoteDraftRecord;
  preview: PreviewQuoteResult;
  settings: BusinessSettings | null;
  codeHistory?: CodeChangeLog[];
  user: UserProfile;
  isOnline: boolean;
  readOnly: boolean;
  isForeignLocked: boolean;
  busy: boolean;
  onChange: (patch: Partial<QuoteDraftRecord>) => void;
  onSaveDraft: () => Promise<void>;
  onTransition: (status: QuoteStatus) => Promise<void>;
  onRestoreCancelled: () => Promise<void>;
  onDeleteDraft: () => void;
  onClone: () => Promise<void>;
  onExportPdf: (confirmManualAdjustments: boolean) => Promise<void>;
  onDownloadArchivedPdf: () => Promise<void>;
}

const DISCOUNT_CODE_SUGGESTIONS = ["DESC5", "DESC10", "DESC15", "PROMO"];
const DISCOUNT_LABEL_SUGGESTIONS = [
  "PROMOCIÓN DESCUENTO 5%",
  "PROMOCIÓN DESCUENTO 10%",
  "PROMOCIÓN DESCUENTO 15%",
  "DESCUENTO ESPECIAL",
];

export function Step4ClientPreview({
  draft,
  preview,
  settings,
  codeHistory,
  user,
  isOnline,
  readOnly,
  isForeignLocked,
  busy,
  onChange,
  onSaveDraft,
  onTransition,
  onRestoreCancelled,
  onDeleteDraft,
  onClone,
  onExportPdf,
  onDownloadArchivedPdf,
}: Step4ClientPreviewProps) {
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const canManage = canManageQuoteDraft(draft, user);
  const canDelete = canDeleteQuoteDraft(draft, user) && (!draft.serverId || isOnline);
  const canCancel =
    canManage &&
    isOnline &&
    (draft.status === "BORRADOR" || draft.status === "ENVIADA") &&
    (draft.blinds.length > 0 || draft.service_items.length > 0 || Boolean(draft.serverId));
  const canRestore = canManage && isOnline && draft.status === "CANCELADA" && Boolean(draft.serverId);

  function triggerPdf() {
    if (isForeignLocked || draft.status === "VENDIDA") {
      void onDownloadArchivedPdf();
      return;
    }
    if (preview.hasManualOverrides) {
      setShowConfirmModal(true);
    } else {
      void onExportPdf(false);
    }
  }

  return (
    <div className="space-y-4">
      <datalist id="tono-disc-code-list">
        {DISCOUNT_CODE_SUGGESTIONS.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id="tono-disc-label-list">
        {DISCOUNT_LABEL_SUGGESTIONS.map((l) => (
          <option key={l} value={l} />
        ))}
      </datalist>

      <ReferenceQuoteSheet
        draft={draft}
        preview={preview}
        settings={settings}
        codeHistory={codeHistory}
      />

      {/* Quick Discount Panel directly in Vista Cliente */}
      {!readOnly && (
        <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
            <Tag className="h-4 w-4 text-red-600" />
            <span>Descuento promocional rápido (se resta antes del {draft.tax_label})</span>
            <FieldHelpButton helpKey="descuento" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
                <span>Tipo descuento</span>
                <FieldHelpButton helpKey="descuento" />
              </label>
              <select
                value={draft.discount_type}
                onChange={(e) => {
                  const nextType = e.target.value as DiscountType;
                  onChange({
                    discount_type: nextType,
                    ...(nextType === "NONE" ? { discount_value: 0 } : {}),
                  });
                }}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm"
              >
                <option value="NONE">Sin descuento</option>
                <option value="PERCENT">Porcentaje (%)</option>
                <option value="FIXED">Monto fijo ($)</option>
              </select>
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
                <span>Valor</span>
                <FieldHelpButton helpKey="descuento_valor" />
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                disabled={draft.discount_type === "NONE"}
                value={draft.discount_value}
                onChange={(e) => onChange({ discount_value: Math.max(0, Number(e.target.value)) })}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm disabled:bg-stone-100"
              />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
                <span>Código promo</span>
                <FieldHelpButton helpKey="descuento_codigo" />
              </label>
              <input
                list="tono-disc-code-list"
                disabled={draft.discount_type === "NONE"}
                value={draft.discount_code}
                onChange={(e) => onChange({ discount_code: e.target.value.toUpperCase() })}
                placeholder="Ej. DESC10"
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm disabled:bg-stone-100"
              />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
                <span>Descripción promo</span>
                <FieldHelpButton helpKey="descuento_descripcion" />
              </label>
              <input
                list="tono-disc-label-list"
                disabled={draft.discount_type === "NONE"}
                value={draft.discount_label}
                onChange={(e) => onChange({ discount_label: e.target.value })}
                placeholder="PROMOCIÓN DESCUENTO 10%"
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm disabled:bg-stone-100"
              />
            </div>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap gap-2">
        {!readOnly && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onSaveDraft()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold hover:bg-stone-100 disabled:opacity-50"
          >
            <Save className="h-4 w-4" /> Guardar borrador
          </button>
        )}

        <button
          type="button"
          disabled={
            busy ||
            (isForeignLocked && !draft.serverId) ||
            (!isForeignLocked && draft.blinds.length === 0 && draft.service_items.length === 0)
          }
          onClick={triggerPdf}
          className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 text-white px-4 py-2 text-xs font-semibold hover:bg-stone-800 disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          {isForeignLocked || draft.status === "VENDIDA"
            ? "Descargar PDF archivado"
            : "Generar y Descargar PDF"}
        </button>

        {!readOnly && draft.status === "BORRADOR" && isOnline && (
          <button
            type="button"
            disabled={busy || (draft.blinds.length === 0 && draft.service_items.length === 0)}
            onClick={() => void onTransition("ENVIADA")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold hover:bg-blue-800 disabled:opacity-50"
          >
            <Send className="h-4 w-4" /> Marcar Enviada (Asignar Folio)
          </button>
        )}

        {!readOnly && draft.status === "ENVIADA" && isOnline && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onTransition("VENDIDA")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 text-white px-3.5 py-2 text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50"
          >
            <CheckCircle className="h-4 w-4" /> Marcar Vendida (Bloquear)
          </button>
        )}

        {canCancel && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onTransition("CANCELADA")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 text-red-700 px-3.5 py-2 text-xs font-semibold hover:bg-red-100 disabled:opacity-50"
          >
            <Ban className="h-4 w-4" /> Cancelar cotización
          </button>
        )}

        {canRestore && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onRestoreCancelled()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold hover:bg-blue-800 disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4" /> Revertir cancelación
          </button>
        )}

        {canDelete && (
          <button
            type="button"
            disabled={busy}
            onClick={onDeleteDraft}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white text-red-600 px-3.5 py-2 text-xs font-semibold hover:bg-red-50 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" /> Eliminar borrador
          </button>
        )}

        {draft.serverId && isOnline && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onClone()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold hover:bg-stone-100 disabled:opacity-50"
          >
            <Copy className="h-4 w-4" /> Clonar (Nuevo Folio + Precios Actuales)
          </button>
        )}

        {draft.status === "VENDIDA" && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 px-2 py-2">
            <Lock className="h-3.5 w-3.5" /> Cotización VENDIDA (Solo lectura)
          </span>
        )}
      </div>

      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-amber-300 p-5 space-y-3 shadow-xl">
            <div className="flex items-start gap-2 text-amber-900">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
              <div>
                <h3 className="font-bold text-sm">Cotización con modificaciones manuales</h3>
                <p className="text-xs text-stone-600 mt-1">
                  Confirma que deseas exportar el PDF con los siguientes ajustes manuales registrados:
                </p>
              </div>
            </div>
            <ul className="list-disc pl-5 text-xs text-stone-700 space-y-1">
              {preview.overrideSummary.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="rounded-lg border border-stone-300 px-3.5 py-2 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowConfirmModal(false);
                  void onExportPdf(true);
                }}
                className="rounded-lg bg-stone-900 text-white px-4 py-2 text-xs font-semibold"
              >
                Confirmar y generar PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
