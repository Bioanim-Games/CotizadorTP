import { AlertTriangle, ArrowRight } from "lucide-react";
import type { QuickQuoteResult, QuickQuoteVariant } from "@/types/domain";

interface QuickQuoteVariantsTableProps {
  result: QuickQuoteResult;
  productCode?: string | null;
  productName?: string | null;
  onConvert: (variant?: QuickQuoteVariant) => void;
}

function fmtMoney(raw: string | number): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return "0.00";
  return num.toLocaleString("es-MX", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function QuickQuoteVariantsTable({
  result,
  productCode,
  productName,
  onConvert,
}: QuickQuoteVariantsTableProps) {
  return (
    <div className="rounded-2xl border border-stone-900 bg-white p-4 sm:p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-stone-900">
            Estimación aproximada por modelo ({result.variants.length}{" "}
            {result.variants.length === 1 ? "variación" : "variaciones"})
          </h2>
          <p className="text-xs text-stone-500">
            Precios estimados de referencia con {result.tax_label} ({Math.round(Number(result.tax_rate) * 100)}%) —
            sujetos a confirmación de medidas exactas y visita técnica.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onConvert(result.variants[0])}
          className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 text-white py-2 px-3.5 text-xs font-semibold hover:bg-stone-800"
        >
          Convertir a Cotización Formal <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
        <strong>Aviso:</strong> Estos importes son únicamente una <strong>estimación preliminar</strong> y no
        constituyen el precio final definitivo hasta generar la Cotización Formal.
      </div>

      <div className="overflow-x-auto rounded-xl border border-stone-200">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50 text-left text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              <th className="py-2.5 px-3">Modelo / Tela</th>
              <th className="py-2.5 px-3 w-28 text-right">Rollo / Lienzos</th>
              <th className="py-2.5 px-3 w-36 text-right">Costo int. (Tela + Ins.)</th>
              <th className="py-2.5 px-3 w-36 text-right">Estimado c/{result.tax_label}</th>
              <th className="py-2.5 px-3 w-28 text-right">Subtotal neto</th>
              <th className="py-2.5 px-3 w-28 text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {result.variants.map((v, i) => {
              const rollCm = Number(v.roll_width_cm);
              const rollLabel = Number.isFinite(rollCm) && rollCm > 0 ? `${(rollCm / 100).toFixed(2)} m` : "—";
              const lienzosCount = v.applied_lienzos ?? 1;
              return (
                <tr key={`${v.fabric_sku}-${i}`} className="hover:bg-stone-50/80">
                  <td className="py-2.5 px-3 align-middle">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {productCode && (
                        <span className="font-mono text-[11px] font-bold bg-stone-100 px-1.5 py-0.5 rounded">
                          {productCode}
                        </span>
                      )}
                      <span className="font-semibold text-stone-900">{v.model}</span>
                      {v.stale_price_warning && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] rounded bg-red-50 border border-red-200 px-1.5 py-0.5 text-red-700 font-semibold">
                          <AlertTriangle className="h-2.5 w-2.5" /> &gt;6m sin compra
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-stone-500 mt-0.5">
                      {[productName, v.color_variant ? `Ref: ${v.color_variant}` : null, v.fabric_sku]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 align-middle text-right tabular-nums whitespace-nowrap text-stone-700">
                    <div>{rollLabel}</div>
                    <div className="text-[11px] text-stone-500">
                      {lienzosCount} {lienzosCount === 1 ? "lienzo" : "lienzos"}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 align-middle text-right tabular-nums whitespace-nowrap text-stone-600">
                    <div>Tela: ${fmtMoney(v.fabric_cost)}</div>
                    <div>Ins.: ${fmtMoney(v.hardware_cost)}</div>
                  </td>
                  <td className="py-2.5 px-3 align-middle text-right tabular-nums whitespace-nowrap">
                    <div className="text-sm font-bold text-stone-900">
                      ${fmtMoney(v.unit_total_with_tax)}{" "}
                      <span className="text-[10px] font-semibold text-stone-500">
                        {result.currency_suffix}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 align-middle text-right tabular-nums whitespace-nowrap text-stone-600">
                    ${fmtMoney(v.unit_net_price)}
                  </td>
                  <td className="py-2.5 px-3 align-middle text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onConvert(v)}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white hover:bg-stone-900 hover:text-white px-2.5 py-1.5 text-[11px] font-semibold transition"
                    >
                      Cotizar <ArrowRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {result.warnings.length > 0 && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3 space-y-1 text-xs text-red-800">
          {result.warnings.map((w, i) => (
            <div key={i} className="flex items-start gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
