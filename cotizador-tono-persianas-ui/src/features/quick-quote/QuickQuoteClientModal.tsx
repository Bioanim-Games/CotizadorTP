import { EyeOff, Ruler, X } from "lucide-react";
import { useEffect } from "react";
import { formatSpanishDate } from "@/domain/quoteMath";
import type { QuickQuoteResult, QuickQuoteVariant } from "@/types/domain";

interface QuickQuoteClientModalProps {
  open: boolean;
  onClose: () => void;
  result: QuickQuoteResult;
  variants: QuickQuoteVariant[];
  isFilteredSelection: boolean;
  productDisplayName: string;
  widthCm: number;
  heightCm: number;
  brandSlogan?: string | null;
}

function fmtMoney(raw: string | number): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return "0.00";
  return num.toLocaleString("es-MX", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function QuickQuoteClientModal({
  open,
  onClose,
  result,
  variants,
  isFilteredSelection,
  productDisplayName,
  widthCm,
  heightCm,
  brandSlogan,
}: QuickQuoteClientModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const taxPct = Math.round(Number(result.tax_rate) * 100);
  const showTax = result.tax_included_in_range;
  const todayLabel = formatSpanishDate();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Vista Cliente — Estimación Rápida Toño Persianas"
      className="fixed inset-0 z-50 bg-stone-50 text-stone-900 overflow-y-auto"
    >
      <div className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 backdrop-blur px-4 sm:px-8 py-3.5">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/assets/logo-black.png"
              alt="Toño Persianas"
              className="h-11 w-11 shrink-0 rounded-full object-cover border border-stone-200 bg-white"
            />
            <div className="min-w-0">
              <h2 className="font-heading text-lg sm:text-xl font-bold text-stone-900 leading-tight truncate">
                Toño Persianas
              </h2>
              <p className="text-xs text-stone-500 truncate">
                {brandSlogan?.trim() || "Estimación aproximada de persianas a medida"} · {todayLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 px-3.5 py-2 text-xs font-semibold text-stone-800 transition"
          >
            <X className="h-4 w-4" />
            <span>Cerrar vista cliente</span>
          </button>
        </div>
      </div>

      <main className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Estimación rápida para cliente
            </span>
            <h1 className="font-heading text-xl sm:text-2xl font-bold text-stone-900">
              {productDisplayName || "Persiana a medida"}
            </h1>
            <p className="text-xs text-stone-500">
              {isFilteredSelection
                ? `Mostrando ${variants.length} ${variants.length === 1 ? "opción seleccionada" : "opciones seleccionadas"}`
                : `${variants.length} ${variants.length === 1 ? "opción disponible" : "opciones disponibles"}`}
            </p>
          </div>

          <div className="flex items-center gap-3 rounded-xl bg-stone-50 border border-stone-200 px-4 py-3">
            <Ruler className="h-5 w-5 text-stone-600 shrink-0" />
            <div>
              <div className="text-[11px] font-medium text-stone-500">Medidas aproximadas</div>
              <div className="text-base sm:text-lg font-bold text-stone-900 tabular-nums">
                {widthCm} × {heightCm} cm
              </div>
              <div className="text-[11px] text-stone-500 tabular-nums">
                ({(widthCm / 100).toFixed(2)} m ancho × {(heightCm / 100).toFixed(2)} m alto)
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-left text-xs font-semibold uppercase tracking-wider text-stone-500">
                  <th className="py-3.5 px-5">Modelo y Color</th>
                  <th className="py-3.5 px-4 w-32 text-center">Configuración</th>
                  {showTax && <th className="py-3.5 px-4 w-40 text-right">Subtotal neto</th>}
                  <th className="py-3.5 px-5 w-52 text-right">
                    {showTax ? `Estimado c/${result.tax_label} (${taxPct}%)` : "Precio estimado"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {variants.map((v, i) => {
                  const lienzosCount = v.applied_lienzos ?? 1;
                  return (
                    <tr key={`${v.model}-${v.color_variant ?? ""}-${i}`} className="hover:bg-stone-50/70">
                      <td className="py-4 px-5 align-middle">
                        <div className="text-base font-semibold text-stone-900">{v.model}</div>
                        {v.color_variant && (
                          <div className="text-xs text-stone-500 mt-0.5">Color: {v.color_variant}</div>
                        )}
                      </td>
                      <td className="py-4 px-4 align-middle text-center whitespace-nowrap">
                        <span className="inline-flex items-center rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700 tabular-nums">
                          {lienzosCount} {lienzosCount === 1 ? "lienzo" : "lienzos"}
                        </span>
                      </td>
                      {showTax && (
                        <td className="py-4 px-4 align-middle text-right text-sm text-stone-600 tabular-nums whitespace-nowrap">
                          ${fmtMoney(v.unit_net_price)}
                        </td>
                      )}
                      <td className="py-4 px-5 align-middle text-right tabular-nums whitespace-nowrap">
                        <span className="text-lg sm:text-xl font-bold text-stone-900">
                          ${fmtMoney(v.unit_total_with_tax)}
                        </span>{" "}
                        <span className="text-xs font-semibold text-stone-500">
                          {result.currency_suffix}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3.5 text-xs sm:text-sm text-amber-950 flex items-start gap-2.5">
          <EyeOff className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
          <p>
            <strong>Aviso importante:</strong> Los importes mostrados son únicamente una{" "}
            <strong>estimación aproximada preliminar</strong>{" "}
            {showTax ? `con ${result.tax_label} (${taxPct}%) incluido` : "en precio neto"} y pueden variar
            al confirmar medidas exactas, tela definitiva y condiciones de instalación durante la visita técnica.
          </p>
        </div>
      </main>
    </div>
  );
}
