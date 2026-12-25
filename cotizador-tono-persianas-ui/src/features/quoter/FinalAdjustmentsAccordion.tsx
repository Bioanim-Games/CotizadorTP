import { ChevronDown } from "lucide-react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox } from "@/components/ui/SearchableCombobox";
import type { QuoteDraftRecord } from "@/types/domain";

interface FinalAdjustmentsAccordionProps {
  draft: QuoteDraftRecord;
  readOnly: boolean;
  onChange: (patch: Partial<QuoteDraftRecord>) => void;
}

const CURRENCY_DEFAULTS: Record<string, { suffix: string; taxLabel: string }> = {
  MXN: { suffix: "M.N.", taxLabel: "IVA" },
  USD: { suffix: "USD", taxLabel: "Impuesto" },
  CAD: { suffix: "CAD", taxLabel: "Impuesto" },
  EUR: { suffix: "EUR", taxLabel: "IVA" },
};

const CURRENCY_OPTIONS = [
  { value: "MXN", label: "MXN — Peso Mexicano" },
  { value: "USD", label: "USD — Dólar Estadounidense" },
  { value: "CAD", label: "CAD — Dólar Canadiense" },
  { value: "EUR", label: "EUR — Euro" },
];

export function FinalAdjustmentsAccordion({
  draft,
  readOnly,
  onChange,
}: FinalAdjustmentsAccordionProps) {
  const isForeignCurrency = draft.currency_code.toUpperCase() !== "MXN";

  function handleCurrencyChange(raw: string) {
    const upper = raw.toUpperCase().slice(0, 3);
    const preset = CURRENCY_DEFAULTS[upper];
    if (preset) {
      onChange({
        currency_code: upper,
        currency_suffix: preset.suffix,
        tax_label: preset.taxLabel,
      });
    } else {
      onChange({ currency_code: upper });
    }
  }

  return (
    <>
      <datalist id="tono-suffix-list">
        <option value="M.N." />
        <option value="USD" />
        <option value="CAD" />
        <option value="EUR" />
      </datalist>

      <details className="rounded-xl border border-stone-200 bg-white shadow-xs group">
        <summary className="px-4 py-3.5 cursor-pointer flex items-center justify-between text-sm font-semibold text-stone-900 list-none">
          <span>Moneda, IVA y Multiplicador de utilidad (Ajustes internos)</span>
          <ChevronDown className="h-4 w-4 text-stone-500 transition group-open:rotate-180" />
        </summary>

        <div className="px-4 pb-4 pt-2 border-t border-stone-100 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
                <span>Moneda</span>
                <FieldHelpButton helpKey="moneda" />
              </label>
              <SearchableCombobox
                disabled={readOnly}
                value={draft.currency_code}
                options={CURRENCY_OPTIONS}
                allowCustomValue
                onChange={(val) => val && handleCurrencyChange(val)}
                placeholder="MXN"
                inputClassName="py-2 text-sm"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
                <span>Sufijo en cotización</span>
                <FieldHelpButton helpKey="sufijo" />
              </label>
              <input
                list="tono-suffix-list"
                disabled={readOnly}
                value={draft.currency_suffix}
                onChange={(e) => onChange({ currency_suffix: e.target.value })}
                placeholder="M.N."
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm disabled:bg-stone-100"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
                <span>{isForeignCurrency ? "Etiqueta impuesto" : "IVA (%)"}</span>
                <FieldHelpButton helpKey="iva" />
              </label>
              {isForeignCurrency ? (
                <div className="grid grid-cols-2 gap-1">
                  <input
                    disabled={readOnly}
                    value={draft.tax_label}
                    onChange={(e) => onChange({ tax_label: e.target.value })}
                    className="rounded-lg border border-stone-300 px-2 py-2 text-xs disabled:bg-stone-100"
                  />
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="100"
                    disabled={readOnly}
                    value={Math.round(draft.tax_rate * 10000) / 100}
                    onChange={(e) => onChange({ tax_rate: Number(e.target.value) / 100 })}
                    className="rounded-lg border border-stone-300 px-2 py-2 text-xs disabled:bg-stone-100"
                  />
                </div>
              ) : (
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  disabled={readOnly}
                  value={Math.round(draft.tax_rate * 10000) / 100}
                  onChange={(e) => onChange({ tax_rate: Number(e.target.value) / 100, tax_label: "IVA" })}
                  className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm disabled:bg-stone-100"
                />
              )}
            </div>

            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={draft.tax_enabled}
                  onChange={(e) => onChange({ tax_enabled: e.target.checked })}
                />
                <span>Aplicar {draft.tax_label} (después de descuento)</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-stone-100">
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
                <span>Multiplicador de utilidad (Interno)</span>
                <FieldHelpButton helpKey="multiplicador" />
              </label>
              <input
                type="number"
                step="0.05"
                min="0.1"
                disabled={readOnly}
                value={draft.markup_multiplier}
                onChange={(e) => onChange({ markup_multiplier: Number(e.target.value) })}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100"
              />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
                <span>Motivo si se modifica</span>
                <FieldHelpButton helpKey="multiplicador_motivo" />
              </label>
              <input
                disabled={readOnly}
                value={draft.markup_override_reason}
                onChange={(e) => onChange({ markup_override_reason: e.target.value })}
                placeholder="Opcional si es distinto al estándar"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100"
              />
            </div>
          </div>
        </div>
      </details>
    </>
  );
}
